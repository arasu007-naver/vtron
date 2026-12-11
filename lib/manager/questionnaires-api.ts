import { DEFAULT_LOCALE, type Locale } from "@/lib/stmx-core/i18n/config";
import { localizeQuestionnaireItem } from "@/lib/stmx-core/i18n/localize";

import { supabase } from "./browser-supabase";

export interface QuestionnaireItemInput {
  type: "text" | "image";
  question_number: number;
  title: string;
  category?: string;
  image_url?: string;
  options: any[]; // JSON array of options
  is_inverse?: boolean;
  /**
   * 언어별 번역. `{ en: { title } }`. 선택지 번역은 `options[].translations` 에 둔다.
   * 설계: docs/db-i18n-design.md 1.3.
   */
  translations?: Record<string, { title?: string }>;
}

export interface QuestionnaireItem extends QuestionnaireItemInput {
  id: string;
  created_at: string;
  updated_at: string;
  site?: string;
  ages?: string | null;
  stage?: number | null;
  item_key?: string | null;
}

/**
 * Creates a new questionnaire item (Create).
 */
export async function createQuestionnaireItem(input: QuestionnaireItemInput) {
  const { data, error } = await supabase
    .from("questionnaire_items")
    .insert({
      type: input.type,
      question_number: input.question_number,
      title: input.title,
      category: input.category || null,
      image_url: input.image_url || null,
      options: input.options || [],
      is_inverse: input.is_inverse ?? false,
      ...(input.translations ? { translations: input.translations } : {}),
    })
    .select()
    .single();

  if (error) {
    throw error;
  }
  return data as QuestionnaireItem;
}

export interface ActiveQuestionnaireResult {
  version: number | null;
  items: QuestionnaireItem[];
  axisBounds?: Record<string, number>;
  scoreBands?: Record<string, any>;
  codeThreshold?: number;
}

/** 조회에 쓸 클라이언트. 서버 라우트는 요청자의 토큰 클라이언트를 넘기고, 브라우저는 생략한다. */
type DataClient = Pick<import("./browser-supabase").ManagerClient, "from">;

/**
 * Fetches the questionnaire items from the currently active questionnaire_version.
 * Falls back to questionnaire_items table if no active version is found.
 *
 * `locale` 을 넘기면 문항 제목·선택지 문구를 그 언어로 바꾸고 `translations` 는 뺀다
 * ([[localizeQuestionnaireItem]]). 점수·축·성별은 그대로라 계산 결과는 언어와 상관없다.
 * 관리 화면은 생략해 한국어 원문을 본다.
 */
export async function getActiveQuestionnaireData(
  type?: "text" | "image",
  client: DataClient = supabase,
  locale: Locale = DEFAULT_LOCALE
): Promise<ActiveQuestionnaireResult> {
  const localize = (items: QuestionnaireItem[]) =>
    items.map((item) => localizeQuestionnaireItem(item, locale));

  try {
    const { data: activeVersion, error: versionError } = await client
      .from("questionnaire_versions")
      .select("version, questionnaires, axis_bounds, score_bands, code_threshold")
      .eq("status", "active")
      .maybeSingle();

    if (
      !versionError &&
      activeVersion &&
      Array.isArray(activeVersion.questionnaires) &&
      activeVersion.questionnaires.length > 0
    ) {
      let rawItems = activeVersion.questionnaires as QuestionnaireItem[];
      if (type) {
        rawItems = rawItems.filter((it) => it.type === type);
      }
      const sorted = [...rawItems].sort((a, b) => {
        const byType = String(a.type).localeCompare(String(b.type));
        return byType !== 0 ? byType : Number(a.question_number) - Number(b.question_number);
      });

      return {
        version: activeVersion.version,
        items: localize(sorted),
        axisBounds: activeVersion.axis_bounds,
        scoreBands: activeVersion.score_bands,
        codeThreshold: activeVersion.code_threshold,
      };
    }
  } catch (err) {
    console.warn("Failed to fetch active questionnaire_version, falling back to questionnaire_items:", err);
  }

  // 활성 버전이 아직 없을 때만 작업본을 그대로 내보낸다. version 은 null 이다.
  return {
    version: null,
    items: localize(await getQuestionnaireItems(type, client)),
  };
}

/**
 * questionnaire_items 를 그대로 읽는다 (Read List).
 *
 * 이 표는 관리자가 문항을 짜는 '작업본'이다. 설문 응답자에게 나가는 것은
 * 활성 버전의 스냅샷이므로(getActiveQuestionnaireData), 응답자 화면이나
 * 계산 경로에서는 이 함수를 쓰면 안 된다. 문항을 편집하는 관리 화면만
 * 자기가 고치는 표를 그대로 봐야 하므로 이 함수를 쓴다.
 */
