import {
    normalizeQuestionnaireOptions,
    sortOptionsByScore,
    type NormalizedOption,
} from "@/lib/stmx-core/questionnaire";
import {
    PROMO_KNOCKIT_QUESTION_SET,
    scoreKnockitAnswers,
    type KnockitAnswer,
    type KnockitItem,
    type PromoAxis,
} from "@/lib/stmx-core/promo-knockit";

export interface QuestionnaireItem {
    id: string;
    category?: string | null;
    options: any;
    type: string;
    [key: string]: any;
}

export interface UserAnswer {
    value: string;
    label?: string;
    Q?: string;
    category?: string
}

export interface StyleCalculationVersionConfig {
    version?: number | null;
    axisBounds?: Record<string, number>;
    scoreBands?: Record<string, [number, number, number][]>;
    codeThreshold?: number;
    /**
     * 문항 id → 축(category). 버전 스냅샷에서 뽑아 온다.
     *
     * 답안에 박혀 있는 category 보다 이쪽을 먼저 믿는다. 답안의 category 는
     * 응답 당시 클라이언트가 적어 넣은 값이라 빠지거나 'default' 로 굳어
     * 들어오는 경우가 있고, 그러면 그 답이 어느 축에도 더해지지 않는다.
     * 문항 묶음(questionnaires)이 그 버전의 정답지다.
     */
    categoryById?: Record<string, string>;
}

/** 축 점수가 이 값 이상이면 코드의 앞 글자(E/T/S/D)를 준다. */
export const DEFAULT_CODE_THRESHOLD = 6;

/** 버전이 붙기 전 답안에 쓰던 축 경계. */
export const LEGACY_AXIS_BOUNDS: Record<string, number> = {
    "E/I": 18,
    "C/T": 22,
    "S/R": 22,
    "D/M": 22,
};

/** [최소, 최대, 소비자 점수] 한 구간. 최소·최대 모두 포함이다. */
export type ScoreBand = [number, number, number];

/**
 * 선택지 하나가 축에 더할 수 있는 값.
 * 아래 합산 루프의 `Number(val) || 0` 과 같은 규칙이라, score 가 없는 선택지는 0 이다.
 */
function optionScore(option: unknown): number {
    const raw = (option as { score?: unknown } | null)?.score;
    return Number(raw) || 0;
}

/** 문항 하나가 축에 더할 수 있는 최대 절대값. 한 문항에 한 선택지만 고른다. */
function maxAbsScore(item: QuestionnaireItem): number {
    const options = Array.isArray(item?.options) ? item.options : [];
    return options.reduce((max: number, opt: unknown) => Math.max(max, Math.abs(optionScore(opt))), 0);
}

/*
 * 설문 선택지 정규화·정렬은 앱과 같은 순서를 쓰도록 @/lib/stmx-core/questionnaire 로 옮겼다.
 * 기존 import 경로(@/lib/util-functions)를 지키려고 여기서 다시 내보낸다.
 */
export { normalizeQuestionnaireOptions, sortOptionsByScore };
export type { NormalizedOption };

/** 하위 호환용 alias */
export const sortOptionsByValue = sortOptionsByScore;


/**
 * 축별 합계의 절대 경계 = 그 축 문항들이 낼 수 있는 최대 절대값의 합.
 * 현재 문항에서는 {E/I:18, C/T:22, S/R:22, D/M:22} 가 나온다.
 */
export function computeAxisBounds(items: QuestionnaireItem[]): Record<string, number> {
    const bounds: Record<string, number> = {};
    for (const item of items) {
        const category = item?.category;
        if (!category) continue; // 축이 없는 문항은 집계에서 빠진다
        bounds[category] = (bounds[category] ?? 0) + maxAbsScore(item);
    }
    return bounds;
}

/**
 * 경계값에서 구간표를 만든다.
 *
 * 양수 쪽을 세 칸으로 나눠 6·7·8 을, 음수 쪽을 거울처럼 나눠 4·3·2 를 주고 0 은 6 이다.
 * 칸 너비는 내림한 bound/3 이고 나머지는 바깥 칸이 먹는다.
 * bound 18 → [1,6][7,12][13,18], bound 22 → [1,7][8,14][15,22] 로 예전 하드코딩 표와 같다.
 */
