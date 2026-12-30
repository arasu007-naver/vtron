import jsQR from "jsqr";
import sharp from "sharp";

export { parseQrPayload, isValidGtin, type QrPayload } from "./qr-parse.ts";

const MAX_QR_LENGTH = 512;

async function scan(image: Buffer, enhance: boolean): Promise<string | null> {
  let pipe = sharp(image).rotate().resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true });
  if (enhance) pipe = pipe.grayscale().normalise().toColourspace("srgb");
  const { data, info } = await pipe.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const code = jsQR(new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength), info.width, info.height, {
    inversionAttempts: "attemptBoth",
  });
  return code?.data ?? null;
}

/** 사진의 QR 1개를 서버에서 디코딩. 어떤 오류도 던지지 않고 null. 원문·사진은 기록하지 않는다. */
export async function decodeQr(image: Buffer): Promise<string | null> {
  try {
    let raw: string | null = null;
    try {
      raw = await scan(image, false);
    } catch {
      raw = null;
    }
    if (!raw) raw = await scan(image, true);
    if (!raw) return null;
    const v = raw.replace(/[\u0000-\u001F\u007F-\u009F]/g, "").trim();
    return v && v.length <= MAX_QR_LENGTH ? v : null;
  } catch {
    return null;
  }
}
