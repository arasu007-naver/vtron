import { randomBytes } from "node:crypto";

/** Cafe24 앱 설치(OAuth 권한 위임) 순수 로직 — URL · state (네트워크 없음) */

/** 개발자센터의 Redirect URI 와 글자까지 같아야 한다 */
export const REDIRECT_URI = "https://stmx-api.qoolla.com/api/cafe24/callback";

/** 주문 웹훅(90023 · 90025)을 받는 데 필요한 읽기 권한. 개발자센터에서 고른 권한과 같다 */
export const SCOPES = ["category", "collection", "customer", "order", "product", "promotion", "supply"].map(
  (s) => `mall.read_${s}`
);

export const STATE_COOKIE = "cafe24_oauth";
export const STATE_COOKIE_PATH = "/api/cafe24";
export const STATE_MAX_AGE = 600;

/** mall_id 는 호스트 이름에 들어가므로 영문 소문자 · 숫자 · 하이픈만 받는다 */
export const isMallId = (v: string | null): v is string => !!v && /^[a-z0-9][a-z0-9-]{1,49}$/.test(v);

export const authorizeUrl = (mallId: string, clientId: string, state: string) =>
  `https://${mallId}.cafe24api.com/api/v2/oauth/authorize?${new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    state,
    redirect_uri: REDIRECT_URI,
    scope: SCOPES.join(","),
  })}`;

export const tokenUrl = (mallId: string) => `https://${mallId}.cafe24api.com/api/v2/oauth/token`;

export const newState = () => randomBytes(24).toString("hex");

/** 쿠키 값 `<state>.<mall_id>` — 콜백의 state 가 같을 때만 mall_id 를 돌려준다 */
export function mallIdFromState(cookie: string | undefined, state: string | null): string | null {
  const [saved, mallId = null] = (cookie ?? "").split(".");
  return saved && state && saved === state && isMallId(mallId) ? mallId : null;
}
