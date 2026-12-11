// 네이버 노크잇 프로모션 3단계 설문: 계산·검증 순수 함수.
// 문항은 코드 상수가 아니라 인자로 받는다(DB 의 site='knockit' 행을 knockitItemFromRow 로 바꿔 넘긴다).
// 설계: docs/superpowers/specs/2026-12-08-knockit-3stage-survey-design.md 5-4, 6, 7-1

import type { KnockitCatalog } from "./promo-knockit-catalog.ts";

export type PromoAxis = "E/I" | "C/T" | "S/R" | "D/M";
export type PromoSide = "A" | "B";
export type PromoGender = "F" | "M";
export type KnockitAnswer = "Y" | "N" | "A" | "B";
export type KnockitStage = 1 | 2 | 3;

/**
 * 문항 연령 묶음. 스타일 ID 카드·결과 문장과 같은 두 벌이다(설계 2026-12-09-knockit-question-ages-design.md).
 * 설문의 5개 연령대 중 25세 미만(옛 `10s` 포함)만 `25_below`, 나머지는 `30s`.
 */
export const KNOCKIT_AGES = ["25_below", "30s"] as const;
export type KnockitAges = (typeof KNOCKIT_AGES)[number];

/**
 * 노크잇 캠페인의 고정 연령 묶음(설계 2026-12-09-knockit-open-survey-design.md 4-3-1).
 * 서버는 연령대를 클라이언트에서 받지 않고 이 값으로 정한다.
 */
export const KNOCKIT_FIXED_AGE_BAND = "25_below" as const satisfies KnockitAges;

export function knockitAgesFor(ages: string | null | undefined): KnockitAges {
  return ages === "25_below" || ages === "10s" ? "25_below" : "30s";
}

const isKnockitAges = (value: unknown): value is KnockitAges =>
  typeof value === "string" && (KNOCKIT_AGES as readonly string[]).includes(value);

export interface KnockitOption {
  value: KnockitAnswer;
  text?: string;
  /** 1·2단계: 이 선택지를 고르면 세는 극 글자(E,I,T,C,S,R,D,M). */
  pole?: string;
  /** 3단계: 이 선택지가 가리키는 카테고리 id. */
  categoryId?: string;
}

export interface KnockitItem {
  key: string;
  /** 연령 묶음. 같은 key 가 묶음마다 한 행씩 있다(2·3단계는 문구·사진이 같다). */
  ages: KnockitAges;
  stage: KnockitStage;
  type: "text" | "image";
  order: number;
  title: string;
  /** 1·2단계 */
  axis?: PromoAxis;
  /** 3단계: 두 카테고리 id 를 정렬해 "+" 로 이은 값 */
  pairKey?: string;
  /** 정확히 2개. 1단계: Y,N / 2·3단계: A,B */
  options: KnockitOption[];
}

export const PROMO_KNOCKIT_QUESTION_SET = "knockit-v5";

/** 코드 글자 순서이자 점수 표기 순서. [축, 양 극 글자, 반대 극 글자] */
const AXES: readonly (readonly [PromoAxis, string, string])[] = [
  ["E/I", "E", "I"],
  ["C/T", "T", "C"],
  ["S/R", "S", "R"],
  ["D/M", "D", "M"],
];
const AXIS_NAMES = new Set<string>(AXES.map(([axis]) => axis));
const POLES_BY_AXIS = new Map<PromoAxis, readonly [string, string]>(
  AXES.map(([axis, pos, neg]) => [axis, [pos, neg] as const]),
);

/** 축마다 [1단계 텍스트 수, 2단계 이미지 수] (Global constraints 의 배분) */
const ITEM_COUNTS: Record<PromoAxis, readonly [number, number]> = {
  "E/I": [1, 2],
  "C/T": [3, 4],
  "S/R": [3, 4],
  "D/M": [3, 4],
};

