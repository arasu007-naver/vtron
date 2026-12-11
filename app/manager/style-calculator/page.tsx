"use client";

import React, { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import NavBar from "@/components/manager/ManagerNav";
import ImgClickCountModal from "@/components/manager/ImgClickCountModal";
import {
  getActiveQuestionnaireData,
  getQuestionnaireVersionItems,
  QuestionnaireItem,
} from "@/lib/manager/questionnaires-api";
import { supabase } from "@/lib/manager/browser-supabase";
import { calculateStyleCodes, generate64StyleCardAnswers, StyleIdCardPreset } from "@/lib/manager/util-functions";
import { resolveStyleCardImageUrls } from "@/lib/manager/style-api";

const MARKER_SIZE = 34;
const GAP_WIDTH = 1.5;

function axisPercent(axis: { percent?: number; value: number }): number {
  if (axis.value === 5) {
    return 50;
  }
  if (axis.value > 5) {
    if (typeof axis.percent === "number" && Number.isFinite(axis.percent)) {
      return Math.min(100, Math.max(50, axis.percent));
    }
    return ((Math.min(9, Math.max(1, axis.value)) - 1) / 8) * 100;
  } else {
    if (typeof axis.percent === "number" && Number.isFinite(axis.percent)) {
      return Math.min(50, Math.max(0, 100 - axis.percent));
    }
    return ((Math.min(9, Math.max(1, axis.value)) - 1) / 8) * 100;
  }
}

function markerPercent(pct: number): number {
  return Math.round(Math.max(pct, 100 - pct));
}

function PoleLabel({ text }: { text: string }) {
  return (
    <p className="whitespace-nowrap text-[16px] leading-[17px] tracking-[-0.08px] text-zinc-300">
      <span className="font-medium">{text.charAt(0)}</span>
      <span className="font-light">{text.slice(1)}</span>
    </p>
  );
}

function MarkerLabel({ targetPct, isAnimating }: { targetPct: number; isAnimating: boolean }) {
  const [displayPct, setDisplayPct] = React.useState(50);

  React.useEffect(() => {
    if (isAnimating) {
      setDisplayPct(50);
      return;
    }

    const start = Date.now();
    const duration = 1000;
    const startPct = 50;
    const endPct = targetPct;

    let animeFrameId: number;

    const update = () => {
      const elapsed = Date.now() - start;
      const progress = Math.min(1, elapsed / duration);
      const ease = 1 - Math.pow(1 - progress, 3);
      const current = startPct + (endPct - startPct) * ease;
      setDisplayPct(Math.round(current));

      if (progress < 1) {
        animeFrameId = requestAnimationFrame(update);
      }
    };

    update();
    return () => cancelAnimationFrame(animeFrameId);
  }, [targetPct, isAnimating]);

  return <>{markerPercent(displayPct)}%</>;
}

function BadgeContent({ axis, index, isAnimating }: { axis: any; index: number; isAnimating: boolean }) {
  const letters = [
    ["I", "E"],
    ["C", "T"],
    ["R", "S"],
    ["M", "D"],
  ][index] || [axis.code.charAt(0)];

  const [currentDigit, setCurrentDigit] = React.useState(1);

  React.useEffect(() => {
    if (!isAnimating) return;
    const interval = setInterval(() => {
      setCurrentDigit(Math.floor(Math.random() * 9) + 1);
    }, 60);
    return () => clearInterval(interval);
  }, [isAnimating]);

  if (!isAnimating) {
    return <span>{axis.code}</span>;
  }

  return (
    <span className="inline-flex items-center">
      <span
        className="inline-block"
        style={{
          animation: "rotateFlip 0.4s infinite linear",
          transformStyle: "preserve-3d",
          backfaceVisibility: "visible",
        }}
      >
        {letters[currentDigit % letters.length]}
      </span>
      <span
        className="inline-block"
        style={{
          animation: "rotateFlip 0.4s infinite linear",
          transformStyle: "preserve-3d",
          backfaceVisibility: "visible",
        }}
      >
        {currentDigit}
      </span>
    </span>
  );
}

function AxisSlider({ axis, index, isAnimating }: { axis: any; index: number; isAnimating: boolean }) {
  const pct = axisPercent(axis);
  const currentPct = isAnimating ? 50 : pct;

  return (
    <div className="rounded-2xl bg-zinc-900 border border-zinc-850 px-4 pt-4 pb-5 shadow-sm">
      <div className="px-1">
        <div className="relative flex items-center justify-between gap-2 h-8">
          <PoleLabel text={axis.left} />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex justify-center">
            <span className="shrink-0 rounded-full bg-zinc-950 px-4 py-1.5 text-[13px] font-bold leading-[17px] tracking-[-0.325px] text-[#FAEA4C] min-w-[56px] text-center border border-zinc-850 block">
              <BadgeContent axis={axis} index={index} isAnimating={isAnimating} />
            </span>
          </div>
          <PoleLabel text={axis.right} />
        </div>

        <div className="relative mt-4 h-6">
          <div className="absolute inset-x-0 top-1/2 flex h-[18px] -translate-y-1/2 items-center">
            <div
              className="h-[18px] shrink-0 rounded-l-full animate-fade-in"
              style={{
                width: `calc(50% - ${GAP_WIDTH / 2}px)`,
                backgroundImage: "linear-gradient(90deg, #3A5F38 0%, #A2CDA0 100%)",
              }}
            />
            <div
              className="h-6 shrink-0 rounded-full bg-zinc-950"
              style={{ width: `${GAP_WIDTH}px` }}
            />
            <div
              className="h-[18px] shrink-0 rounded-r-full animate-fade-in"
              style={{
                width: `calc(50% - ${GAP_WIDTH / 2}px)`,
                backgroundImage: "linear-gradient(90deg, #4A568C 0%, #99A9EC 100%)",
              }}
            />
          </div>

          <div
            className="absolute top-1/2 -translate-y-1/2"
            style={{
              left: `calc(${currentPct / 100} * (100% - ${MARKER_SIZE}px))`,
              transition: isAnimating ? "none" : "left 1.0s cubic-bezier(0.25, 0.8, 0.25, 1)",
            }}
          >
            <span className="flex size-[34px] items-center justify-center rounded-full bg-[#FAEA4C] text-[10px] font-extrabold leading-[17px] tracking-[-0.05px] text-zinc-950 ring-2 ring-[#FAEA4C]/20 shadow-md">
              <MarkerLabel targetPct={pct} isAnimating={isAnimating} />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

interface NormalizedOption {
  value: string;
  label: string;
  text?: string;
  imageUrl?: string;
  gender?: string;
  Q?: string;
  category?: string;
  score?: number;
}

function normalizeOptions(raw: any[] | null | undefined): NormalizedOption[] {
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
      const score = typeof rawScore === "number" ? rawScore : !Number.isNaN(Number(rawScore)) ? Number(rawScore) : undefined;
      return { value: String(value), label: String(label), text: String(text), imageUrl, gender: gender ? String(gender) : undefined, score };
    }
    return { value: String(index), label: String(opt), text: String(opt) };
  });
}

