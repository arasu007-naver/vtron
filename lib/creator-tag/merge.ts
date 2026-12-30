import { parseQrPayload } from "./qr-parse.ts";

interface Tag {
  brandName: string | null;
  productName: string | null;
  styleCode: string | null;
  barcode: string | null;
  confidence: number | null;
}

/** Vision 결과에 QR 값을 병합한다. QR 바코드는 대체, QR 품번은 Vision 품번이 없을 때만 채운다. */
export function mergeQr<T extends Tag>(tag: T, qrCode: string | null) {
  const qr = qrCode ? parseQrPayload(qrCode) : null;
  return {
    merged: {
      ...tag,
      barcode: qr?.barcode ?? tag.barcode,
      styleCode: tag.styleCode ?? qr?.styleCode ?? null,
      qrCode,
    },
    naverProductNo: qr?.naverProductNo ?? null,
  };
}
