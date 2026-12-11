import { supabase } from "./browser-supabase";
import type { QuestionnaireItem } from "./questionnaires-api";
import type { ManagerClient as SupabaseClient } from "./browser-supabase";
import type { Locale } from "@/lib/stmx-core/i18n/config";
import { translationOf } from "@/lib/stmx-core/i18n/localize";
import {
  DEFAULT_CODE_THRESHOLD,
  buildVersionConfigFromSnapshot,
  computeAxisBounds,
  computeScoreBandsByAxis,
  type StyleCalculationVersionConfig,
} from "./util-functions";

/**
 * 설문 문항 · 계산식의 버전 대장(questionnaire_versions) 쓰기.
 *
 * questionnaire_items 는 관리 화면에서 제자리 수정되고, '새 설문 시작' 을 누르면
 * 통째로 지워진다. 그 전에 지금 문항 전체와, 그 문항에서 나오는 계산식 상수를
 * 한 행으로 얼려 둔다. 과거 user_questionnaire_logs 를 해석할 근거가 그 행이다.
 *
 * 계산식 상수는 손으로 적지 않고 문항에서 유도한다. 사람이 적으면 문항과
 * 어긋나는 순간을 아무도 모른 채 지나가기 때문이다.
 */

/*
 * 계산식 상수를 뽑는 함수는 lib/util-functions.ts 에 있다.
 *
 * 버전을 만들 때 쓰는 식과 그 버전으로 진단할 때 쓰는 식이 한 글자라도 달라지면
 * 저장된 상수와 실제 계산이 어긋난다. 그래서 구현을 한 곳에 두고 여기서 가져다 쓴다.
 */
export { computeAxisBounds, computeScoreBands, computeScoreBandsByAxis } from "./util-functions";
export type { ScoreBand } from "./util-functions";

/** 축 점수가 이 값 이상이면 코드의 앞 글자(E/T/S/D)를 준다. */
export const CODE_THRESHOLD = DEFAULT_CODE_THRESHOLD;

/** 얼려 둘 문항 하나의 모양. answers 의 키가 id 이므로 id 는 반드시 남긴다. */
export interface QuestionnaireSnapshotItem {
  id: QuestionnaireItem["id"];
  type: string;
  question_number: number;
  title: string;
  category: string | null;
  image_url: string | null;
  options: unknown[];
  is_inverse?: boolean;
  /** 문항 제목 번역. 선택지 번역은 options[].translations 에 함께 얼린다. */
  translations?: Record<string, unknown>;
}

/** questionnaire_items 를 얼려 둘 JSON 배열로 옮긴다. type, question_number 순서다. */
export function buildQuestionnaireSnapshot(
  items: QuestionnaireItem[]
): QuestionnaireSnapshotItem[] {
  return [...items]
    .sort((a, b) => {
      const byType = String(a.type).localeCompare(String(b.type));
      return byType !== 0 ? byType : Number(a.question_number) - Number(b.question_number);
    })
    .map((item) => ({
      id: item.id,
      type: item.type,
      question_number: item.question_number,
      title: item.title,
      category: item.category ?? null,
      image_url: item.image_url ?? null,
      options: Array.isArray(item.options) ? item.options : [],
      is_inverse: item.is_inverse ?? false,
      // 번역도 함께 얼린다. 배포된 버전만 사용자에게 나가므로, 여기서 빠지면 영문을 입력해도
      // 화면에 나오지 않는다(docs/db-i18n-design.md 1.3).
      translations: item.translations ?? {},
    }));
}

/**
 * 배포 전에 보여 줄 번역 누락 수. 문항 제목은 모든 문항, 선택지 문구는 글 문항만 센다 — 이미지
 * 문항의 선택지 text("여성 선택지 1")는 관리 화면에만 나와 번역하지 않는다(docs/db-i18n-design.md 1.3).
 * 누락분은 배포를 막지 않고 한국어로 나간다.
 */
export function questionnaireTranslationGaps(
  items: Pick<QuestionnaireItem, "type" | "options" | "translations">[],
  locale: Locale
): { items: number; options: number } {
  let missingItems = 0;
  let missingOptions = 0;
  for (const item of items) {
    if (translationOf(item.translations, "title", locale) === null) missingItems++;
    if (item.type !== "text" || !Array.isArray(item.options)) continue;
    for (const opt of item.options) {
      if (translationOf((opt as { translations?: unknown })?.translations, "text", locale) === null) missingOptions++;
    }
  }
  return { items: missingItems, options: missingOptions };
}

export interface CreatedQuestionnaireVersion {
  version: number;
  itemCount: number;
  axisBounds: Record<string, number>;
}

/**
 * 지금 문항을 다음 버전으로 얼려 한 행 추가하고, 그 행을 활성 버전으로 만든다.
 *
 * version 은 현재 최대값 + 1 이고, 한 행도 없으면 1 이다.
 *
 * 활성 버전은 항상 하나여야 하므로(questionnaire_versions_one_active 부분 유니크
 * 인덱스) 새 행을 넣기 전에 기존 활성 행을 archived 로 내린다. 그 뒤 INSERT 가
 * 실패하면 활성 버전이 하나도 없는 상태로 남으므로, 내렸던 행을 되돌린다.
 */