const ALL_STYLE_CODES: readonly string[] = AXES.reduce<string[]>(
  (codes, [, pos, neg]) => codes.flatMap((c) => [c + pos, c + neg]),
  [""],
);

const STAGE_VALUES: Record<KnockitStage, readonly [KnockitAnswer, KnockitAnswer]> = {
  1: ["Y", "N"],
  2: ["A", "B"],
  3: ["A", "B"],
};

type CodeMapping = Pick<KnockitCatalog, "categoriesByCode">;

/** 예: ("ei-1","F","A") → "knockit-ei-1-F-A.jpg" */
export function promoImageFile(key: string, gender: PromoGender, side: PromoSide): string {
  return `knockit-${key}-${gender}-${side}.jpg`;
}

/**
 * 양 극 응답 수 k (문항 수 n) → 1~9점(5 없음).
 * 아래쪽 k∈[0,⌊n/2⌋] → 1 + round(3k/⌊n/2⌋), 위쪽 k∈[⌈n/2⌉,n] → 6 + round(3(k−⌈n/2⌉)/(n−⌈n/2⌉)).
 * n 이 짝수이고 k = n/2 이면 아래쪽(4점)으로 본다. 실제 배분은 축마다 홀수라 생기지 않는다.
 */
export function promoAxisScore(k: number, n: number): 1 | 2 | 3 | 4 | 6 | 7 | 8 | 9 {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`n out of range: ${n}`);
  if (!Number.isInteger(k) || k < 0 || k > n) throw new RangeError(`k out of range: ${k} (n=${n})`);
  const low = Math.floor(n / 2);
  const high = Math.ceil(n / 2);
  let score: number;
  if (k <= low) {
    score = low === 0 ? 1 : 1 + Math.round((3 * k) / low);
  } else {
    const span = n - high;
    score = span === 0 ? 9 : 6 + Math.round((3 * (k - high)) / span);
  }
  return score as 1 | 2 | 3 | 4 | 6 | 7 | 8 | 9;
}

/** 두 카테고리 id 를 정렬해 "+" 로 잇는다. */
export function knockitPairKey(a: string, b: string): string {
  return [a, b].sort().join("+");
}

/** 1·2단계 답만 센다. 고른 선택지의 pole 이 그 축 양 극 글자면 k+1. */
export function scoreKnockitAnswers(
  items: readonly KnockitItem[],
  answers: Record<string, KnockitAnswer>,
): {
  styleCode: string;
  styleIntensity: string;
  scores: Record<PromoAxis, number>;
  counts: Record<PromoAxis, { k: number; n: number }>;
} {
  const counts: Record<PromoAxis, { k: number; n: number }> = {
    "E/I": { k: 0, n: 0 },
    "C/T": { k: 0, n: 0 },
    "S/R": { k: 0, n: 0 },
    "D/M": { k: 0, n: 0 },
  };
  for (const item of items) {
    if (item.stage === 3 || !item.axis) continue;
    const count = counts[item.axis];
    count.n += 1;
    const answer = Object.hasOwn(answers, item.key) ? answers[item.key] : undefined;
    const chosen = item.options.find((option) => option.value === answer);
    if (chosen && chosen.pole === POLES_BY_AXIS.get(item.axis)![0]) count.k += 1;
  }
  const scores = {} as Record<PromoAxis, number>;
  let styleCode = "";
  let styleIntensity = "";
  for (const [axis, positive, negative] of AXES) {
    const score = promoAxisScore(counts[axis].k, counts[axis].n);
    scores[axis] = score;
    styleCode += score >= 6 ? positive : negative;
    styleIntensity += String(score);
  }
  return { styleCode, styleIntensity, scores, counts };
}

/** 그 성별·코드에 걸린 카테고리 id 목록(1개 또는 2개). 매핑에 없으면 []. */
export function categoriesFor(catalog: CodeMapping, gender: PromoGender, styleCode: string): string[] {
  const byCode = catalog.categoriesByCode[gender];
  if (!byCode || !Object.hasOwn(byCode, styleCode)) return [];
  return [...byCode[styleCode]];
}

