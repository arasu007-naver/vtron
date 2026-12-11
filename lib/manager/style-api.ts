import type { Locale } from "@/lib/stmx-core/i18n/config";
import { DEFAULT_LOCALE } from "@/lib/stmx-core/i18n/config";
import { rowLocaleOf, type Translations } from "@/lib/stmx-core/i18n/localize";

import { styleCardAgesFor } from "@/lib/stmx-core/age-groups";
import { authFetch } from "@/lib/auth-client";
import { supabase, type ManagerClient } from "./browser-supabase";

/** 스타일 코드 번역 칸. 서버 `lib/server/style-master` 와 같은 목록. */
export const STYLE_CODE_TRANSLATED_FIELDS = ["sub_title", "definition", "description", "analysis"] as const;

export interface CreateStyleCodeInput {
  style_code: string;
  name?: string;
  sub_title?: string;
  definition?: string;
  description?: string;
  analysis?: string;
  etc?: any;
  /** 언어별 번역. `{ en: { sub_title, definition, description, analysis } }`. 생략하면 건드리지 않는다. */
  translations?: Translations;
  written_by?: string | null;
}

export interface StyleTemplateInput {
  style_code: string;
  ages?: string;
  gender?: string;
  imageUrl: string;
  written_by?: string | null;
  /** 이 카드 이미지의 언어. 생략하면 한국어다. */
  locale?: Locale;
}

/**
 * `style_templates.locale` 에 실을 값. 한국어는 칸을 싣지 않는다 — 칸의 기본값이 'ko' 이고,
 * 칸을 더하는 마이그레이션(20261110000000_style_templates_locale) 전 DB 에는 이 칸이 없어
 * 실으면 저장이 실패한다.
 */
function templateLocaleColumn(locale?: Locale): { locale?: Locale } {
  return locale && locale !== DEFAULT_LOCALE ? { locale } : {};
}

/**
 * Creates a new style code master entry in the database.
 */
export async function createStyleCode(input: CreateStyleCodeInput) {
  // written_by 는 보내지 않는다 — 서버가 토큰의 사용자로 채운다.
  return saveStyleCode("POST", {
    style_code: input.style_code.toUpperCase(),
    name: input.name || "",
    sub_title: input.sub_title || "",
    definition: input.definition || "",
    description: input.description || "",
    analysis: input.analysis || "",
    etc: input.etc || {},
    ...(input.translations ? { translations: input.translations } : {}),
  });
}

/**
 * Style ID 마스터를 관리자 API(`/api/manager/style-codes`)로 저장한다.
 * 표에 직접 쓰지 않는다 — 관리자 확인을 서버가 한다.
 */
async function saveStyleCode(method: "POST" | "PATCH", body: Record<string, unknown>) {
  const res = await authFetch("/api/manager/style-codes", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `스타일 코드 저장에 실패했습니다. (HTTP ${res.status})`);
  return json.styleCode;
}

/**
 * Updates an existing style code master entry in the database.
 */
export async function updateStyleCode(
  styleCode: string,
  input: Partial<Omit<CreateStyleCodeInput, "style_code">>
) {
  // JSON.stringify 가 undefined 인 칸을 빼므로, 넘기지 않은 칸은 서버가 건드리지 않는다.
  return saveStyleCode("PATCH", {
    style_code: styleCode.toUpperCase(),
    name: input.name,
    sub_title: input.sub_title,
    definition: input.definition,
    description: input.description,
    analysis: input.analysis,
    etc: input.etc,
    ...(input.translations ? { translations: input.translations } : {}),
  });
}

/**
 * Fetches all style codes from the database.
 */
export async function getStyleCodes() {
  const { data, error } = await supabase
    .from("style_codes")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }
  return data || [];
}

/**
 * Creates a new template image mapping (Create).
 */
export async function createStyleTemplate(input: StyleTemplateInput) {
  const { data, error } = await supabase
    .from("style_templates")
    .insert({
      style_code: input.style_code.toUpperCase(),
      ages: input.ages || "",
      gender: input.gender || "",
      imageUrl: input.imageUrl,
      written_by: input.written_by || null,
      ...templateLocaleColumn(input.locale),
    })
    .select();

  if (error) {
    throw error;
  }
  return data?.[0] || null;
}

/**
 * Fetches a single style template record by ID (Read Single).
 */
export async function getStyleTemplateById(id: string) {
  const { data, error } = await supabase
    .from("style_templates")
    .select("*")
    .eq("id", id)
    .single();

  if (error) {
    throw error;
  }
  return data;
}

/**
 * Fetches style templates, optionally filtered by style code (Read List).
 */
export async function getStyleTemplates(styleCode?: string) {
  let query = supabase.from("style_templates").select("*");

  if (styleCode) {
    query = query.eq("style_code", styleCode.toUpperCase());
  }

  const { data, error } = await query.order("created_at", { ascending: false });

  if (error) {
    throw error;
  }
  return data || [];
}

/**
 * Updates a style template record by ID (Update).
 */