export async function createQuestionnaireVersion(
  items: QuestionnaireItem[],
  label?: string
): Promise<CreatedQuestionnaireVersion> {
  const { data: latest, error: latestError } = await supabase
    .from("questionnaire_versions")
    .select("version")
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestError) {
    throw new Error(`버전 조회 실패: ${latestError.message}`);
  }

  const version = (latest?.version ?? 0) + 1;
  const axisBounds = computeAxisBounds(items);
  const snapshot = buildQuestionnaireSnapshot(items);

  // 되돌릴 수 있도록 지금 활성 버전을 먼저 확인한다.
  const { data: previousActive, error: previousError } = await supabase
    .from("questionnaire_versions")
    .select("version")
    .eq("status", "active")
    .maybeSingle();

  if (previousError) {
    throw new Error(`활성 버전 조회 실패: ${previousError.message}`);
  }

  if (previousActive) {
    const { error: demoteError } = await supabase
      .from("questionnaire_versions")
      .update({ status: "archived" })
      .eq("version", previousActive.version);

    if (demoteError) {
      throw new Error(`이전 버전 보관 처리 실패: ${demoteError.message}`);
    }
  }

  const { error: insertError } = await supabase.from("questionnaire_versions").insert({
    version,
    label: label ?? null,
    status: "active",
    questionnaires: snapshot,
    axis_bounds: axisBounds,
    score_bands: computeScoreBandsByAxis(axisBounds),
    code_threshold: CODE_THRESHOLD,
    activated_at: new Date().toISOString(),
  });

  if (insertError) {
    if (previousActive) {
      // 활성 버전이 없는 상태로 두지 않는다. 이 복구까지 실패하면 그 사실을 함께 알린다.
      const { error: restoreError } = await supabase
        .from("questionnaire_versions")
        .update({ status: "active" })
        .eq("version", previousActive.version);

      if (restoreError) {
        throw new Error(
          `버전 저장 실패: ${insertError.message} / 이전 버전(v${previousActive.version}) 복구도 실패했습니다: ${restoreError.message}`
        );
      }
    }
    throw new Error(`버전 저장 실패: ${insertError.message}`);
  }

  return { version, itemCount: snapshot.length, axisBounds };
}

/* ------------------------------------------------------- 진단용 버전 해석 */

export interface ResolvedStyleVersion {
  /** 실제로 쓸 버전. null 이면 이전 계산 방식이다. 로그·프로필에 이 값을 적는다. */
  version: number | null;
  /** null 이면 calculateStyleCodes 가 예전 상수(±18/±22, 임계 6)로 계산한다. */
  config: StyleCalculationVersionConfig | null;
}

/**
 * 답안에 실린 버전으로 계산 설정을 만든다.
 *
 * 규칙은 둘뿐이다.
 *   · 버전이 없으면(null/undefined/숫자 아님) 이전 계산 방식을 그대로 쓴다.
 *     활성 버전을 끌어다 씌우지 않는다. 어느 문항으로 만들어진 답안인지 모르는
 *     채 지금 문항의 척도를 적용하면 계산이 조용히 어긋나기 때문이다.
 *   · 버전이 있으면 그 행에 이미 계산되어 있는 axis_bounds · score_bands ·
 *     code_threshold 를 그대로 쓴다. 버전을 만들 때 문항에서 유도해 넣어 둔
 *     값이므로 진단할 때 다시 셀 이유가 없다. questionnaires 는 문항 30개와
 *     선택지 이미지 URL 까지 든 큰 JSONB 라, 진단마다 끌어오지 않는다.
 *
 * 버전 번호는 있는데 그 행이 없으면 version 을 null 로 되돌린다. 없는 버전을
 * 로그에 적으면 외래키에 걸려 저장 자체가 실패한다.
 */
export async function resolveStyleVersionConfig(
  client: SupabaseClient,
  requested: unknown
): Promise<ResolvedStyleVersion> {
  const parsed = Number(requested);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { version: null, config: null };
  }

  const { data, error } = await client
    .from("questionnaire_versions")
    .select("version, axis_bounds, score_bands, code_threshold")
    .eq("version", parsed)
    .maybeSingle();

  if (error || !data) {
    console.warn(`questionnaire_versions v${parsed} 를 찾지 못해 이전 계산 방식으로 처리한다.`, error);
    return { version: null, config: null };
  }

  const storedBounds = data.axis_bounds as Record<string, number> | null;

  if (storedBounds && Object.keys(storedBounds).length > 0) {
    return {
      version: data.version,
      config: {
        version: data.version,
        axisBounds: storedBounds,
        scoreBands: data.score_bands ?? undefined,
        codeThreshold: data.code_threshold ?? DEFAULT_CODE_THRESHOLD,
      },
    };
  }

  /*
   * 상수가 비어 있는 행. 손으로 넣었거나 예전 방식으로 만들어진 행이다.
   * 이때만 문항 묶음을 끌어와 유도한다. 그냥 두면 예전 상수로 계산돼
   * 그 버전의 척도가 아닌 값이 나온다.
   */
  const { data: snapshotRow } = await client
    .from("questionnaire_versions")
    .select("questionnaires")
    .eq("version", parsed)
    .maybeSingle();

  const fromSnapshot = buildVersionConfigFromSnapshot(
    data.version,
    snapshotRow?.questionnaires,
    data.code_threshold
  );

  if (fromSnapshot) {
    console.warn(`questionnaire_versions v${data.version} 에 axis_bounds 가 비어 있어 문항에서 유도했다.`);
    return { version: data.version, config: fromSnapshot };
  }

  // 문항 묶음마저 비어 있으면 근거가 없다. 버전만 기록하고 이전 계산 방식으로 간다.
  console.warn(`questionnaire_versions v${data.version} 에 계산 근거가 없어 이전 계산 방식으로 처리한다.`);
  return { version: data.version, config: null };
}
