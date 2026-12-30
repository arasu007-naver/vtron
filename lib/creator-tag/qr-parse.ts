/** QR 원문 분석 — 순수 함수. URL 에 접속하지 않고 문자열만 본다. */

export interface QrPayload {
  barcode: string | null;
  styleCode: string | null;
  naverProductNo: string | null;
}

const STYLE_CODE = /^[A-Za-z0-9][A-Za-z0-9._-]{2,63}$/;
const GTIN_KEYS = ["gtin", "barcode", "ean", "upc"];
const STYLE_KEYS = ["sku", "style", "stylecode", "style_code", "itemcode", "product_code"];

export function isValidGtin(s: string): boolean {
  if (!/^\d{8}$|^\d{12,14}$/.test(s)) return false;
  const digits = [...s].map(Number);
  const check = digits.pop() as number;
  let sum = 0;
  digits.reverse().forEach((d, i) => {
    sum += d * (i % 2 === 0 ? 3 : 1);
  });
  return (10 - (sum % 10)) % 10 === check;
}

const isStyleCode = (s: string) => STYLE_CODE.test(s);

export function parseQrPayload(text: string): QrPayload {
  const out: QrPayload = { barcode: null, styleCode: null, naverProductNo: null };
  try {
    const t = text.trim();
    if (isValidGtin(t)) {
      out.barcode = t;
      return out;
    }
    if (/^https?:\/\//i.test(t)) {
      const url = new URL(t);
      if (url.protocol !== "http:" && url.protocol !== "https:") return out;
      const host = url.hostname.toLowerCase();
      if (host === "smartstore.naver.com" || host === "brand.naver.com") {
        out.naverProductNo = /\/products\/(\d+)(?:\/|$)/.exec(url.pathname)?.[1] ?? null;
      }
      const path = /\/01\/(\d{8,14})(?:\/|$)/.exec(url.pathname)?.[1];
      if (path && isValidGtin(path)) out.barcode = path;
      const q = new Map<string, string[]>();
      url.searchParams.forEach((v, k) => {
        const key = k.toLowerCase();
        q.set(key, [...(q.get(key) ?? []), v.trim()]);
      });
      if (!out.barcode) {
        for (const k of GTIN_KEYS) {
          const hit = q.get(k)?.find(isValidGtin);
          if (hit) {
            out.barcode = hit;
            break;
          }
        }
      }
      for (const k of STYLE_KEYS) {
        const hit = q.get(k)?.find(isStyleCode);
        if (hit) {
          out.styleCode = hit;
          break;
        }
      }
      return out;
    }
    if (isStyleCode(t)) out.styleCode = t;
  } catch {
    return { barcode: null, styleCode: null, naverProductNo: null };
  }
  return out;
}
