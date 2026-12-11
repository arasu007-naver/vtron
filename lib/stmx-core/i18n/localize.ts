/**
 * DB 에서 오는 문구(Style ID · 설문 · 고객센터)를 요청 언어로 바꾼다.
 *
 * 한국어 컬럼이 원문이고, 번역은 행의 `translations jsonb` 에 덧붙어 있다.
 *
 * ```jsonc
 * { "en": { "sub_title": "...", "definition": "..." } }
 * ```
 *
 * 번역이 없거나 빈 문자열이면 원문(한국어)을 쓴다. 웹 서버 라우트·웹 브라우저 컴포넌트가 같은
 * 함수를 써야 언어 → 한국어 순서가 화면마다 어긋나지 않아 여기(`packages/core`)에 둔다.
 * 설계: `docs/db-i18n-design.md`.
 */

import { DEFAULT_LOCALE, type Locale } from "./config";

/** `{ en: { title: "..." } }` — 언어별로 번역된 필드만 담는다. */
export type Translations<F extends string = string> = Partial<Record<Locale, Partial<Record<F, string>>>>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 번역 한 칸. 없거나 비었거나 문자열이 아니면 null. */
export function translationOf(translations: unknown, field: string, locale: Locale): string | null {
  if (!isRecord(translations)) return null;
  const forLocale = translations[locale];
  if (!isRecord(forLocale)) return null;
  const value = forLocale[field];
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

/** 요청 언어의 번역이 있으면 그 값을, 없거나 비었으면 원문(한국어)을 돌려준다. */
export function localizeField(
  original: string | null | undefined,
  translations: unknown,
  field: string,
  locale: Locale,
): string {
  if (locale !== DEFAULT_LOCALE) {
    const hit = translationOf(translations, field, locale);
    if (hit !== null) return hit;
  }
  return original ?? "";
}

/**
 * 행의 여러 필드를 한 번에 바꾼 사본을 돌려준다.
 *
 * `translations` 는 응답에서 뺀다. 내려가는 모양이 마이그레이션 전과 같아서 웹·앱 타입을
 * 바꾸지 않아도 된다. 마이그레이션 전 DB(컬럼이 없는 행)에도 그대로 원문을 돌려준다.
 */
export function localizeRow<R extends object, F extends keyof R & string>(
  row: R,
  fields: readonly F[],
  locale: Locale,
): Omit<R, "translations"> {
  const { translations, ...rest } = row as R & { translations?: unknown };
  if (locale === DEFAULT_LOCALE) return rest as Omit<R, "translations">;

  const out = { ...rest } as Record<string, unknown>;
  for (const field of fields) {
    const hit = translationOf(translations, field, locale);
    if (hit !== null) out[field] = hit;
  }
  return out as Omit<R, "translations">;
}

/**
 * 언어별 **행**을 두는 표(`style_templates`)에서 그 행의 언어.
 *
 * `locale` 칸이 없거나 빈 행은 한국어로 본다 — 칸을 더하는 마이그레이션 전 DB 의 행이 그렇다.
 * 그래서 읽는 코드는 마이그레이션 전후 어느 쪽에서도 같은 결과를 낸다.
 */
export function rowLocaleOf(row: { locale?: unknown } | null | undefined): string {
  const value = row?.locale;
  return typeof value === "string" && value !== "" ? value : DEFAULT_LOCALE;
}

/** 설문 문항의 최소 모양. 웹·앱의 문항 타입과 배포 스냅샷 항목이 모두 들어맞는다. */
export interface QuestionnaireLike {
  title?: string | null;
  translations?: unknown;
  options?: unknown;
}

/**
 * 설문 문항(제목 + 선택지 문구)을 바꾼다. 점수·축·성별·이미지는 건드리지 않으므로 언어가 달라도
 * 계산 결과가 같다.
 *
 * 문항과 선택지의 `translations` 는 응답에서 뺀다. 선택지는 `text` 를 바꾸고, `label` 을 따로
 * 가진 선택지면 `label` 도 같이 바꾼다 — `normalizeQuestionnaireOptions` 가 `label` 을 먼저 읽기
 * 때문이다.
 */
export function localizeQuestionnaireItem<T extends QuestionnaireLike>(item: T, locale: Locale): T {
  const { translations, ...rest } = item;
  const out = { ...rest } as T;

  if (locale !== DEFAULT_LOCALE) {
    const title = translationOf(translations, "title", locale);
    if (title !== null) out.title = title;
  }

  if (Array.isArray(item.options)) {
    out.options = item.options.map((opt: unknown) => {
      if (!isRecord(opt)) return opt;
      const { translations: optTranslations, ...optRest } = opt;
      if (locale === DEFAULT_LOCALE) return optRest;
      const text = translationOf(optTranslations, "text", locale);
      if (text === null) return optRest;
      return {
        ...optRest,
        text,
        ...(typeof optRest.label === "string" ? { label: text } : {}),
      };
    });
  }

  return out;
}

/** 관리자 화면의 번역 누락 표시용. 채운 필드 수와 전체 필드 수. */
export function translationCoverage(
  translations: unknown,
  fields: readonly string[],
  locale: Locale,
): { filled: number; total: number } {
  const filled = fields.filter((field) => translationOf(translations, field, locale) !== null).length;
  return { filled, total: fields.length };
}

/**
 * 관리자 폼이 만든 번역 값을 저장할 모양으로 정리한다. 빈 칸은 빼고, 비어 버린 언어도 뺀다.
 * 다른 언어(ja·zh 등 폼에 없는 언어)의 기존 값은 `base` 에서 그대로 이어받는다.
 */
export function mergeTranslations(
  base: unknown,
  locale: Locale,
  values: Record<string, string | null | undefined>,
): Translations {
  const out: Record<string, Record<string, string>> = {};
  if (isRecord(base)) {
    for (const [key, value] of Object.entries(base)) {
      if (key !== locale && isRecord(value)) {
        out[key] = Object.fromEntries(
          Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
        );
      }
    }
  }

  const cleaned: Record<string, string> = {};
  for (const [field, value] of Object.entries(values)) {
    if (typeof value === "string" && value.trim() !== "") cleaned[field] = value;
  }
  if (Object.keys(cleaned).length > 0) out[locale] = cleaned;

  return out as Translations;
}

/**
 * 저장할 때 `translations` 를 실을지 정한다. 번역이 있거나, 원래 행에 `translations` 가 있었을 때(지운
 * 번역을 반영해야 하므로)만 싣는다. 마이그레이션 전 DB 의 행에는 이 컬럼이 없어서, 늘 실으면 번역을
 * 쓰지 않는 관리자 저장까지 "컬럼이 없다" 로 실패한다.
 */
export function translationsPatch(
  original: { translations?: unknown } | null | undefined,
  next: Translations,
): { translations?: Translations } {
  const hadColumn = !!original && typeof original === "object" && "translations" in original;
  return hadColumn || Object.keys(next).length > 0 ? { translations: next } : {};
}