/**
 * 선택지 하나를 가리키는 키.
 *
 * 점수(value)만으로는 이미지 문항에서 겹친다. 한 문항에 여성 +2/−2, 남성 +2/−2
 * 네 개가 있어 성별 필터가 걸리지 않으면(프로필에 성별이 없을 때) 같은 값이 두 번
 * 나오기 때문이다. 성별을 섞고, 그래도 겹칠 경우를 대비해 순번까지 붙인다.
 */
function optionKey(option: NormalizedOption, index: number): string {
  return `${option.gender ?? ""}|${option.value}|${index}`;
}

/** 저장된 답이 이 선택지인가. 같은 이유로 점수만 비교하면 안 된다. */
function isSameOption(answer: NormalizedOption | undefined, option: NormalizedOption): boolean {
  if (!answer) return false;
  return answer.value === option.value && (answer.gender ?? "") === (option.gender ?? "");
}

interface CalculatedResult {
  styleCode: string;
  styleIntensity: string;
  stylePhotoUrl: string;
  sums: {
    ei: number;
    ct: number;
    sr: number;
    dm: number;
  };
  percentages: {
    ei: number;
    ct: number;
    sr: number;
    dm: number;
  };
  metadata?: {
    name: string;
    subTitle: string;
    definition: string;
    description: string;
    analysis: string[];
  };
}

