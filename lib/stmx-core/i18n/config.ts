/**
 * 지원 언어와 기본 언어. 이 파일은 서버(proxy)·클라이언트 양쪽에서 함께 쓰므로
 * next/headers 같은 서버 전용 모듈을 들여오지 않는다.
 *
 * URL 에는 언어를 노출하지 않는다. `/loox` 는 언제나 `/loox` 고, 어떤 언어로
 * 그릴지는 쿠키([[LOCALE_COOKIE]])가 정한다. 최초 방문에는 쿠키가 없으므로
 * [[proxy]] 가 Accept-Language 를 보고 한 번 정해 쿠키에 심는다.
 */

/** 지원 언어. 배열 순서가 언어 선택 UI 의 순서다. */
export const LOCALES = ["ko", "en", "ja", "zh"] as const;

export type Locale = (typeof LOCALES)[number];

/** 쿠키가 없거나 Accept-Language 로도 못 정할 때 쓰는 언어. */
export const DEFAULT_LOCALE: Locale = "ko";

/**
 * **웹(apps/web)** 이 실제로 제공하는 언어. [[LOCALES]] 가운데 열어 둔 것만 적는다.
 *
 * 사전은 네 언어가 다 있지만, DB 문구(Style ID · 설문 · 약관 · 고객센터)의 번역은 영어만 입력받고
 * ([[TRANSLATED_LOCALES]]) 일본어·중국어 사전은 검수 전이다. 그래서 웹은 한국어와 영어만 연다.
 * 여기 없는 언어는 쿠키·Accept-Language·`x-stmx-locale` 로 들어와도 받지 않고, 설정 화면의
 * 언어 선택에도 나오지 않는다. 언어를 더 열 때 여기에 더한다.
 */
export const WEB_LOCALES = ["ko", "en"] as const satisfies readonly Locale[];

export function isWebLocale(value: unknown): value is Locale {
  return typeof value === "string" && (WEB_LOCALES as readonly string[]).includes(value);
}

/**
 * **웹(apps/web)** 의 화면 언어를 한 가지([[DEFAULT_LOCALE]] — 한국어)로 고정한다.
 *
 * 켜 두면 브라우저 Accept-Language·쿠키를 전부 무시하고 언제나 한국어로 그린다. API 라우트도
 * DB 문구를 한국어로 내려 준다. 설정 화면의 언어 선택 줄도 함께 사라진다 — 바꿀 수 없는 것을
 * 고르게 두면 안 되기 때문이다.
 *
 * 다시 여러 언어를 쓰려면 이 값만 `false` 로 되돌린다. 사전과 언어 선택 UI 는
 * 지우지 않고 그대로 둔다. 앱은 [[APP_LOCALE_LOCKED]] 가 따로 정한다.
 *
 * 2026-11-10 에 `false` 로 풀어 영어를 확인했고, 2026-11-11 부터 다시 `true` — 웹은 한국어만
 * 제공한다. 영어 사전과 화면 대응은 그대로 두었으니 `false` 로 바꾸면 곧바로 다시 열린다.
 */
// 타입을 `boolean` 으로 못 박는다. 리터럴 `true` 로 두면 TypeScript 가 잠금을 본 뒤 코드를
// 도달 불가로 좁혀, 잠금을 풀 때만 도는 코드에 엉뚱한 경고가 난다.
export const LOCALE_LOCKED: boolean = true;

/**
 * **앱(apps/mobile)** 의 화면 언어 고정. 다국어는 당분간 웹에만 적용하므로 웹의 [[LOCALE_LOCKED]]
 * 와 따로 둔다 — 웹 잠금을 풀어도 앱은 기기 언어·저장된 선택을 무시하고 한국어로 그린다.
 *
 * 앱은 API 요청에 `x-stmx-locale` 를 싣지 않으므로, 웹 잠금을 푼 뒤에도 API 가 앱에 내려 주는 DB
 * 문구는 한국어다(apps/web/lib/i18n/request.ts). 앱에 다국어를 열 때 이 값을 `false` 로 하고
 * 요청 헤더를 함께 더한다(docs/db-i18n-design.md 2.2).
 */