/** 카테고리가 2개인 코드면 그 쌍의 3단계 문항(order 순). 아니면 []. */
export function splitItemsFor(
  items: readonly KnockitItem[],
  catalog: CodeMapping,
  gender: PromoGender,
  styleCode: string,
): KnockitItem[] {
  const categories = categoriesFor(catalog, gender, styleCode);
  if (categories.length !== 2) return [];
  const pairKey = knockitPairKey(categories[0], categories[1]);
  return items
    .filter((item) => item.stage === 3 && item.pairKey === pairKey)
    .sort((a, b) => a.order - b.order);
}

/**
 * 그 참여자가 받는 3단계 문항(order 순). 노크잇 캠페인은 누구나 성별에 따른 세부 문항을 받는다.
 * - 카테고리가 2개인 코드: 그 쌍의 문항([[splitItemsFor]]). 답의 다수결로 카테고리를 정한다.
 * - 카테고리가 1개인 코드: 그 성별의 대표 쌍(매핑에 쓰인 쌍 중 쌍 키 순 첫째)의 문항. 답은 기록만 하고
 *   카테고리는 바꾸지 않는다.
 * 그 성별에 쌍이 없으면 [].
 */
export function detailItemsFor(
  items: readonly KnockitItem[],
  catalog: CodeMapping,
  gender: PromoGender,
  styleCode: string,
): KnockitItem[] {
  const split = splitItemsFor(items, catalog, gender, styleCode);
  if (split.length > 0) return split;
  const byCode = catalog.categoriesByCode[gender] ?? {};
  const pairs = new Set<string>();
  for (const ids of Object.values(byCode)) {
    if (ids.length === 2) pairs.add(knockitPairKey(ids[0], ids[1]));
  }
  const first = [...pairs].sort()[0];
  if (first === undefined) return [];
  return items.filter((item) => item.stage === 3 && item.pairKey === first).sort((a, b) => a.order - b.order);
}

/**
 * 카테고리 1개면 그것, 2개면 3단계 답의 다수결.
 * 매핑이 비었거나 3개 이상, 3단계 답이 빠졌거나 동점이면 Error(데이터·호출 오류. validate 를 먼저 거친다).
 */
export function decideKnockitCategory(
  items: readonly KnockitItem[],
  catalog: CodeMapping,
  gender: PromoGender,
  styleCode: string,
  answers: Record<string, KnockitAnswer>,
): string {
  const categories = categoriesFor(catalog, gender, styleCode);
  if (categories.length === 1) return categories[0];
  if (categories.length !== 2) {
    throw new Error(`knockit catalog: ${gender} ${styleCode} has ${categories.length} categories`);
  }
  const votes = new Map<string, number>(categories.map((id) => [id, 0]));
  for (const item of splitItemsFor(items, catalog, gender, styleCode)) {
    const answer = Object.hasOwn(answers, item.key) ? answers[item.key] : undefined;
    const chosen = item.options.find((option) => option.value === answer);
    if (!chosen?.categoryId || !votes.has(chosen.categoryId)) {
      throw new Error(`knockit split answer missing or invalid: ${item.key}`);
    }
    votes.set(chosen.categoryId, votes.get(chosen.categoryId)! + 1);
  }
  const [a, b] = categories;
  const va = votes.get(a)!;
  const vb = votes.get(b)!;
  if (va === vb) throw new Error(`knockit split tie for ${gender} ${styleCode}`);
  return va > vb ? a : b;
}

export type KnockitValidation =
  | {
      ok: true;
      answers: Record<string, KnockitAnswer>;
      styleCode: string;
      styleIntensity: string;
      categoryId: string;
    }
  | { ok: false; error: "missing" | "unknown_id" | "bad_value" | "split_missing" | "split_unexpected" };