export async function updateStyleTemplate(
  id: string,
  input: Partial<Omit<StyleTemplateInput, "style_code">>
) {
  const updatePayload: any = {};
  if (input.ages !== undefined) updatePayload.ages = input.ages;
  if (input.gender !== undefined) updatePayload.gender = input.gender;
  if (input.imageUrl !== undefined) updatePayload.imageUrl = input.imageUrl;
  if (input.written_by !== undefined) updatePayload.written_by = input.written_by;

  const { data, error } = await supabase
    .from("style_templates")
    .update(updatePayload)
    .eq("id", id)
    .select();

  if (error) {
    throw error;
  }
  return data?.[0] || null;
}

/**
 * Deletes a style template record by ID (Delete).
 */
export async function deleteStyleTemplate(id: string) {
  const { data, error } = await supabase
    .from("style_templates")
    .delete()
    .eq("id", id);

  if (error) {
    throw error;
  }
  return data;
}

/**
 * Inserts or updates a template image mapping (Upsert).
 */
export async function upsertStyleTemplate(input: StyleTemplateInput) {
  const locale = input.locale ?? DEFAULT_LOCALE;
  const row = {
    style_code: input.style_code.toUpperCase(),
    ages: input.ages || "",
    gender: input.gender || "",
    imageUrl: input.imageUrl,
    written_by: input.written_by || null,
  };

  // 같은 (코드, 연령대, 성별)에 언어마다 한 장씩 둔다.
  const { data, error } = await supabase
    .from("style_templates")
    .upsert({ ...row, locale }, { onConflict: "style_code,ages,gender,locale" });

  if (!error) return data;

  /*
   * 마이그레이션(20261110000000_style_templates_locale) 전 DB 에는 locale 칸도, 네 칸짜리
   * 유일 제약도 없다. 한국어 카드는 예전 방식으로 저장하고, 다른 언어는 저장할 자리가 없으므로
   * 무엇을 먼저 해야 하는지 알려 준다.
   */
  const beforeMigration = ["PGRST204", "42703", "42P10"].includes(error.code ?? "");
  if (!beforeMigration) throw error;
  if (locale !== DEFAULT_LOCALE) {
    throw new Error(
      "style_templates 에 locale 칸이 없습니다. 마이그레이션 20261110000000_style_templates_locale.sql 을 먼저 적용해 주세요."
    );
  }

  const legacy = await supabase
    .from("style_templates")
    .upsert(row, { onConflict: "style_code,ages,gender" });

  if (legacy.error) throw legacy.error;
  return legacy.data;
}

/**
 * Uploads a template image to Storage and returns the public CDN URL.
 */
export async function uploadStyleTemplateImage(
  styleCode: string,
  ages: string,
  gender: string,
  file: File,
  locale: Locale = DEFAULT_LOCALE
) {
  const fileExt = file.name.split(".").pop();
  const cleanAges = (ages || "all").replace(/[^a-zA-Z0-9]/g, "");
  const cleanGender = gender || "unisex";
  // 한국어 카드의 파일 이름은 예전 그대로 두고, 다른 언어만 이름에 언어를 적는다.
  const localeTag = locale === DEFAULT_LOCALE ? "" : `_${locale}`;
  const fileName = `${styleCode.toUpperCase()}_${cleanAges}_${cleanGender}${localeTag}_${Date.now()}.${fileExt}`;
  const filePath = `templates/${fileName}`;

  const { error: uploadError } = await supabase.storage
    .from("style-images")
    .upload(filePath, file, {
      cacheControl: "31536000",
      upsert: true,
    });

  if (uploadError) {
    if (uploadError.message.includes("does not exist") || uploadError.message.includes("Bucket not found")) {
      throw new Error(
        "Supabase Storage에 'style-images' Public 버킷이 존재하지 않습니다. 버킷을 먼저 생성해 주세요."
      );
    }
    throw uploadError;
  }

  const { data: publicUrlData } = supabase.storage
    .from("style-images")
    .getPublicUrl(filePath);

  return publicUrlData?.publicUrl || "";
}

/** style_templates 에 실제로 채워져 있는 연령대. 나머지 연령대는 여기로 접는다. */
const CARD_FALLBACK_AGES = "30s";

/** 카드 아트가 없을 때 마지막으로 기대는 조합. */
const CARD_LAST_RESORT = { ages: CARD_FALLBACK_AGES, gender: "female" };

/** style_templates 에서 카드 고르기에 필요한 컬럼만. */
interface StyleTemplateRow {
  ages: string | null;
  gender: string | null;
  imageUrl: string | null;
  /** 카드 이미지의 언어. 칸이 없는 DB(마이그레이션 전)의 행은 한국어다([[rowLocaleOf]]). */
  locale?: string | null;
}

