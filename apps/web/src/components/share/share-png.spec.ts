import { crc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import { BRAND } from "@/lib/brand";
import { labelSharePng } from "./share-png";

const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

async function readNotice(blob: Blob) {
  const bytes = Buffer.from(await blob.arrayBuffer());
  const start = bytes.indexOf("iTXtAIGC");
  expect(start).toBeGreaterThan(0);
  expect(bytes.lastIndexOf("iTXtAIGC")).toBe(start);
  const end = start + 4 + bytes.readUInt32BE(start - 4);
  expect(bytes.readUInt32BE(end)).toBe(crc32(bytes.subarray(start, end)));
  expect(bytes.subarray(start + 8, start + 13)).toEqual(Buffer.alloc(5));
  // The image data and all structural chunks survive export byte for byte.
  expect(Buffer.concat([bytes.subarray(0, start - 4), bytes.subarray(end + 4)])).toEqual(pixel);
  return JSON.parse(bytes.toString("utf8", start + 13, end));
}

describe("share PNG metadata", () => {
  it("writes one notice with an independent export ID and no reading or user fields", async () => {
    const file = await labelSharePng(new Blob([pixel], { type: "image/png" }));
    expect(file.type).toBe("image/png");
    const notice = await readNotice(file);
    const id = notice.AIGC.ProduceID;
    expect(id).toMatch(/^[a-f0-9-]{36}$/);
    expect(notice).toEqual({
      AIGC: {
        Label: "1",
        ContentProducer: BRAND.englishName,
        ProduceID: id,
        ReservedCode1: "",
        ContentPropagator: BRAND.englishName,
        PropagateID: id,
        ReservedCode2: "",
      },
    });
    const replacement = await readNotice(await labelSharePng(file));
    expect(replacement.AIGC.ProduceID).not.toBe(id);
  });

  it("does not offer an unmarked file when the browser returns a non-PNG or truncated PNG", async () => {
    await expect(labelSharePng(new Blob(["not an image"]))).rejects.toThrow("生成标识");
    await expect(labelSharePng(new Blob([pixel.subarray(0, -2)]))).rejects.toThrow("生成标识");
  });
});