export const APP_LOCALE_LOCKED: boolean = true;

/**
 * 관리자 화면에서 DB 문구(Style ID · 설문 · 약관 · 고객센터)의 번역을 입력받는 언어.
 * ja·zh 를 열 때 여기에 더한다. 설계: `docs/db-i18n-design.md` 3절.
 */
export const TRANSLATED_LOCALES = ["en"] as const satisfies readonly Locale[];

export type TranslatedLocale = (typeof TRANSLATED_LOCALES)[number];

/** 선택한 언어를 담는 쿠키 이름. Next 관례를 따른다. */
export const LOCALE_COOKIE = "NEXT_LOCALE";

/** 쿠키 수명(초). 1년. */
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/**
 * proxy 가 렌더 쪽으로 결정된 언어를 넘길 때 쓰는 요청 헤더.
 *
 * 쿠키만으로는 "이번 요청에 처음 정해진 언어"를 첫 화면에 반영할 수 없다.
 * 응답에 심은 쿠키는 다음 요청부터 읽히기 때문이다. 헤더로 함께 넘겨 첫 화면부터
 * 맞는 언어로 그린다.
 */
export const LOCALE_HEADER = "x-stmx-locale";

/** 언어 선택 UI 에 쓰는 이름. 각 언어를 그 언어로 적는다(자국어 표기). */
export const LOCALE_LABELS: Record<Locale, string> = {
  ko: "한국어",
  en: "English",
  ja: "日本語",
  zh: "中文",
};

/** `<html lang>` 과 `Intl` 에 넘길 BCP 47 태그. */
export const LOCALE_BCP47: Record<Locale, string> = {
  ko: "ko-KR",
  en: "en-US",
  ja: "ja-JP",
  zh: "zh-CN",
};

/** OpenGraph `og:locale` 값. */
export const LOCALE_OG: Record<Locale, string> = {
  ko: "ko_KR",
  en: "en_US",
  ja: "ja_JP",
  zh: "zh_CN",
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/**
 * Accept-Language 헤더에서 가장 잘 맞는 지원 언어를 고른다.
 *
 * 라이브러리(negotiator·intl-localematcher)를 쓰지 않는 이유는 지원 언어가 넷뿐이고
 * 전부 지역 없는 기본 태그라, q 값 정렬과 기본 태그 비교만으로 충분하기 때문이다.
 * `zh-Hant`(번체)도 `zh` 로 접어 넣는다 — 번체 사전을 따로 두지 않는다.
 *
 * `allowed` 로 고를 수 있는 언어를 좁힌다. 웹은 [[WEB_LOCALES]] 를 넘긴다 — 열지 않은 언어는
 * 건너뛰고 그다음으로 선호하는 언어를 본다(`ja,en;q=0.8` → `en`).
 */
export function matchLocale(
  acceptLanguage: string | null | undefined,
  allowed: readonly Locale[] = LOCALES,
): Locale | null {
  if (!acceptLanguage) return null;

  const ranked = acceptLanguage
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params
        .map((p) => p.trim())
        .find((p) => p.startsWith("q="));
      return {
        tag: tag.trim().toLowerCase(),
        // q 를 안 적으면 1 이다(RFC 9110). 형식이 깨졌으면 맨 뒤로 보낸다.
        quality: q ? Number.parseFloat(q.slice(2)) || 0 : 1,
      };
    })
    .filter((entry) => entry.tag && entry.quality > 0)
    .sort((a, b) => b.quality - a.quality);

  for (const { tag } of ranked) {
    if (tag === "*") return DEFAULT_LOCALE;
    // "ja-JP" → "ja", "zh-Hant-TW" → "zh"
    const base = tag.split("-")[0];
    if (isLocale(base) && allowed.includes(base)) return base;
  }

  return null;
}