export async function getQuestionnaireItems(
  type?: "text" | "image",
  client: DataClient = supabase
): Promise<QuestionnaireItem[]> {
  let query = client.from("questionnaire_items").select("*").eq("site", "stmx");
  if (type) {
    query = query.eq("type", type);
  }

  const { data, error } = await query
    .order("type", { ascending: true })
    .order("question_number", { ascending: true });

  if (error) {
    throw error;
  }

  return (data || []) as QuestionnaireItem[];
}

/**
 * Fetches a single questionnaire item by ID (Read Single).
 */
export async function getQuestionnaireItemById(id: string) {
  const { data, error } = await supabase
    .from("questionnaire_items")
    .select("*")
    .eq("site", "stmx")
    .eq("id", id)
    .single();

  if (error) {
    throw error;
  }
  return data as QuestionnaireItem;
}

/**
 * Updates an existing questionnaire item by ID (Update).
 */
export async function updateQuestionnaireItem(id: string, input: Partial<QuestionnaireItemInput>) {
  const updatePayload: any = {};
  if (input.type !== undefined) updatePayload.type = input.type;
  if (input.question_number !== undefined) updatePayload.question_number = input.question_number;
  if (input.title !== undefined) updatePayload.title = input.title;
  if (input.image_url !== undefined) updatePayload.image_url = input.image_url;
  if (input.category !== undefined) updatePayload.category = input.category;
  if (input.options !== undefined) updatePayload.options = input.options;
  if (input.is_inverse !== undefined) updatePayload.is_inverse = input.is_inverse;
  if (input.translations !== undefined) updatePayload.translations = input.translations;

  const { data, error } = await supabase
    .from("questionnaire_items")
    .update({
      ...updatePayload,
      updated_at: new Date().toISOString(),
    })
    .eq("site", "stmx")
    .eq("id", id)
    .select()
    .single();

  if (error) {
    throw error;
  }
  return data as QuestionnaireItem;
}

/**
 * Deletes a questionnaire item by ID (Delete).
 * Attempts client-side delete first, and falls back to server API endpoint with admin client.
 */
export async function deleteQuestionnaireItem(id: string | number) {
  let lastClientError: any = null;

  // 1. Try client-side Supabase delete
  try {
    const { data, error } = await supabase
      .from("questionnaire_items")
      .delete()
      .eq("site", "stmx")
      .eq("id", id)
      .select();

    if (!error && data && data.length > 0) {
      return data;
    }
    if (error) {
      lastClientError = error;
    }
  } catch (err) {
    lastClientError = err;
  }

  // 2. Fallback to /api/manager/questionnaires endpoint
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;

    const res = await fetch(`/api/manager/questionnaires?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });

    const resJson = await res.json().catch(() => ({}));

    if (!res.ok) {
      const detailMsg = resJson.error || `HTTP ${res.status} 오류`;
      throw new Error(
        `문항(ID: ${id}) 삭제에 실패했습니다.\n\n` +
        `원인: ${detailMsg}\n\n` +
        `※ Supabase 대시보드 SQL Editor에서 'sqls/fix_questionnaire_items_rls.sql' 스크립트가 실행되었는지 확인해 주세요.`
      );
    }

    return resJson.deleted || [];
  } catch (serverErr: any) {
    console.error("Failed to delete questionnaire item:", serverErr, lastClientError);
    throw serverErr;
  }
}

/**
 * Uploads an option image to Storage and returns the public CDN URL.
 */
export async function uploadQuestionnaireImage(file: File) {
  const fileExt = file.name.split(".").pop();
  const fileName = `questionnaire_${Date.now()}.${fileExt}`;
  const filePath = `questionnaires/${fileName}`;

  const { error: uploadError } = await supabase.storage
    .from("style-images")
    .upload(filePath, file, {
      cacheControl: "3600",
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

/**
 * 특정 버전의 문항 스냅샷을 읽는다.
 *
 * 옛 답안을 해석할 때 questionnaire_items 를 id 로 찾으면 안 된다. 그 표는
 * 복구할 때마다 통째로 지웠다 다시 넣어 id 가 새로 매겨진다(실제로 v1 은
 * 65~97, 현재 작업본은 98~127 이다). 답안이 만들어진 버전의 스냅샷에서
 * 찾아야 그 시점의 문항을 만난다.
 */
export async function getQuestionnaireVersionItems(version: number): Promise<QuestionnaireItem[]> {
  const { data, error } = await supabase
    .from("questionnaire_versions")
    .select("questionnaires")
    .eq("version", version)
    .maybeSingle();

  if (error) {
    throw error;
  }
  if (!data || !Array.isArray(data.questionnaires)) {
    return [];
  }
  return data.questionnaires as QuestionnaireItem[];
}
