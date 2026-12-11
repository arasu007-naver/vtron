/**
 * 스타일 설문(questionaires-agent)의 문항·선택지를 다루는 순수 함수.
 *
 * 웹은 `lib/util-functions` 에서 다시 내보내 쓰고, 앱과 `/api/questionnaire/active` 라우트는 여기서
 * 직접 가져온다. 화면마다 따로 구현하면 문항 순서나 선택지 순서가 어긋나 같은 답안이 다른
 * 점수로 계산될 수 있어 한 곳에 둔다.
 */

/** 활성 설문 버전 스냅샷(`questionnaire_versions.questionnaires`)의 문항 한 개. */
export interface QuestionnaireItem {
  id: string;
  type: "text" | "image";
  question_number: number;
  title: string;
  /** 축(E/I · C/T · S/R · D/M). */
  category?: string | null;
  image_url?: string | null;
  /** 원본 선택지. 모양이 여러 가지라 [[normalizeQuestionnaireOptions]] 로 맞춰 쓴다. */
  options: unknown[];
  is_inverse?: boolean | null;
}

export interface NormalizedOption {
  value: string;
  label: string;
  text?: string;
  imageUrl?: string;
  gender?: string;
  Q?: string;
  category?: string;
  score?: number;
}

/**
 * 설문 문항의 options 배열을 정규화한다.
 */
export function normalizeQuestionnaireOptions(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  raw: any[] | null | undefined
): NormalizedOption[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((opt, index) => {
    if (typeof opt === "string") {
      return { value: opt, label: opt, text: opt };
    }
    if (opt && typeof opt === "object") {
      const rawScore = opt.score !== undefined ? opt.score : opt.value;
      const value = rawScore !== undefined ? rawScore : index;
      const text = opt.text ?? opt.label ?? opt.title ?? String(value);
      const label = opt.label ?? opt.text ?? opt.title ?? String(value);
      const imageUrl = opt.image_url ?? opt.imageUrl ?? opt.url;
      const gender = opt.gender;
      return {
        value: String(value),
        label: String(label),
        text: String(text),
        imageUrl,
        gender: gender ? String(gender) : undefined,
        score: typeof rawScore === "number" ? rawScore : !Number.isNaN(Number(rawScore)) ? Number(rawScore) : undefined,
      };
    }
    return { value: String(index), label: String(opt), text: String(opt) };
  });
}

/**
 * 설문 문항의 선택지 목록을 score(점수) 기준으로 정렬한다.
 * - 정방향 (isInverse = false): score가 점점 커지게 (오름차순: 작은 점수 -> 큰 점수)
 * - 역방향 (isInverse = true): score가 점점 작아지게 (내림차순: 큰 점수 -> 작은 점수)
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function sortOptionsByScore<T extends { value?: string | number; score?: number | string; [key: string]: any }>(
  options: T[],
  isInverse: boolean = false
): T[] {
  if (!Array.isArray(options)) return [];

  const hasNumbers = options.length > 0 && options.every((opt) => {
    const rawVal = opt?.score !== undefined ? opt?.score : opt?.value;
    const num = Number(rawVal);
    return !Number.isNaN(num) && rawVal !== "" && rawVal !== null && rawVal !== undefined;
  });

  let sorted: T[];
  if (hasNumbers) {
    if (isInverse) {
      // 역방향 (is_inverse = true): score가 점점 작아지게 (내림차순, 큰 점수 -> 작은 점수)
      sorted = [...options].sort((a, b) => {
        const valA = Number(a?.score !== undefined ? a?.score : a?.value);
        const valB = Number(b?.score !== undefined ? b?.score : b?.value);
        return valB - valA;
      });
    } else {
      // 정방향 (is_inverse = false): score가 점점 커지게 (오름차순, 작은 점수 -> 큰 점수)
      sorted = [...options].sort((a, b) => {
        const valA = Number(a?.score !== undefined ? a?.score : a?.value);
        const valB = Number(b?.score !== undefined ? b?.score : b?.value);
        return valA - valB;
      });
    }
  } else {
    sorted = isInverse ? [...options].reverse() : [...options];
  }

  return sorted;
}

/** 프로필 성별(`female`·`male`) → 이미지 선택지의 성별 표기(`F`·`M`). 모르면 null. */
export function genderCode(gender: string | null | undefined): "F" | "M" | null {
  return gender === "male" ? "M" : gender === "female" ? "F" : null;
}

/** 축(category)별로 묶어 question_number 순으로 세운 뒤, 축 이름순으로 하나씩 번갈아 뽑는다. */
function roundRobinByCategory<T extends QuestionnaireItem>(items: T[]): T[] {
  const byCategory: Record<string, T[]> = {};
  for (const item of items) {
    const category = item.category || "default";
    (byCategory[category] ??= []).push(item);
  }
  for (const list of Object.values(byCategory)) {
    list.sort((a, b) => a.question_number - b.question_number);
  }

  const categories = Object.keys(byCategory).sort();
  const ordered: T[] = [];
  for (let index = 0; ; index++) {
    let picked = false;
    for (const category of categories) {
      const item = byCategory[category][index];
      if (item) {
        ordered.push(item);
        picked = true;
      }
    }
    if (!picked) return ordered;
  }
}

/**
 * 설문 화면에 낼 문항 순서 — 웹 `/questionaires-agent` 와 같은 규칙.
 *
 *  1. 텍스트 문항 전부, 그 뒤에 이미지 문항 전부.
 *  2. 각 묶음 안에서는 축을 번갈아 하나씩(한 축의 문항이 몰려 나오지 않게).
 *  3. 이미지 문항의 선택지는 사용자 성별이 아닌 것을 뺀다(성별 표기가 없는 선택지는 남긴다).
 */
export function orderSurveyItems<T extends QuestionnaireItem>(items: T[], gender?: string | null): T[] {
  const code = genderCode(gender);

  const text = roundRobinByCategory(items.filter((item) => item.type === "text"));
  const image = roundRobinByCategory(
    items
      .filter((item) => item.type === "image")
      .map((item) => ({
        ...item,
        options:
          code && Array.isArray(item.options)
            ? item.options.filter((opt) => {
                if (opt && typeof opt === "object") {
                  const { gender: optGender, gender_code: optGenderCode } = opt as {
                    gender?: unknown;
                    gender_code?: unknown;
                  };
                  const value = optGender || optGenderCode;
                  return !value || String(value) === code;
                }
                return true;
              })
            : item.options,
      }))
  );

  return [...text, ...image];
}

/** 문항 하나의 선택지를 화면에 그릴 순서로: 정규화 → 이미지 문항이면 성별로 거르기 → 점수순. */
export function surveyOptions(item: QuestionnaireItem, gender?: string | null): NormalizedOption[] {
  const code = genderCode(gender);
  const normalized = normalizeQuestionnaireOptions(item.options);
  const filtered =
    item.type === "image" && code
      ? normalized.filter((option) => !option.gender || option.gender === code)
      : normalized;
  return sortOptionsByScore(filtered, !!item.is_inverse);
}