/**
 * 제출 답 검증. 검사 순서: 객체가 아님(missing) → 모르는 키(unknown_id) → 값 종류(bad_value)
 * → 1·2단계 빠짐(missing) → 3단계: 필요 없는 답(split_unexpected) → 필요한 답 빠짐(split_missing).
 */
export function validateKnockitAnswers(
  items: readonly KnockitItem[],
  catalog: CodeMapping,
  gender: PromoGender,
  answers: unknown,
): KnockitValidation {
  if (typeof answers !== "object" || answers === null || Array.isArray(answers)) {
    return { ok: false, error: "missing" };
  }
  const record = answers as Record<string, unknown>;
  const byKey = new Map(items.map((item) => [item.key, item]));
  const keys = Object.keys(record);
  if (keys.some((key) => !byKey.has(key))) return { ok: false, error: "unknown_id" };
  for (const key of keys) {
    const allowed: readonly unknown[] = STAGE_VALUES[byKey.get(key)!.stage];
    if (!allowed.includes(record[key])) return { ok: false, error: "bad_value" };
  }
  for (const item of items) {
    if (item.stage !== 3 && !Object.hasOwn(record, item.key)) return { ok: false, error: "missing" };
  }
  const typed = record as Record<string, KnockitAnswer>;
  const { styleCode, styleIntensity } = scoreKnockitAnswers(items, typed);
  const splitKeys = new Set(detailItemsFor(items, catalog, gender, styleCode).map((item) => item.key));
  for (const key of keys) {
    if (byKey.get(key)!.stage === 3 && !splitKeys.has(key)) return { ok: false, error: "split_unexpected" };
  }
  for (const key of splitKeys) {
    if (!Object.hasOwn(record, key)) return { ok: false, error: "split_missing" };
  }
  const categoryId = decideKnockitCategory(items, catalog, gender, styleCode, typed);
  return { ok: true, answers: { ...typed }, styleCode, styleIntensity, categoryId };
}

/** 한 연령 묶음의 문항만. 계산·검증·스냅샷은 언제나 한 묶음으로 한다. */
export function knockitItemsForAges<T extends Pick<KnockitItem, "ages">>(items: readonly T[], ages: KnockitAges): T[] {
  return items.filter((item) => item.ages === ages);
}

/** 연령 묶음마다 [[checkKnockitItems]] 를 돌린다. 두 묶음이 모두 있어야 한다. 문제 앞에 `[묶음]` 을 붙인다. */
export function checkKnockitItemsByAges(items: readonly KnockitItem[], catalog: CodeMapping): string[] {
  const problems: string[] = [];
  for (const ages of KNOCKIT_AGES) {
    const group = knockitItemsForAges(items, ages);
    if (group.length === 0) {
      problems.push(`[${ages}] no items`);
      continue;
    }
    for (const problem of checkKnockitItems(group, catalog)) problems.push(`[${ages}] ${problem}`);
  }
  for (const item of items) {
    if (!isKnockitAges(item.ages)) problems.push(`item ${item.key}: bad ages ${String(item.ages)}`);
  }
  return problems;
}

