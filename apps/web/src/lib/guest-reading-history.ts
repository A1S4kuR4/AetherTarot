import type { ReadingHistoryEntry } from "@aethertarot/shared-types";

export const GUEST_HISTORY_STORAGE_KEY = "aether_tarot_guest_history_v1";
const GUEST_HISTORY_LOCK_NAME = "aethertarot:guest-history:v1";

export type GuestHistoryLockManager = {
  request<T>(name: string, callback: () => Promise<T> | T): Promise<T>;
};

function getBrowserLockManager(): GuestHistoryLockManager {
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks;
  }
  throw new Error("Guest history transactional storage is unavailable in this browser.");
}

export function dedupeReadingHistory(entries: ReadingHistoryEntry[]) {
  const seen = new Set<string>();
  return entries.filter((entry) => {
    if (entry.reading?.requires_followup || seen.has(entry.id)) return false;
    seen.add(entry.id);
    return true;
  });
}

export function readGuestHistory(storage: Pick<Storage, "getItem">) {
  const raw = storage.getItem(GUEST_HISTORY_STORAGE_KEY);
  if (raw === null) return [];
  const parsed: unknown = JSON.parse(raw);
  // Writes read the same key under a lock. Never replace unreadable data with
  // a list containing only the newest reading.
  if (!Array.isArray(parsed) || parsed.some((entry) => typeof entry?.id !== "string")) {
    throw new Error("本机历史格式异常");
  }
  return dedupeReadingHistory(parsed as ReadingHistoryEntry[]);
}

export async function mergeGuestHistoryEntry(
  storage: Pick<Storage, "getItem" | "setItem">,
  entry: ReadingHistoryEntry,
  lockManager: GuestHistoryLockManager = getBrowserLockManager(),
  shouldCommit: () => boolean = () => true,
) {
  return lockManager.request(GUEST_HISTORY_LOCK_NAME, () => {
    const latest = readGuestHistory(storage);
    if (!shouldCommit() || entry.reading?.requires_followup) return latest;
    if (latest.some((item) => item.id === entry.id)) return latest;
    const merged = [entry, ...latest];
    storage.setItem(GUEST_HISTORY_STORAGE_KEY, JSON.stringify(merged));
    return merged;
  });
}

export async function updateGuestHistoryNotes(
  storage: Pick<Storage, "getItem" | "setItem">,
  readingId: string,
  notes: string,
  lockManager: GuestHistoryLockManager = getBrowserLockManager(),
  shouldCommit: () => boolean = () => true,
) {
  return lockManager.request(GUEST_HISTORY_LOCK_NAME, () => {
    const latest = readGuestHistory(storage);
    if (!shouldCommit()) return latest;
    const updated = latest.map((entry) =>
      entry.id === readingId ? { ...entry, user_notes: notes } : entry
    );
    storage.setItem(GUEST_HISTORY_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  });
}