export default function StyleCalculatorPage() {
  const router = useRouter();

  const [items, setItems] = useState<QuestionnaireItem[]>([]);
  const [activeVersionConfig, setActiveVersionConfig] = useState<{
    version: number | null;
    axisBounds?: Record<string, number>;
    scoreBands?: Record<string, any>;
    codeThreshold?: number;
  } | null>(null);
  const [loadingItems, setLoadingItems] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [answers, setAnswers] = useState<Record<string, NormalizedOption>>({});
  const [userGender, setUserGender] = useState<string | null>(null);
  const [selectedAge, setSelectedAge] = useState<string>("30s");

  // 64 Style Card Preset states
  const [cardPresets, setCardPresets] = useState<StyleIdCardPreset[]>([]);
  const [activeCardPresetId, setActiveCardPresetId] = useState<string | null>(null);
  const [cardFilterAge, setCardFilterAge] = useState<string>("all");
  const [cardFilterGender, setCardFilterGender] = useState<string>("all");

  // Calculation Results
  const [calculating, setCalculating] = useState(false);
  const [result, setResult] = useState<CalculatedResult | null>(null);
  const [calcError, setCalcError] = useState<string | null>(null);
  const [rawJson, setRawJson] = useState<string | null>(null);

  // Questionnaire logs reloader states
  const [logs, setLogs] = useState<any[]>([]);
  const [logPage, setLogPage] = useState(1);
  const [logTotalPages, setLogTotalPages] = useState(1);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const [imgCountVisible, setImgCountVisible] = useState(false);

  const loadRecentLogs = async (pageNumber: number) => {
    setLoadingLogs(true);
    try {
      const limit = 12;
      const offset = (pageNumber - 1) * limit;

      const { data: logsData, error: logsErr } = await supabase.rpc("get_recent_logs", {
        limit_val: limit,
        offset_val: offset
      });
      if (logsErr) throw logsErr;

      const { data: countData, error: countErr } = await supabase.rpc("get_recent_logs_count");
      if (countErr) throw countErr;

      const totalCount = Number(countData) || 0;
      setLogs(logsData || []);
      setLogTotalPages(Math.ceil(totalCount / limit) || 1);
    } catch (err) {
      console.error("Failed to load recent questionnaire logs:", err);
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    loadRecentLogs(logPage);
  }, [logPage]);

  const handleLoadLogAnswers = async (logAnswers: any, logVersion?: number) => {
    if (!logAnswers || typeof logAnswers !== "object") return;

    setLoadingItems(true);
    try {
      const fAnswers: Record<string, NormalizedOption> = {};

      const versionForLookup =
        logVersion ?? logAnswers.version ?? logAnswers._version ?? activeVersionConfig?.version ?? null;

      const itemDictionary = new Map<string, { title: string; category: string | null }>();
      if (versionForLookup !== null && versionForLookup !== undefined) {
        try {
          const versionItems = await getQuestionnaireVersionItems(Number(versionForLookup));
          versionItems.forEach((it) =>
            itemDictionary.set(String(it.id), {
              title: it.title,
              category: it.category ?? null,
            })
          );
        } catch (err) {
          console.warn("Failed to load version snapshot for log answers:", err);
        }
      }

      for (const itemId of Object.keys(logAnswers)) {
        if (itemId === "version" || itemId === "_version") continue;
        const rawAns = logAnswers[itemId];
        if (!rawAns) continue;

        let val = rawAns.value;
        let lbl = rawAns.label || rawAns.text || val;
        let imgUrl = rawAns.imageUrl || rawAns.image_url || rawAns.url;
        let gdr = rawAns.gender;
        let qText = rawAns.Q;
        let cat = rawAns.category;

        if (!cat || !qText) {
          const known = itemDictionary.get(String(itemId));
          if (known) {
            qText = qText || known.title;
            cat = cat || known.category || "default";
          } else {
            const { data: itemData } = await supabase
              .from("questionnaire_items")
              .select("title, category")
              .eq("site", "stmx")
              .eq("id", itemId)
              .maybeSingle();

            if (itemData) {
              qText = qText || itemData.title;
              cat = cat || itemData.category || "default";
            }
          }
        }

        fAnswers[itemId] = {
          value: String(val),
          label: String(lbl),
          text: String(rawAns.text || lbl),
          imageUrl: imgUrl,
          gender: gdr,
          Q: qText || "",
          category: cat || "default"
        };
      }

      const versionToSet = logVersion ?? logAnswers.version ?? logAnswers._version ?? activeVersionConfig?.version;
      if (versionToSet !== undefined && versionToSet !== null) {
        (fAnswers as any).version = versionToSet;
      }

      setAnswers(fAnswers);
      setActiveCardPresetId(null);
      setResult(null);
      setRawJson(null);
      setCalcError(null);
    } catch (err) {
      console.error("Failed to process loaded log answers:", err);
      alert("로그 답안을 불러오는 도중 오류가 발생했습니다.");
    } finally {
      setLoadingItems(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        // Fetch user profile gender first
        const { data: userData } = await supabase.auth.getUser();
        if (userData?.user) {
          const { data: profile } = await supabase
            .from("profiles")
            .select("gender, ages")
            .eq("id", userData.user.id)
            .maybeSingle();
          if (profile?.gender && isMounted) {
            setUserGender(profile.gender);
          }
          if (profile?.ages && isMounted) {
            setSelectedAge(profile.ages === "25_below" || profile.ages === "10s" ? "25_below" : "30s");
          }
        }

        const activeData = await getActiveQuestionnaireData();
        if (isMounted) {
          setActiveVersionConfig({
            version: activeData.version,
            axisBounds: activeData.axisBounds,
            scoreBands: activeData.scoreBands,
            codeThreshold: activeData.codeThreshold,
          });
        }
        const data = activeData.items;

        // 1. type='text'와 type='image'로 분리
        const textQuestions = data.filter((q) => q.type === "text");
        const imageQuestions = data.filter((q) => q.type === "image");

        // 2. type='text'를 category별로 그룹화
        const categoryMap: Record<string, QuestionnaireItem[]> = {};
        textQuestions.forEach((q) => {
          const cat = q.category || "default";
          if (!categoryMap[cat]) {
            categoryMap[cat] = [];
          }
          categoryMap[cat].push(q);
        });

        // 3. 각 카테고리 그룹 내부를 question_number 오름차순 정렬
        Object.keys(categoryMap).forEach((cat) => {
          categoryMap[cat].sort((a, b) => a.question_number - b.question_number);
        });

        // 4. 카테고리별로 하나씩 번갈아 가며(Round Robin) 추출
        const sortedTextQuestions: QuestionnaireItem[] = [];
        const categories = Object.keys(categoryMap).sort();
        let hasMore = true;
        let idx = 0;
        while (hasMore) {
          hasMore = false;
          for (const cat of categories) {
            const list = categoryMap[cat];
            if (idx < list.length) {
              sortedTextQuestions.push(list[idx]);
              hasMore = true;
            }
          }
          idx++;
        }

        // 5. 정렬된 text questions 뒤에 image questions (question_number 순)를 결합
        imageQuestions.sort((a, b) => a.question_number - b.question_number);
        const sorted = [...sortedTextQuestions, ...imageQuestions];
        if (isMounted) {
          setItems(sorted);
        }
      } catch (err: any) {
        if (isMounted) {
          setLoadError(err?.message || "설문 문항을 불러오지 못했습니다.");
        }
      } finally {
        if (isMounted) setLoadingItems(false);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleSelectOption = (item: QuestionnaireItem, option: NormalizedOption) => {
    setActiveCardPresetId(null);
    setAnswers((prev) => ({
      ...prev,
      [item.id]: {
        ...option,
        Q: item.title,
        category: item.category || "default",
      },
    }));
  };

  const handleClearAll = () => {
    setAnswers({});
    setActiveCardPresetId(null);
    setResult(null);
    setCalcError(null);
    setRawJson(null);
  };

  const handleAutoFill = () => {
    setActiveCardPresetId(null);
    const newAnswers: Record<string, NormalizedOption> = {};
    items.forEach((item) => {
      const userGenderCode = userGender === "male" ? "M" : userGender === "female" ? "F" : null;
      const rawOptions = normalizeOptions(item.options);
      const options = item.type === "image" && userGenderCode
        ? rawOptions.filter((opt) => !opt.gender || opt.gender === userGenderCode)
        : rawOptions;

      if (options.length > 0) {
        const randomOpt = options[Math.floor(Math.random() * options.length)];
        newAnswers[item.id] = {
          ...randomOpt,
          Q: item.title,
          category: item.category || "default",
        };
      }
    });
    setAnswers(newAnswers);
  };

  // 64 Style Card Preset generation handler
  const handleGenerateCardAnswers = () => {
    if (items.length === 0) {
      alert("설문 문항이 로드되지 않았습니다.");
      return;
    }
    const presets = generate64StyleCardAnswers(items, activeVersionConfig);
    setCardPresets(presets);
    if (presets.length > 0) {
      handleSelectCardPreset(presets[0]);
    }
  };

  const handleSelectCardPreset = (preset: StyleIdCardPreset) => {
    setActiveCardPresetId(preset.id);
    setSelectedAge(preset.ages);
    setUserGender(preset.gender);
    setAnswers(preset.answers);
    handleCalculateStyle(preset.answers, preset.ages, preset.gender);
  };

  const filteredPresets = useMemo(() => {
    return cardPresets.filter((preset) => {
      if (cardFilterAge !== "all" && preset.ages !== cardFilterAge) {
        return false;
      }
      if (cardFilterGender !== "all" && preset.gender !== cardFilterGender) {
        return false;
      }
      return true;
    });
  }, [cardPresets, cardFilterAge, cardFilterGender]);

  const handleCalculateStyle = async (
    overrideAnswers?: Record<string, NormalizedOption>,
    overrideAge?: string,
    overrideGender?: string
  ) => {
    const targetAnswers = overrideAnswers || answers;
    const targetAge = overrideAge || selectedAge;
    const targetGender = overrideGender || userGender || "female";

    if (Object.keys(targetAnswers).length < items.length) {
      alert("모든 질문에 답을 작성해야 스타일 계산이 가능합니다.");
      return;
    }

    setCalculating(true);
    setCalcError(null);
    setResult(null);
    setRawJson(null);

    try {
      // Calculate locally using calculateStyleCodes with version config
      let versionParam: any = activeVersionConfig;
      const explicitVersion = (targetAnswers as any).version;
      if (explicitVersion !== undefined && explicitVersion !== null && explicitVersion !== activeVersionConfig?.version) {
        // Query that version config from Supabase if different
        const { data: vRow } = await supabase
          .from("questionnaire_versions")
          .select("version, axis_bounds, score_bands, code_threshold")
          .eq("version", explicitVersion)
          .maybeSingle();
        if (vRow) {
          versionParam = {
            version: vRow.version,
            axisBounds: vRow.axis_bounds,
            scoreBands: vRow.score_bands,
            codeThreshold: vRow.code_threshold,
          };
        } else {
          versionParam = explicitVersion;
        }
      }

      const calcRes = calculateStyleCodes(targetAnswers, versionParam);

      // Fetch matching Style Code metadata
      const { data: styleMaster, error: masterError } = await supabase
        .from("style_codes")
        .select("*")
        .eq("style_code", calcRes.styleCode.toUpperCase())
        .maybeSingle();

      if (masterError) throw masterError;

      const traits = styleMaster?.description
        ? styleMaster.description.split("\n").map((t: string) => t.trim()).filter((t: string) => t.length > 0)
        : [];

      // Query template image URL with age and gender matching
      let templatePhotoUrl = "";
      const searchGender = targetGender === "male" ? "male" : "female";
      try {
        const candidateUrls = await resolveStyleCardImageUrls(
          calcRes.styleCode,
          targetAge,
          searchGender
        );
        if (candidateUrls.length > 0) {
          templatePhotoUrl = candidateUrls[0];
        }
      } catch (imgErr) {
        console.warn("Failed to resolve style card image:", imgErr);
      }

      setResult({
        styleCode: calcRes.styleCode,
        styleIntensity: calcRes.styleIntensity,
        stylePhotoUrl: templatePhotoUrl,
        sums: {
          ei: calcRes.sums["E/I"],
          ct: calcRes.sums["C/T"],
          sr: calcRes.sums["S/R"],
          dm: calcRes.sums["D/M"],
        },
        percentages: calcRes.percentages,
        metadata: styleMaster
          ? {
            name: styleMaster.name || styleMaster.style_code,
            subTitle: styleMaster.sub_title || "",
            definition: styleMaster.definition || "",
            description: styleMaster.description || "",
            analysis: traits,
          }
          : undefined,
      });

      // Construct simulator JSON response including raw sums and percentages
      const responsePayload = {
        success: true,
        styleCode: calcRes.styleCode,
        styleIntensity: calcRes.styleIntensity,
        stylePhotoUrl: templatePhotoUrl,
        age: targetAge,
        gender: searchGender,
        sums: calcRes.sums,
        percentages: calcRes.percentages,
      };
      setRawJson(JSON.stringify(responsePayload, null, 2));
    } catch (err: any) {
      console.error("Style calculation failed:", err);
      setCalcError(err.message || "스타일 계산 처리 중 오류가 발생했습니다.");
    } finally {
      setCalculating(false);
    }
  };

  return (
    /*
     * lg 아래에서는 화면 높이에 가두지 않는다. 좁은 화면에서 좌우 분할을 위아래로
     * 쌓으면 두 칸의 높이를 더한 만큼이 필요한데, h-screen + overflow-hidden 으로
     * 묶여 있으면 아래 칸(계산 결과)이 잘려 보이지도, 스크롤되지도 않는다.
     */
    <div className="flex min-h-screen w-full flex-col bg-zinc-950 font-sans text-white lg:h-screen lg:overflow-hidden">
      <NavBar />

      {/* 2:1 Split Body — 좁은 화면에서는 위아래로 쌓인다. */}
      <div className="flex w-full flex-1 flex-col lg:flex-row lg:overflow-hidden">

        {/* Left area (2/3 width) */}
        <div className="flex flex-col border-b border-zinc-800/80 bg-zinc-900/10 lg:h-full lg:flex-[2] lg:overflow-hidden lg:border-r lg:border-b-0">

          {/* Recent Logs Section (Two rows) */}
          <div className="flex flex-col shrink-0 border-b border-zinc-800 bg-zinc-950 p-4 gap-3">
            {/* Row 1: Pagination group buttons */}
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider">최근 계산 로그</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setImgCountVisible(true)}
                  className="h-7 rounded border border-zinc-800 bg-zinc-900 px-2.5 text-[10px] font-bold text-zinc-300 transition-all hover:bg-zinc-800 hover:text-white cursor-pointer flex items-center justify-center"
                >
                  이미지 선택 회수
                </button>
                <span className="mx-0.5 h-4 w-px bg-zinc-800" />
                <button
                  type="button"
                  disabled={logPage === 1 || loadingLogs}
                  onClick={() => setLogPage((p) => Math.max(1, p - 1))}
                  className="w-7 h-7 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-bold hover:bg-zinc-850 hover:text-white text-zinc-300 disabled:opacity-30 cursor-pointer flex items-center justify-center transition-all"
                >
                  &lt;
                </button>
                <span className="text-[10px] font-semibold text-zinc-400 px-1">
                  {logPage} / {logTotalPages}
                </span>
                <button
                  type="button"
                  disabled={logPage === logTotalPages || loadingLogs}
                  onClick={() => setLogPage((p) => Math.min(logTotalPages, p + 1))}
                  className="w-7 h-7 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-bold hover:bg-zinc-850 hover:text-white text-zinc-300 disabled:opacity-30 cursor-pointer flex items-center justify-center transition-all"
                >
                  &gt;
                </button>
              </div>
            </div>

            {/* Row 2: Selected list of logs rendered as buttons */}
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
              {loadingLogs ? (
                <span className="text-[10px] text-zinc-500">로그 불러오는 중...</span>
              ) : logs.length === 0 ? (
                <span className="text-[10px] text-zinc-500">제출된 로그가 없습니다.</span>
              ) : (
                logs.map((log) => (
                  <button
                    key={log.id}
                    type="button"
                    onClick={() => handleLoadLogAnswers(log.answers, log.version)}
                    className="px-2.5 py-1.5 rounded-md border border-zinc-800 bg-zinc-900/60 hover:bg-zinc-800 hover:border-zinc-700 text-[10px] font-medium tracking-tight text-zinc-300 transition-all cursor-pointer active:scale-95 whitespace-nowrap"
                  >
                    {log.auth_provider || "email"}/{log.email}
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Top Button Group Bar */}
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-zinc-800 bg-zinc-950 px-6">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider">설문 시뮬레이터</span>
              {cardPresets.length > 0 && (
                <span className="text-[10px] font-semibold text-[#FAEA4C] bg-[#FAEA4C]/10 px-2.5 py-0.5 rounded-full border border-[#FAEA4C]/20">
                  총 {cardPresets.length}개 카드 답지 생성됨
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleGenerateCardAnswers}
                disabled={loadingItems || items.length === 0}
                className="px-4 h-10 rounded-lg border border-[#FAEA4C]/50 bg-[#FAEA4C]/10 hover:bg-[#FAEA4C]/20 text-[#FAEA4C] text-xs font-bold tracking-tight cursor-pointer active:scale-95 transition-all flex items-center gap-1.5 shadow-xs"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                  <line x1="3" y1="9" x2="21" y2="9" />
                  <line x1="9" y1="21" x2="9" y2="9" />
                </svg>
                카드별 답지 생성
              </button>
              <button
                type="button"
                onClick={handleAutoFill}
                disabled={loadingItems}
                className="px-4 h-10 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-850 hover:text-white text-zinc-300 text-xs font-semibold tracking-tight cursor-pointer active:scale-95 transition-all"
              >
                임의 선택
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                className="px-4 h-10 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-850 hover:text-white text-zinc-300 text-xs font-semibold tracking-tight cursor-pointer active:scale-95 transition-all"
              >
                초기화
              </button>
            </div>
          </div>

          {/* 카드별 예제 답지 영역 (64개 카드 버튼 목록) */}
          {cardPresets.length > 0 && (
            <div className="shrink-0 border-b border-zinc-800 bg-zinc-950 p-4 flex flex-col gap-2.5 animate-fadeIn">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#FAEA4C] uppercase tracking-wider flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-[#FAEA4C] animate-pulse" />
                    카드별 예제 답지
                  </span>
                  <span className="text-[10px] text-zinc-400">
                    ({filteredPresets.length} / {cardPresets.length}개)
                  </span>
                </div>

                {/* Filter controls */}
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Age filter */}
                  <div className="flex items-center bg-zinc-900 rounded-lg p-0.5 border border-zinc-800 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setCardFilterAge("all")}
                      className={`px-2 py-1 rounded cursor-pointer font-medium transition-all ${cardFilterAge === "all" ? "bg-zinc-800 text-white font-bold" : "text-zinc-400 hover:text-zinc-200"}`}
                    >
                      연령 전체
                    </button>
                    <button
                      type="button"
                      onClick={() => setCardFilterAge("25_below")}
                      className={`px-2 py-1 rounded cursor-pointer font-medium transition-all ${cardFilterAge === "25_below" ? "bg-zinc-800 text-white font-bold" : "text-zinc-400 hover:text-zinc-200"}`}
                    >
                      25세 미만
                    </button>
                    <button
                      type="button"
                      onClick={() => setCardFilterAge("30s")}
                      className={`px-2 py-1 rounded cursor-pointer font-medium transition-all ${cardFilterAge === "30s" ? "bg-zinc-800 text-white font-bold" : "text-zinc-400 hover:text-zinc-200"}`}
                    >
                      그 외
                    </button>
                  </div>

                  {/* Gender filter */}
                  <div className="flex items-center bg-zinc-900 rounded-lg p-0.5 border border-zinc-800 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setCardFilterGender("all")}
                      className={`px-2 py-1 rounded cursor-pointer font-medium transition-all ${cardFilterGender === "all" ? "bg-zinc-800 text-white font-bold" : "text-zinc-400 hover:text-zinc-200"}`}
                    >
                      성별 전체
                    </button>
                    <button
                      type="button"
                      onClick={() => setCardFilterGender("female")}
                      className={`px-2 py-1 rounded cursor-pointer font-medium transition-all ${cardFilterGender === "female" ? "bg-zinc-800 text-white font-bold" : "text-zinc-400 hover:text-zinc-200"}`}
                    >
                      여성 (F)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCardFilterGender("male")}
                      className={`px-2 py-1 rounded cursor-pointer font-medium transition-all ${cardFilterGender === "male" ? "bg-zinc-800 text-white font-bold" : "text-zinc-400 hover:text-zinc-200"}`}
                    >
                      남성 (M)
                    </button>
                  </div>
                </div>
              </div>

              {/* 64 Card buttons */}
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                {filteredPresets.map((preset) => {
                  const isActive = activeCardPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectCardPreset(preset)}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold tracking-tight transition-all cursor-pointer active:scale-95 flex items-center gap-1.5 shadow-xs ${
                        isActive
                          ? "bg-[#FAEA4C] border-[#FAEA4C] text-zinc-950 font-black shadow-md shadow-[#FAEA4C]/20"
                          : "bg-zinc-900/80 border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-850 hover:text-white"
                      }`}
                    >
                      <span>{preset.styleCode}</span>
                      <span className={`text-[9px] px-1.5 py-0.2 rounded font-normal ${isActive ? "bg-zinc-950/20 text-zinc-950" : "bg-zinc-800 text-zinc-400"}`}>
                        {preset.ageLabel}·{preset.genderLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}


          {/* Scrollable Question Cards */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-zinc-950">
            {loadingItems ? (
              <div className="flex h-full w-full items-center justify-center text-zinc-400 font-medium text-xs">
                설문 문항 로딩 중...
              </div>
            ) : loadError ? (
              <div className="flex h-full w-full items-center justify-center text-red-400 font-semibold text-xs">
                {loadError}
              </div>
            ) : (
              items.map((item, index) => {
                const userGenderCode = userGender === "male" ? "M" : userGender === "female" ? "F" : null;
                const rawOptions = normalizeOptions(item.options);
                const options = item.type === "image" && userGenderCode
                  ? rawOptions.filter((opt) => !opt.gender || opt.gender === userGenderCode)
                  : rawOptions;

                const answer = answers[item.id];

                return (
                  <div key={item.id} className="p-5 rounded-xl border border-zinc-800/60 bg-zinc-900 shadow-sm flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-zinc-500 uppercase tracking-wider">
                          Q{String(index + 1).padStart(2, "0")}
                        </span>
                        {item.category && (
                          <span className="px-2 py-0.5 rounded bg-zinc-850 text-[10px] font-semibold text-zinc-400 uppercase tracking-wide">
                            {item.category}
                          </span>
                        )}
                      </div>
                      {answer && (
                        <span className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
                            <path d="M20 6L9 17L4 12" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                          선택됨
                        </span>
                      )}
                    </div>

                    <h3 className="text-[15px] font-semibold text-zinc-200 leading-snug">
                      {item.title}
                    </h3>

                    {/* Options listing — horizontal flex wrapped */}
                    {item.type === "image" ? (
                      <div className="flex flex-row flex-wrap gap-3 mt-1.5">
                        {options.map((option, optionIndex) => {
                          const selected = isSameOption(answer, option);
                          return (
                            <button
                              key={optionKey(option, optionIndex)}
                              type="button"
                              onClick={() => handleSelectOption(item, option)}
                              className={`relative rounded-lg overflow-hidden border-2 transition-all w-24 h-24 shrink-0 cursor-pointer ${selected ? "border-[#FAEA4C] shadow-md shadow-[#FAEA4C]/10" : "border-zinc-800 hover:border-zinc-700"
                                }`}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={option.imageUrl} alt={option.label} className="w-full h-full object-cover" />
                              {selected && (
                                <div className="absolute top-1.5 right-1.5 bg-[#FAEA4C] text-zinc-950 rounded-full p-0.5 shadow-sm">
                                  <svg width="10" height="10" viewBox="0 0 12 9" fill="none" stroke="currentColor" strokeWidth={3}>
                                    <path d="M1 4.5L4.2 7.5L11 1" strokeLinecap="round" strokeLinejoin="round" />
                                  </svg>
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="flex flex-row flex-wrap gap-2 mt-1">
                        {options.map((option, optionIndex) => {
                          const selected = isSameOption(answer, option);
                          return (
                            <button
                              key={optionKey(option, optionIndex)}
                              type="button"
                              onClick={() => handleSelectOption(item, option)}
                              className={`px-4 py-2 rounded-full border text-xs font-semibold tracking-tight transition-all cursor-pointer active:scale-95 ${selected
                                ? "bg-[#FAEA4C] border-[#FAEA4C] text-zinc-950 shadow-sm"
                                : "bg-zinc-800 border-zinc-700/60 text-zinc-300 hover:bg-zinc-700 hover:text-white"
                                }`}
                            >
                              {option.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right area (1/3 width) */}
        <div className="flex flex-col bg-zinc-950 lg:h-full lg:flex-[1] lg:overflow-hidden">
          <div className="h-16 shrink-0 border-b border-zinc-850 flex items-center justify-between px-6 bg-zinc-950">
            <h2 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Calculation Result</h2>
            <div className="flex items-center gap-2">
              {calculating && <span className="text-xs text-zinc-400 font-medium animate-pulse mr-2">계산 중...</span>}
              <button
                onClick={() => handleCalculateStyle()}
                disabled={calculating || loadingItems || Object.keys(answers).length === 0}
                className="px-4 h-10 rounded-lg bg-[#FAEA4C] hover:bg-[#FAEA4C]/90 text-zinc-950 text-xs font-bold tracking-tight cursor-pointer disabled:opacity-50 active:scale-95 transition-all flex items-center gap-1.5"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                  <path d="M9 22H15C20 22 22 20 22 15V9C22 4 20 2 15 2H9C4 2 2 4 2 9V15C2 20 4 22 9 22Z" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M12 18V6M6 12H18" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                스타일 계산
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            {calcError && (
              <div className="p-4 rounded-lg bg-red-950/60 border border-red-900/50 text-red-400 text-xs font-medium">
                {calcError}
              </div>
            )}

            {items.length > 0 && Object.keys(answers).length === items.length && (
              <div className="space-y-2 mb-6">
                <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Selected Answers Payload</h4>
                <pre className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 text-xs font-mono overflow-x-auto whitespace-pre-wrap select-all shadow-inner">
                  {JSON.stringify({ answers }, null, 2)}
                </pre>
                <div className="h-px bg-zinc-800 w-full animate-fade-in" />
              </div>
            )}

            {result ? (
              <div className="flex flex-col gap-6">
                {/* Style Identity Photo Card */}
                <div className="relative rounded-2xl overflow-hidden bg-zinc-900 aspect-[4/3] shadow-md">
                  {result.stylePhotoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={result.stylePhotoUrl} alt="" className="w-full h-full object-cover opacity-60" />
                  ) : null}
                  <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/20 to-transparent flex flex-col justify-end p-5 text-white">
                    <span className="text-xs font-bold text-[#FAEA4C] uppercase tracking-widest">
                      {result.metadata?.name || "Style Result"}
                    </span>
                    <h2 className="text-3xl font-black tracking-tighter mt-1 text-white">{result.styleCode}</h2>
                    <p className="text-xs text-zinc-300 font-medium mt-1.5 tracking-tight line-clamp-2">
                      {result.metadata?.subTitle}
                    </p>
                  </div>
                </div>

                {/* Definition & Description */}
                {result.metadata && (
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <h4 className="text-xs font-bold text-[#FAEA4C] uppercase tracking-wider">Definition</h4>
                      <p className="text-xs text-zinc-300 leading-relaxed font-medium">
                        {result.metadata.definition}
                      </p>
                    </div>
                    <div className="h-px bg-zinc-800 w-full" />
                    <div className="space-y-1.5">
                      <h4 className="text-xs font-bold text-[#FAEA4C] uppercase tracking-wider">Description</h4>
                      <p className="text-xs text-zinc-300 leading-relaxed">
                        {result.metadata.description}
                      </p>
                    </div>
                  </div>
                )}

                <div className="h-px bg-zinc-800 w-full" />

                {/* Calculated metrics for 4 axes */}
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-zinc-300 uppercase tracking-wider">Axis Breakdown</h4>

                  {/* Inject rotateFlip keyframe style block */}
                  <style dangerouslySetInnerHTML={{
                    __html: `
                    @keyframes rotateFlip {
                      0% { transform: rotateY(0deg); }
                      100% { transform: rotateY(360deg); }
                    }
                  ` }} />

                  {[
                    { left: "Introverted", right: "Expressive", code: `${result.styleCode.charAt(0)}${result.styleIntensity.charAt(0)}`, value: Number(result.styleIntensity.charAt(0)), percent: result.percentages.ei },
                    { left: "Classic", right: "Transformative", code: `${result.styleCode.charAt(1)}${result.styleIntensity.charAt(1)}`, value: Number(result.styleIntensity.charAt(1)), percent: result.percentages.ct },
                    { left: "Relaxed", right: "Structured", code: `${result.styleCode.charAt(2)}${result.styleIntensity.charAt(2)}`, value: Number(result.styleIntensity.charAt(2)), percent: result.percentages.sr },
                    { left: "Minimal", right: "Detailed", code: `${result.styleCode.charAt(3)}${result.styleIntensity.charAt(3)}`, value: Number(result.styleIntensity.charAt(3)), percent: result.percentages.dm },
                  ].map((axis, index) => (
                    <AxisSlider key={index} axis={axis} index={index} isAnimating={calculating} />
                  ))}
                </div>

                {/* Raw JSON Code Block */}
                {rawJson && (
                  <div className="space-y-2 mt-4">
                    <div className="h-px bg-zinc-800 w-full mb-4" />
                    <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Raw JSON Response</h4>
                    <pre className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 text-xs font-mono overflow-x-auto whitespace-pre-wrap select-all shadow-inner">
                      {rawJson}
                    </pre>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-64 border-2 border-dashed border-zinc-800 rounded-2xl p-6 text-center text-zinc-500 bg-zinc-900/10">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="mb-2 text-zinc-600">
                  <path d="M9 22H15C20 22 22 20 22 15V9C22 4 20 2 15 2H9C4 2 2 4 2 9V15C2 20 4 22 9 22Z" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M12 18V6M6 12H18" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <p className="text-xs font-semibold leading-relaxed">
                  왼쪽의 설문 항목들을 모두 선택한 후{"\n"}'스타일 계산' 버튼을 클릭해 주세요.
                </p>
              </div>
            )}
          </div>
        </div>

      </div>

      <ImgClickCountModal
        visible={imgCountVisible}
        onClose={() => setImgCountVisible(false)}
      />

    </div>
  );
}