/** 한 연령 묶음의 문항 데이터 검사. 문제 목록(정상이면 []). */
export function checkKnockitItems(items: readonly KnockitItem[], catalog: CodeMapping): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  const axisCounts = new Map<string, number>(); // `${axis}|${stage}`
  const pairItems = new Map<string, KnockitItem[]>();

  for (const item of items) {
    const where = `item ${item.key}`;
    if (seen.has(item.key)) problems.push(`${where}: duplicate key`);
    seen.add(item.key);

    const expected = STAGE_VALUES[item.stage];
    if (!expected) {
      problems.push(`${where}: bad stage ${item.stage}`);
      continue;
    }
    if (item.options.length !== 2 || item.options[0].value !== expected[0] || item.options[1].value !== expected[1]) {
      problems.push(`${where}: options must be ${expected.join(",")}`);
    }

    if (item.stage === 1 || item.stage === 2) {
      if (item.type !== (item.stage === 1 ? "text" : "image")) problems.push(`${where}: bad type ${item.type}`);
      if (!item.axis || !POLES_BY_AXIS.has(item.axis)) {
        problems.push(`${where}: bad axis ${item.axis}`);
        continue;
      }
      const poles = POLES_BY_AXIS.get(item.axis)!;
      const optionPoles = item.options.map((option) => option.pole).sort();
      if (optionPoles.length !== 2 || optionPoles.join() !== [...poles].sort().join()) {
        problems.push(`${where}: option poles must be ${poles.join(",")}`);
      }
      const countKey = `${item.axis}|${item.stage}`;
      axisCounts.set(countKey, (axisCounts.get(countKey) ?? 0) + 1);
    } else {
      // 3단계: 글자 카드(선택지 text) 또는 사진(파일명은 문항 키·성별·쪽으로 정해진다 → promoImageFile).
      if (item.type === "text" && item.options.some((option) => !option.text)) problems.push(`${where}: stage-3 cards need option text`);
      if (!item.pairKey) {
        problems.push(`${where}: missing pairKey`);
        continue;
      }
      const list = pairItems.get(item.pairKey) ?? [];
      list.push(item);
      pairItems.set(item.pairKey, list);
      const members = item.pairKey.split("+");
      const ids = item.options.map((option) => option.categoryId ?? "");
      if (ids.length !== 2 || knockitPairKey(ids[0], ids[1]) !== item.pairKey || ids[0] === ids[1]) {
        problems.push(`${where}: option categoryIds ${ids.join(",")} do not match pair ${members.join(",")}`);
      }
    }
  }

  for (const [axis] of AXES) {
    ITEM_COUNTS[axis].forEach((want, index) => {
      const stage = index + 1;
      const got = axisCounts.get(`${axis}|${stage}`) ?? 0;
      if (got !== want) problems.push(`axis ${axis} stage ${stage}: ${got} items, want ${want}`);
    });
  }

  const neededPairs = new Set<string>();
  for (const gender of ["F", "M"] as const) {
    for (const ids of Object.values(catalog.categoriesByCode[gender] ?? {})) {
      if (ids.length === 2) neededPairs.add(knockitPairKey(ids[0], ids[1]));
    }
  }
  for (const pairKey of neededPairs) {
    const count = pairItems.get(pairKey)?.length ?? 0;
    if (count === 0 || count % 2 === 0) problems.push(`pair ${pairKey}: ${count} items, want an odd number`);
  }
  for (const pairKey of pairItems.keys()) {
    if (!neededPairs.has(pairKey)) problems.push(`pair ${pairKey}: not used by the catalog`);
  }
  return problems;
}

/** 카탈로그 검사. 문제 목록(정상이면 []). */
export function checkKnockitCatalog(catalog: KnockitCatalog): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const category of catalog.categories) {
    if (!category.id) problems.push(`category with empty id`);
    if (ids.has(category.id)) problems.push(`category ${category.id}: duplicate id`);
    ids.add(category.id);
    if (!category.name) problems.push(`category ${category.id}: empty name`);
    if (category.brands.length === 0) problems.push(`category ${category.id}: no brands`);
    // 예시 카탈로그에서만 [임시] 브랜드를 허용한다. 확정(pseudo=false)이면 [임시] 가 남아 있으면 안 된다.
    if (!catalog.pseudo && [category.name, ...category.brands].some((text) => text.startsWith("[임시]"))) {
      problems.push(`category ${category.id}: [임시] left in a final catalog`);
    }
  }
  for (const gender of ["F", "M"] as const) {
    const byCode = catalog.categoriesByCode[gender] ?? {};
    for (const code of ALL_STYLE_CODES) {
      if (!Object.hasOwn(byCode, code)) problems.push(`${gender} ${code}: missing`);
    }
    for (const [code, list] of Object.entries(byCode)) {
      if (!ALL_STYLE_CODES.includes(code)) problems.push(`${gender} ${code}: not a style code`);
      if (list.length < 1 || list.length > 2) problems.push(`${gender} ${code}: ${list.length} categories, want 1 or 2`);
      if (new Set(list).size !== list.length) problems.push(`${gender} ${code}: duplicate category`);
      for (const id of list) {
        if (!ids.has(id)) problems.push(`${gender} ${code}: unknown category ${id}`);
      }
    }
  }
  return problems;
}