export function computeScoreBands(bound: number): ScoreBand[] {
    if (bound <= 0) return [[0, 0, DEFAULT_CODE_THRESHOLD]];

    const width = Math.max(1, Math.floor(bound / 3));
    const bands: ScoreBand[] = [
        [-bound, -2 * width - 1, 2],
        [-2 * width, -width - 1, 3],
        [-width, -1, 4],
        [0, 0, 6],
        [1, width, 6],
        [width + 1, 2 * width, 7],
        [2 * width + 1, bound, 8],
    ];

    // 문항이 너무 적어 칸이 겹치거나 뒤집히면 그 칸은 버린다.
    return bands.filter(([min, max]) => min <= max);
}

/** 축별 구간표. computeAxisBounds 의 결과를 그대로 받는다. */
export function computeScoreBandsByAxis(
    bounds: Record<string, number>
): Record<string, ScoreBand[]> {
    const bands: Record<string, ScoreBand[]> = {};
    for (const [axis, bound] of Object.entries(bounds)) {
        bands[axis] = computeScoreBands(bound);
    }
    return bands;
}

/**
 * questionnaire_versions 한 행의 questionnaires(문항 묶음)에서 계산 설정을 유도한다.
 *
 * axis_bounds·score_bands 컬럼을 읽지 않고 문항에서 직접 뽑는 이유는, 그 버전이
 * 실제로 무슨 문항이었는지가 유일한 근거이기 때문이다. 컬럼은 저장할 때 계산해
 * 넣은 값이라 문항과 어긋날 여지가 있다.
 *
 * 문항 묶음이 비어 있으면 null 을 돌려준다. 그때는 호출부가 컬럼 값으로 돌아간다.
 */
export function buildVersionConfigFromSnapshot(
    version: number | null,
    questionnaires: unknown,
    codeThreshold?: number | null
): StyleCalculationVersionConfig | null {
    if (!Array.isArray(questionnaires) || questionnaires.length === 0) return null;

    const items = questionnaires as QuestionnaireItem[];
    const axisBounds = computeAxisBounds(items);

    const categoryById: Record<string, string> = {};
    for (const item of items) {
        if (item?.id === undefined || item?.id === null) continue;
        if (item.category) categoryById[String(item.id)] = String(item.category);
    }

    return {
        version,
        axisBounds,
        scoreBands: computeScoreBandsByAxis(axisBounds),
        codeThreshold: codeThreshold ?? DEFAULT_CODE_THRESHOLD,
        categoryById,
    };
}

