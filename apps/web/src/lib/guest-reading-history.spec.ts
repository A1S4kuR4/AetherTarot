import { describe, expect, it } from "vitest";
import type { ReadingHistoryEntry } from "@aethertarot/shared-types";
import {
  GUEST_HISTORY_STORAGE_KEY,
  mergeGuestHistoryEntry,
  readGuestHistory,
  updateGuestHistoryNotes,
} from "@/lib/guest-reading-history";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

function transactionalLockManager() {
  let tail = Promise.resolve();
  return {
    request<T>(_name: string, callback: () => Promise<T> | T) {
      const result = tail.then(callback);
      tail = result.then(() => undefined, () => undefined);
      return result;
    },
  };
}

const entry = (id: string) => ({ id, createdAt: id }) as ReadingHistoryEntry;

describe("guest reading history", () => {
  it("keeps question provenance with each guest entry across note edits", async () => {
    const storage = memoryStorage();
    const locks = transactionalLockManager();
    await mergeGuestHistoryEntry(storage, { ...entry("a"), questionOrigin: "system" }, locks);
    await mergeGuestHistoryEntry(storage, { ...entry("b"), questionOrigin: "user" }, locks);
    await updateGuestHistoryNotes(storage, "a", "留给以后", locks);
    expect(readGuestHistory(storage).map((item) => item.questionOrigin)).toEqual(["user", "system"]);
  });

  it("never reads the legacy account-contaminated key", () => {
    const storage = memoryStorage();
    storage.setItem("aether_tarot_history_v3", JSON.stringify([entry("account-a")]));
    expect(readGuestHistory(storage)).toEqual([]);
    expect(GUEST_HISTORY_STORAGE_KEY).toBe("aether_tarot_guest_history_v1");
  });

  it("serializes truly concurrent tab writes without losing either entry", async () => {
    const storage = memoryStorage();
    const locks = transactionalLockManager();
    await Promise.all([
      mergeGuestHistoryEntry(storage, entry("guest-a"), locks),
      mergeGuestHistoryEntry(storage, entry("guest-b"), locks),
    ]);
    expect(readGuestHistory(storage).map((item) => item.id)).toEqual(["guest-b", "guest-a"]);
  });

  it("keeps notes and the original order when a late response replays a reading", async () => {
    const storage = memoryStorage();
    const locks = transactionalLockManager();
    await mergeGuestHistoryEntry(storage, entry("a"), locks);
    await updateGuestHistoryNotes(storage, "a", "留给以后", locks);
    await mergeGuestHistoryEntry(storage, entry("b"), locks);
    const latest = await mergeGuestHistoryEntry(storage, { ...entry("a"), createdAt: "later" }, locks);
    expect(latest).toEqual([entry("b"), { ...entry("a"), user_notes: "留给以后" }]);
    expect(readGuestHistory(storage)).toEqual(latest);
  });

  it("excludes pending follow-ups from saved and restored guest history", async () => {
    const storage = memoryStorage();
    const locks = transactionalLockManager();
    const pending = { ...entry("a"), reading: { ...entry("a").reading, requires_followup: true } };
    await mergeGuestHistoryEntry(storage, pending, locks);
    expect(storage.getItem(GUEST_HISTORY_STORAGE_KEY)).toBeNull();
    storage.setItem(GUEST_HISTORY_STORAGE_KEY, JSON.stringify([pending, entry("b")]));
    expect(readGuestHistory(storage)).toEqual([entry("b")]);
  });

  it.each(["{", "null", "{}", "[null]"])("preserves unreadable history %s during a save", async (raw) => {
    const storage = memoryStorage();
    storage.setItem(GUEST_HISTORY_STORAGE_KEY, raw);
    expect(() => readGuestHistory(storage)).toThrow();
    await expect(mergeGuestHistoryEntry(storage, entry("next"), transactionalLockManager())).rejects.toThrow();
    expect(storage.getItem(GUEST_HISTORY_STORAGE_KEY)).toBe(raw);
  });

  it("updates notes only in guest storage", async () => {
    const storage = memoryStorage();
    const locks = transactionalLockManager();
    await mergeGuestHistoryEntry(storage, entry("guest-a"), locks);
    expect((await updateGuestHistoryNotes(storage, "guest-a", "仅此浏览器", locks))[0]?.user_notes)
      .toBe("仅此浏览器");
  });
});
