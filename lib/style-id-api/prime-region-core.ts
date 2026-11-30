/** 대표 의복 영역 — 서버 의존이 없는 순수 함수 (테스트용으로 prime-region.ts 에서 분리) */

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
  let obj: { box_2d?: unknown };
  try {
    obj = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new Error(`대표 의복 영역 응답을 읽지 못했습니다: ${text.slice(0, 200)}`);
  }
  const raw = obj.box_2d;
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