export function calculateStyleCodes(
    answers: Record<string, UserAnswer | any>,
    versionConfig?: StyleCalculationVersionConfig | number | null
) {
    const sums = { "E/I": 0, "C/T": 0, "S/R": 0, "D/M": 0 };

    // Extract target version number if available
    const embeddedVersion = (answers as any)?.version ?? (answers as any)?._version ?? null;
    const targetVersion = typeof versionConfig === "number"
        ? versionConfig
        : (versionConfig?.version ?? (embeddedVersion !== null ? Number(embeddedVersion) : null));

    // Resolve axis bounds and score bands from config or defaults
    const threshold = (typeof versionConfig === "object" && versionConfig?.codeThreshold) || 6;
    const axisBounds: Record<string, number> = (typeof versionConfig === "object" && versionConfig?.axisBounds) || {
        "E/I": 18,
        "C/T": 22,
        "S/R": 22,
        "D/M": 22,
    };
    const customScoreBands: Record<string, [number, number, number][]> =
        (typeof versionConfig === "object" && versionConfig?.scoreBands) || {};
    const categoryById: Record<string, string> | null =
        (typeof versionConfig === "object" && versionConfig?.categoryById) || null;

    for (const [key, item] of Object.entries(answers)) {
        if (key === "version" || key === "_version" || !item || typeof item !== "object") continue;
        // 그 버전의 문항 묶음이 있으면 거기서 축을 찾고, 없을 때만 답안에 박힌 값을 쓴다.
        const cat = (categoryById && categoryById[key]) || item.category;
        const val = item.value ?? item.score;
        if (cat) {
            const sumKey = cat as keyof typeof sums;
            if (sums[sumKey] !== undefined) {
                sums[sumKey] += Number(val) || 0;
            }
        }
    }

    // Consumer score helper (2..8) evaluated against version's score_bands or bounds
    const getConsumerScore = (axis: "E/I" | "C/T" | "S/R" | "D/M", sum: number): number => {
        const bands = customScoreBands[axis];
        if (Array.isArray(bands) && bands.length > 0) {
            for (const [min, max, score] of bands) {
                if (sum >= min && sum <= max) {
                    return score;
                }
            }
            return sum < 0 ? 2 : 8;
        }

        const bound = axisBounds[axis] || (axis === "E/I" ? 18 : 22);
        const width = Math.max(1, Math.floor(bound / 3));

        if (axis === "E/I") {
            // E/I axis bounds standard
            if (sum <= -2 * width - 1) return 2;
            if (sum <= -width - 1) return 3;
            if (sum <= -1) return 4;
            if (sum === 0) return 6; // tie-break
            if (sum <= width) return 6;
            if (sum <= 2 * width) return 7;
            return 8;
        } else {
            // C/T, S/R, D/M bounds standard
            if (sum <= -2 * width - 1) return 2;
            if (sum <= -width - 1) return 3;
            if (sum <= -1) return 4;
            if (sum === 0) return 6; // tie-break
            if (sum <= width) return 6;
            if (sum <= 2 * width) return 7;
            return 8;
        }
    };

    // Calculate axis percentage (starting at 50% for sum=0, progressing to 100%)
    const calculatePercentage = (sum: number, maxBound: number): number => {
        if (sum === 0) return 50.0;
        const absSum = Math.abs(sum);
        const cappedSum = Math.min(absSum, maxBound);
        const pct = 50 + (cappedSum / maxBound) * 50;
        return Math.round(pct * 100) / 100;
    };

    const boundEI = axisBounds["E/I"] || 18;
    const boundCT = axisBounds["C/T"] || 22;
    const boundSR = axisBounds["S/R"] || 22;
    const boundDM = axisBounds["D/M"] || 22;

    const scoreEI = getConsumerScore("E/I", sums["E/I"]);
    const scoreCT = getConsumerScore("C/T", sums["C/T"]);
    const scoreSR = getConsumerScore("S/R", sums["S/R"]);
    const scoreDM = getConsumerScore("D/M", sums["D/M"]);

    const pctEI = calculatePercentage(sums["E/I"], boundEI);
    const pctCT = calculatePercentage(sums["C/T"], boundCT);
    const pctSR = calculatePercentage(sums["S/R"], boundSR);
    const pctDM = calculatePercentage(sums["D/M"], boundDM);

    // Build 4-letter style code
    const code1 = scoreEI >= threshold ? "E" : "I";
    const code2 = scoreCT >= threshold ? "T" : "C";
    const code3 = scoreSR >= threshold ? "S" : "R";
    const code4 = scoreDM >= threshold ? "D" : "M";
    const styleCode = `${code1}${code2}${code3}${code4}`;

    // Build 4-digit intensity string
    const styleIntensity = `${scoreEI}${scoreCT}${scoreSR}${scoreDM}`;

    return {
        styleCode,
        styleIntensity,
        sums,
        percentages: {
            ei: pctEI,
            ct: pctCT,
            sr: pctSR,
            dm: pctDM,
        },
        version: targetVersion,
    };
}

/**
 * 네이버 노크잇 프로모션용 계산. 1·2단계(텍스트 Y/N + 이미지 A/B) 답을 축별 문항 수 N 에 맞춰
 * 1~9점(5 없음)으로 환산한다. 3단계 답은 세지 않는다. 문항은 인자로 받는다(DB 의 site='knockit' 행).
 * 기존 calculateStyleCodes 와 달리 버전 설정·합산 경계를 쓰지 않는다.
 */
export function calculateStyleCodesV2(
    items: readonly KnockitItem[],
    answers: Record<string, KnockitAnswer>,
): {
    styleCode: string;
    styleIntensity: string;
    scores: Record<PromoAxis, number>;
    percentages: { ei: number; ct: number; sr: number; dm: number };
    version: typeof PROMO_KNOCKIT_QUESTION_SET;
} {
    const { styleCode, styleIntensity, scores, counts } = scoreKnockitAnswers(items, answers);

    // 퍼센트 = 50 + |k - N/2| / (N/2) * 50, 소수 둘째 자리.
    const pct = (axis: PromoAxis): number => {
        const { k, n } = counts[axis];
        const half = n / 2;
        return Math.round((50 + (Math.abs(k - half) / half) * 50) * 100) / 100;
    };

    return {
        styleCode,
        styleIntensity,
        scores,
        percentages: { ei: pct("E/I"), ct: pct("C/T"), sr: pct("S/R"), dm: pct("D/M") },
        version: PROMO_KNOCKIT_QUESTION_SET,
    };
}

