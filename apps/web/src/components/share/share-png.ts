import { BRAND } from "@/lib/brand";

const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
const encoder = new TextEncoder();

// PNG CRC-32 covers the four-byte chunk type and its payload, not the length.
function pngCrc(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeNoticeChunk(): Uint8Array<ArrayBuffer> {
  // GB 45438-2025, Appendix E. This ID belongs only to this export.
  const id = crypto.randomUUID();
  const notice = JSON.stringify({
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
  // Uncompressed iTXt, empty language tag and translated keyword.
  const body = encoder.encode(`iTXtAIGC\0\0\0\0\0${notice}`);
  const chunk = new Uint8Array(body.length + 8);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, body.length - 4);
  chunk.set(body, 4);
  view.setUint32(body.length + 4, pngCrc(body));
  return chunk;
}

// Only canvas PNGs created by the share dialog are accepted. Drop existing
// text chunks so an export never carries duplicate notices or unrelated text.
export async function labelSharePng(blob: Blob): Promise<Blob> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const invalid = new Error("图片格式异常，无法写入生成标识，请重新生成。");
  if (!pngSignature.every((value, index) => bytes[index] === value)) throw invalid;

  const parts: BlobPart[] = [bytes.subarray(0, 8)];
  let hasPixels = false;
  for (let start = 8; start + 12 <= bytes.length;) {
    const end = start + 12 + view.getUint32(start);
    const type = String.fromCharCode(...bytes.subarray(start + 4, start + 8));
    if (end > bytes.length || (start === 8 && type !== "IHDR")) throw invalid;
    if (type === "IDAT") hasPixels = true;
    if (type === "IEND") {
      if (!hasPixels || end !== bytes.length || end - start !== 12) throw invalid;
      parts.push(makeNoticeChunk(), bytes.subarray(start, end));
      return new Blob(parts, { type: "image/png" });
    }
    if (!["iTXt", "tEXt", "zTXt"].includes(type)) parts.push(bytes.subarray(start, end));
    start = end;
  }
  throw invalid;
}
