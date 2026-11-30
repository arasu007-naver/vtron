/** 대표 의복 영역 — 서버 의존이 없는 순수 함수 (테스트용으로 prime-region.ts 에서 분리) */
import { detectCreditExhaustion, isCreditExhaustedError, noteCreditExhausted } from "./credits-core.ts";

const BOX_KEYS = ["box_2d", "box", "bbox", "bounding_box", "box2d"];

/** Gemini 응답 텍스트에서 박스 [xmin, ymin, xmax, ymax] 를 읽는다. 박스가 없으면 null, JSON 이 없으면 예외 */
export function parseGeminiBox(text: string): number[] | null {
  const start = text.indexOf("{");
  if (start < 0) throw new Error(`대표 의복 영역 응답을 읽지 못했습니다: ${text.slice(0, 200)}`);
  // 첫 {...} 객체 — 문자열 안의 중괄호는 무시하고 짝이 맞는 곳까지
  let depth = 0;
  let inStr = false;
  let esc = false;
  let end = -1;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error(`대표 의복 영역 응답을 읽지 못했습니다: ${text.slice(0, 200)}`);
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new Error(`대표 의복 영역 응답을 읽지 못했습니다: ${text.slice(0, 200)}`);
  }
  // 모델이 키 이름을 바꿔 답할 때가 있다 (예: {"box": [...]}) — 값은 요청한 [ymin, xmin, ymax, xmax] 순서 그대로다
  const key = BOX_KEYS.find((k) => obj[k] !== undefined);
  let raw = key ? obj[key] : undefined;
  // {ymin, xmin, ymax, xmax} 객체로 답한 경우
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const o = raw as Record<string, unknown>;
    raw = ["ymin", "xmin", "ymax", "xmax"].every((k) => typeof o[k] === "number") ? [o.ymin, o.xmin, o.ymax, o.xmax] : null;
  }
  if (!Array.isArray(raw)) return null;
  // 모양이 틀린 값은 그대로 돌려줘 호출부가 형식 오류로 다루게 한다
  if (raw.length !== 4) return raw as number[];
  const [ymin, xmin, ymax, xmax] = raw as number[];
  return [xmin, ymin, xmax, ymax];
}

/** 박스가 숫자 4개이고 비어 있지 않은 모양인지 */
export const validBox = (raw: unknown): raw is number[] =>
  Array.isArray(raw) && raw.length === 4 && raw.every((n) => typeof n === "number" && Number.isFinite(n));

/** STYLE_ID_PRIME_REGION_THINKING_BUDGET 가 정수일 때만 thinkingConfig */
export function primeThinkingConfig(env: string | undefined): { thinkingBudget: number } | undefined {
  if (env === undefined || env.trim() === "") return undefined;
  const n = parseInt(env, 10);
  return Number.isFinite(n) ? { thinkingBudget: n } : undefined;
}

/** Gemini 박스 호출 — 요청 본문 구성 · 503/429 1회 재시도 · 응답 파싱 (fetch 를 바꿔 끼울 수 있게 서버 의존 없이) */
export async function requestGeminiBox({
  model,
  apiKey,
  prompt,
  imageBase64,
  thinkingEnv,
  fetchImpl = fetch,
  retryDelayMs = 1500,
  timeoutMs = 60_000,
}: {
  model: string;
  apiKey: string;
  prompt: string;
  imageBase64: string;
  thinkingEnv?: string;
  fetchImpl?: typeof fetch;
  retryDelayMs?: number;
  timeoutMs?: number;
}) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const thinking = primeThinkingConfig(thinkingEnv);
  const body = JSON.stringify({
    contents: [{ role: "user", parts: [{ inline_data: { mime_type: "image/jpeg", data: imageBase64 } }, { text: prompt }] }],
    generationConfig: { temperature: 0, maxOutputTokens: 8192, responseMimeType: "application/json", ...(thinking ? { thinkingConfig: thinking } : {}) },
  });
  let res: Response | null = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    res = await fetchImpl(url, { method: "POST", headers: { "Content-Type": "application/json" }, body, signal: AbortSignal.timeout(timeoutMs) });
    // 크레딧(지출 한도) 소진 — 다시 시도하지도, Claude 로 넘어가지도 않는다
    if (!res.ok && res.status !== 503) {
      const credit = detectCreditExhaustion("gemini", res.status, await res.clone().text().catch(() => ""));
      if (credit) {
        noteCreditExhausted(credit);
        throw credit;
      }
    }
    if (res.ok || (res.status !== 503 && res.status !== 429) || attempt === 2) break;
    await new Promise((r) => setTimeout(r, retryDelayMs));
  }
  if (!res || !res.ok) throw new Error(`Gemini 대표 의복 영역 호출 실패 (${model}, HTTP ${res?.status}): ${(await res?.text().catch(() => ""))?.slice(0, 300)}`);
  const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
  const text = (data.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("");
  // raw — 박스가 없을 때 원인을 남기려고 응답 글(생각 제외)과 종료 사유를 함께 돌려준다
  const finish = (data as { candidates?: { finishReason?: string }[] }).candidates?.[0]?.finishReason;
  return { box: parseGeminiBox(text), model, raw: `${finish ? `[${finish}] ` : ""}${text}`.slice(0, 500) };
}

type Found = { box: number[] | null; model: string; raw?: string };

/** Gemini 우선, 예외 · 형식 오류면 Anthropic 키가 있을 때 Claude 로 한 번 더 */
export async function findPrimeBox({
  hasGemini,
  hasAnthropic,
  byGemini,
  byClaude,
  warn = () => {},
}: {
  hasGemini: boolean;
  hasAnthropic: boolean;
  byGemini: () => Promise<Found>;
  byClaude: () => Promise<Found>;
  warn?: (msg: string) => void;
}): Promise<Found> {
  if (!hasGemini) return byClaude();
  try {
    const found = await byGemini();
    if (found.box && !validBox(found.box)) throw new Error("Gemini 박스 형식이 잘못됨");
    return found;
  } catch (e) {
    // 크레딧 소진은 폴백하지 않고 멈춘다 (lib/style-id-api/service-halt.ts)
    if (!hasAnthropic || isCreditExhaustedError(e)) throw e;
    warn(`Gemini 실패 → Claude 로 다시 찾음: ${e instanceof Error ? e.message : String(e)}`);
    return byClaude();
  }
}

/** savePrimeRegion 이 locatePrimeRegion 에 넘길 입력 — 둘 다(관찰 의복 · 카테고리 · 상품명) 없으면 null */
export function primeLocateInput(
  garment: { category: string | null; descriptor: string | null } | null,
  primeTargetCategory: string | null | undefined,
  productName: string | null
) {
  const category = garment?.category ?? primeTargetCategory ?? null;
  if (!garment && !category && !productName) return null;
  return { category, descriptor: garment?.descriptor ?? null, productName };
}

/** 저장 결과에서 남길 경고 이유 */
export function primeSaveNotes(region: unknown, updatedRows: number | null | undefined): string[] {
  const notes: string[] = [];
  if (!region) notes.push("저장 안 함: 모델이 박스를 찾지 못함");
  if (!updatedRows) notes.push("저장 안 함: 행이 이미 running 이 아님");
  return notes;
}