export const ALL_16_STYLE_CODES = [
    "ETSD", "ETSM", "ETRD", "ETRM",
    "ECSD", "ECSM", "ECRD", "ECRM",
    "ITSD", "ITSM", "ITRD", "ITRM",
    "ICSD", "ICSM", "ICRD", "ICRM",
] as const;

export interface StyleIdCardPreset {
    id: string; // e.g. "25_below-female-ETSD"
    styleCode: string;
    ages: "25_below" | "30s";
    ageLabel: string; // "25세 미만" | "그 외"
    gender: "female" | "male";
    genderLabel: string; // "여성" | "남성"
    genderCode: "F" | "M";
    answers: Record<string, NormalizedOption>;
}

/**
 * 64개 Style ID Card (2개 연령대 * 2개 성별 * 16개 스타일 코드) 각각에 맞는 설문 답안지 목록을 생성한다.
 */
export function generate64StyleCardAnswers(
    items: QuestionnaireItem[],
    versionConfig?: StyleCalculationVersionConfig | number | null
): StyleIdCardPreset[] {
    if (!Array.isArray(items) || items.length === 0) return [];

    const ageGroups: { key: "25_below" | "30s"; label: string }[] = [
        { key: "25_below", label: "25세 미만" },
        { key: "30s", label: "그 외" },
    ];

    const genders: { key: "female" | "male"; label: string; code: "F" | "M" }[] = [
        { key: "female", label: "여성", code: "F" },
        { key: "male", label: "남성", code: "M" },
    ];

    const presets: StyleIdCardPreset[] = [];

    for (const age of ageGroups) {
        for (const gender of genders) {
            for (const styleCode of ALL_16_STYLE_CODES) {
                // target directions for 4 categories:
                // E/I: E(+1), I(-1)
                // C/T: T(+1), C(-1)
                // S/R: S(+1), R(-1)
                // D/M: D(+1), M(-1)
                const targetDirections: Record<string, number> = {
                    "E/I": styleCode[0] === "E" ? 1 : -1,
                    "C/T": styleCode[1] === "T" ? 1 : -1,
                    "S/R": styleCode[2] === "S" ? 1 : -1,
                    "D/M": styleCode[3] === "D" ? 1 : -1,
                };

                const answers: Record<string, NormalizedOption> = {};

                for (const item of items) {
                    const cat = item.category || "default";
                    const dir = targetDirections[cat] ?? 1;

                    const normalizedOpts = normalizeQuestionnaireOptions(item.options);

                    // For image questions, filter by target gender
                    let candidateOpts = normalizedOpts;
                    if (item.type === "image") {
                        candidateOpts = normalizedOpts.filter(
                            (opt) => !opt.gender || opt.gender === gender.code
                        );
                        if (candidateOpts.length === 0) {
                            candidateOpts = normalizedOpts;
                        }
                    }

                    if (candidateOpts.length === 0) continue;

                    // Pick option:
                    // If dir === 1 (positive/front letter: E, T, S, D), choose option with highest score
                    // If dir === -1 (negative/back letter: I, C, R, M), choose option with lowest score
                    let bestOpt = candidateOpts[0];
                    for (const opt of candidateOpts) {
                        const scoreVal = opt.score !== undefined ? opt.score : Number(opt.value) || 0;
                        const bestScore = bestOpt.score !== undefined ? bestOpt.score : Number(bestOpt.value) || 0;
                        if (dir === 1) {
                            if (scoreVal > bestScore) {
                                bestOpt = opt;
                            }
                        } else {
                            if (scoreVal < bestScore) {
                                bestOpt = opt;
                            }
                        }
                    }

                    answers[item.id] = {
                        ...bestOpt,
                        Q: item.title,
                        category: item.category || "default",
                    };
                }

                presets.push({
                    id: `${age.key}-${gender.key}-${styleCode}`,
                    styleCode,
                    ages: age.key,
                    ageLabel: age.label,
                    gender: gender.key,
                    genderLabel: gender.label,
                    genderCode: gender.code,
                    answers,
                });
            }
        }
    }

    return presets;
}