/**
 * 스타일 코드·연령대·성별에 맞는 스타일 ID 카드 이미지 후보를 우선순위대로
 * 돌려준다. 맨 앞이 최선이고, 뒤는 앞의 것을 못 쓸 때 쓸 대체안이다.
 *
 * 카드 아트는 전부 Supabase Storage(`style-images/templates/`)에 있고,
 * `style_templates` 가 (style_code, ages, gender) → URL 매핑을 들고 있다.
 * 로컬 `public/assets/identity-cards/` 규격은 폐기됐다.
 *
 * **연령대는 먼저 카드용으로 접는다([[styleCardAgesFor]]).** 카드 아트는 두
 * 벌뿐이라 `10s`·`25_below` 는 10대 카드(`style_templates.ages` 가 `25_below`
 * 또는 `10s`), 그 밖은 모두 `30s` 카드를 쓴다. 못 찾으면 그 성별의 30대 카드가
 * 디폴트다. 성별은 연령대보다 먼저 지킨다 — 25세 미만 남성에게 30대 "여성"
 * 카드를 주느니 30대 남성 카드를 주는 편이 맞다.
 *
 *   1) 정확히 (코드, 카드 연령대, 성별) — 카드 연령대 후보 순서대로
 *   2) (코드, 30s, 같은 성별)  ← 디폴트
 *   3) (코드, 아무 연령대, 같은 성별)
 *   4) (코드, 30s, female)
 *   5) 그 코드의 아무 카드
 *
 * **언어.** 카드에는 글자가 그려져 있어 언어마다 이미지를 따로 둔다(`style_templates.locale`).
 * `locale` 이 한국어가 아니면 그 언어의 카드를 위 1)~3) 순서로 먼저 놓고, 그 뒤에 한국어 카드를
 * 1)~5) 로 잇는다. 그 언어의 카드가 아직 없으면 결과는 한국어일 때와 같다. 성별이 다른 카드
 * (4·5 단계)는 한국어에서만 쓴다 — 언어를 맞추려고 성별을 바꾸지 않는다.
 *
 * 코드 하나당 행이 몇 개뿐이라 한 번에 다 읽어 와서 JS 로 고른다.
 * 그 코드에 깔린 카드가 아예 없으면 빈 배열이다.
 *
 * `client` 는 서버 라우트(app/api/style-cards/images)가 자기 클라이언트를 넘길 때만 쓴다.
 * 브라우저에서는 생략한다.
 */
export async function resolveStyleCardImageUrls(
  styleCode: string,
  ages?: string | null,
  gender?: string | null,
  client: Pick<ManagerClient, "from"> = supabase,
  locale: Locale = DEFAULT_LOCALE
): Promise<string[]> {
  if (!styleCode) return [];

  const cardAges = styleCardAgesFor(ages);

  // 아래 후보 고르기가 "조건에 맞는 첫 행" 에 기대므로 행 순서가 정해져
  // 있어야 한다. 정렬을 안 걸면 Postgres 물리 순서가 나와, 같은 질의가
  // 배포마다 다른 후보를 낼 수 있다.
  const { data, error } = await client
    .from("style_templates")
    // locale 칸을 이름으로 고르지 않는다 — 칸이 없는 DB(마이그레이션 전)에서도 읽혀야 한다.
    .select("*")
    .eq("style_code", styleCode.toUpperCase())
    .order("ages", { ascending: true })
    .order("gender", { ascending: true });

  if (error || !data || data.length === 0) {
    if (error) console.error("Failed to load style templates:", error);
    return [];
  }

  const rows = (data as StyleTemplateRow[]).filter((row) => !!row.imageUrl);
  if (rows.length === 0) return [];

  const koRows = rows.filter((row) => rowLocaleOf(row) === DEFAULT_LOCALE);
  const localeRows =
    locale === DEFAULT_LOCALE ? [] : rows.filter((row) => rowLocaleOf(row) === locale);

  const pickFrom =
    (pool: StyleTemplateRow[]) => (predicate: (row: StyleTemplateRow) => boolean) =>
      pool.find(predicate)?.imageUrl ?? undefined;
  const pickLocale = pickFrom(localeRows);
  const pick = pickFrom(koRows);

  const ordered = [
    // 요청 언어의 카드 — 성별을 지키는 단계까지만.
    ...cardAges.map((a) => pickLocale((r) => r.ages === a && r.gender === gender)),
    pickLocale((r) => r.ages === CARD_FALLBACK_AGES && r.gender === gender),
    pickLocale((r) => r.gender === gender),
    // 한국어 카드.
    ...cardAges.map((a) => pick((r) => r.ages === a && r.gender === gender)),
    pick((r) => r.ages === CARD_FALLBACK_AGES && r.gender === gender),
    pick((r) => r.gender === gender),
    pick((r) => r.ages === CARD_LAST_RESORT.ages && r.gender === CARD_LAST_RESORT.gender),
    koRows[0]?.imageUrl,
    // 한국어 카드가 한 장도 없는 코드에서 빈 카드만은 피한다.
    rows[0].imageUrl,
  ];

  // 같은 URL 이 여러 단계에 걸리는 게 보통이라(예: 30대 남성이면 1·2·3 이
  // 전부 같은 행) 중복을 걷어낸다.
  return Array.from(new Set(ordered.filter((url): url is string => !!url)));
}