/** questionnaire_items 의 site='knockit' 행에서 쓰는 칸. */
export interface KnockitItemRow {
  item_key: string | null;
  /** 연령 묶음(25_below·30s). 노크잇 행은 반드시 있다. */
  ages: string | null;
  stage: number | null;
  type: string;
  question_number: number;
  title: string;
  /** 1·2단계: 축, 3단계: pairKey */
  category: string | null;
  options: unknown;
}

const isString = (value: unknown): value is string => typeof value === "string";

function optionFromJson(raw: unknown): KnockitOption | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  if (record.value !== "Y" && record.value !== "N" && record.value !== "A" && record.value !== "B") return null;
  const option: KnockitOption = { value: record.value };
  for (const field of ["text", "pole", "categoryId"] as const) {
    if (record[field] === undefined || record[field] === null) continue;
    if (!isString(record[field])) return null;
    option[field] = record[field];
  }
  return option;
}

/** DB 행 → 계산용 문항. 모양이 틀리면 null. 선택지의 다른 칸(images 등)은 버린다. */
export function knockitItemFromRow(row: KnockitItemRow): KnockitItem | null {
  if (!isString(row.item_key) || row.item_key === "") return null;
  if (!isKnockitAges(row.ages)) return null;
  if (row.stage !== 1 && row.stage !== 2 && row.stage !== 3) return null;
  if (row.type !== "text" && row.type !== "image") return null;
  if (!Number.isInteger(row.question_number)) return null;
  if (!isString(row.title)) return null;
  if (!isString(row.category) || row.category === "") return null;
  if (!Array.isArray(row.options) || row.options.length !== 2) return null;
  const options: KnockitOption[] = [];
  for (const raw of row.options) {
    const option = optionFromJson(raw);
    if (!option) return null;
    options.push(option);
  }
  const values = STAGE_VALUES[row.stage];
  if (options[0].value !== values[0] || options[1].value !== values[1]) return null;

  const item: KnockitItem = {
    key: row.item_key,
    ages: row.ages,
    stage: row.stage,
    type: row.type,
    order: row.question_number,
    title: row.title,
    options,
  };
  if (row.stage === 3) {
    item.pairKey = row.category;
  } else {
    if (!AXIS_NAMES.has(row.category)) return null;
    item.axis = row.category as PromoAxis;
  }
  return item;
}

/** 계산용 문항 → DB 행(시드 작성용). */
export function knockitRowFromItem(item: KnockitItem): KnockitItemRow & { site: "knockit" } {
  return {
    site: "knockit",
    item_key: item.key,
    ages: item.ages,
    stage: item.stage,
    type: item.type,
    question_number: item.order,
    title: item.title,
    category: (item.stage === 3 ? item.pairKey : item.axis) ?? null,
    options: item.options.map((option) => ({ ...option })),
  };
}

/** promo_results.question_snapshot: 결과를 다시 계산하는 데 필요한 값만. */
export function knockitQuestionSnapshot(items: readonly KnockitItem[]): unknown {
  return items.map((item) => {
    const snap: Record<string, unknown> = { key: item.key, ages: item.ages, stage: item.stage };
    if (item.axis !== undefined) snap.axis = item.axis;
    if (item.pairKey !== undefined) snap.pairKey = item.pairKey;
    snap.options = item.options.map((option) => {
      const o: Record<string, unknown> = { value: option.value };
      if (option.pole !== undefined) o.pole = option.pole;
      if (option.categoryId !== undefined) o.categoryId = option.categoryId;
      return o;
    });
    return snap;
  });
}
