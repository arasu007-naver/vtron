"use client";

import {
  QUESTIONNAIRE_AGE_CHIPS,
  QUESTIONNAIRE_SITES,
  effectiveAgeFilter,
  filterByAges,
  type QuestionnaireAgeChip,
  type QuestionnaireSite,
} from "@/lib/manager/questionnaires-filter";
import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/manager/browser-supabase";
import type { Session } from "@/lib/manager/browser-supabase";
import { getQuestionnaireItems, updateQuestionnaireItem, deleteQuestionnaireItem, QuestionnaireItem } from "@/lib/manager/questionnaires-api";
import { getKnockitQuestionnaireItems, type KnockitQuestionnaireItem } from "@/lib/manager/questionnaires-knockit-read";
import { knockitOptionImages } from "@/lib/manager/questionnaires-knockit-images";
import { knockitGenderLabel, knockitItemGenders } from "@/lib/manager/questionnaires-knockit-gender";
import { createQuestionnaireVersion, questionnaireTranslationGaps } from "@/lib/manager/questionnaire-versions";
import { sortOptionsByValue, normalizeQuestionnaireOptions } from "@/lib/manager/util-functions";
import QuestionnaireFormModal from "@/components/manager/QuestionnaireFormModal";
import QuestionnaireRestoreModal from "@/components/manager/QuestionnaireRestoreModal";
import QuestionnaireVersionsModal from "@/components/manager/QuestionnaireVersionsModal";
import NavBar from "@/components/manager/ManagerNav";
import NewQuestionairesConfirmDlg from "@/components/manager/NewQuestionairesConfirmDlg";
import ImgClickCountModal from "@/components/manager/ImgClickCountModal";
import ErrorMessageModal from "@/components/manager/ErrorMessageModal";
import TranslationBadge from "@/components/manager/TranslationBadge";

type FilterType = "all" | "text" | "image";
type SiteFilter = QuestionnaireSite;

const AGE_LABELS: Record<string, string> = { "25_below": "25세 미만", "30s": "25세 이상" };

/**
 * Check-radio icon matching ONB-001 (선택전 / unselected) — a filled gray circle
 * with a white tick, centered below each image option in Frame 37269.
 */
function CheckRadio({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <path
        d="M12 22.75C6.07 22.75 1.25 17.93 1.25 12C1.25 6.07 6.07 1.25 12 1.25C17.93 1.25 22.75 6.07 22.75 12C22.75 17.93 17.93 22.75 12 22.75Z"
        fill="#D4D4D8"
      />
      <path
        d="M10.5799 15.5801C10.3799 15.5801 10.1899 15.5001 10.0499 15.3601L7.21994 12.5301C6.92994 12.2401 6.92994 11.7601 7.21994 11.4701C7.50994 11.1801 7.98994 11.1801 8.27994 11.4701L10.5799 13.7701L15.7199 8.6301C16.0099 8.3401 16.4899 8.3401 16.7799 8.6301C17.0699 8.9201 17.0699 9.4001 16.7799 9.6901L11.1099 15.3601C10.9699 15.5001 10.7799 15.5801 10.5799 15.5801Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export default function QuestionnairesPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Data States
  const [items, setItems] = useState<QuestionnaireItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState("");
  const [siteFilter, setSiteFilter] = useState<SiteFilter>("stmx");
  /** 연령대 칩(라디오). 노크잇 목록에만 걸린다(STMX 문항은 연령 구분이 없다). */
  const [ageFilter, setAgeFilter] = useState<QuestionnaireAgeChip>("25_below");
  const [knockitItems, setKnockitItems] = useState<KnockitQuestionnaireItem[]>([]);
  const [knockitLoading, setKnockitLoading] = useState(false);
  const [knockitError, setKnockitError] = useState("");
  const [knockitLoaded, setKnockitLoaded] = useState(false);
  const siteFilterRef = useRef<SiteFilter>("stmx");

  // Filters and Modals
  const [filter, setFilter] = useState<FilterType>("all");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [itemToEdit, setItemToEdit] = useState<QuestionnaireItem | null>(null);

  // Delete Confirmation State
  const [itemToDelete, setItemToDelete] = useState<QuestionnaireItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Error Modal State
  const [errorModal, setErrorModal] = useState<{
    isOpen: boolean;
    title?: string;
    message: string;
    details?: string | null;
    onRetry?: () => void;
  }>({
    isOpen: false,
    message: "",
  });

  // Check login auth session
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setCheckingAuth(false);
      if (session) {
        loadData();
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session) {
        loadData();
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const loadKnockit = async () => {
    setKnockitLoading(true);
    setKnockitError("");
    try {
      setKnockitItems(await getKnockitQuestionnaireItems());
      setKnockitLoaded(true);
    } catch (err) {
      console.error("Failed to load knockit questionnaire items:", err);
      setKnockitError("노크잇 문항 리스트를 불러오는데 실패했습니다.");
    } finally {
      setKnockitLoading(false);
    }
  };

  const handleSiteChange = (next: SiteFilter) => {
    setSiteFilter(next);
    siteFilterRef.current = next;
    if (next === "knockit" && !knockitLoaded && !knockitLoading) {
      loadKnockit();
    }
  };

  const loadData = async () => {
    setLoading(true);
    setFetchError("");
    if (siteFilterRef.current === "knockit") {
      loadKnockit();
    }
    try {
      const data = await getQuestionnaireItems();
      setItems(data);
    } catch (err: any) {
      console.error("Failed to load questionnaire items:", err);
      setFetchError("설문 문항 리스트를 불러오는데 실패했습니다.");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteClick = (item: QuestionnaireItem) => {
    setItemToDelete(item);
  };

  const handleConfirmDelete = async () => {
    if (!itemToDelete || isDeleting) return;
    const target = itemToDelete;
    setIsDeleting(true);
    try {
      await deleteQuestionnaireItem(target.id);
      setItems((prev) => prev.filter((it) => String(it.id) !== String(target.id)));
      setItemToDelete(null);
      loadData();
    } catch (err: any) {
      console.error("Failed to delete questionnaire item:", err);
      const errorMsg = err.message || "문항 삭제 중 오류가 발생했습니다.";
      setItemToDelete(null);
      setErrorModal({
        isOpen: true,
        title: "문항 삭제 실패",
        message: errorMsg,
        details: err.stack ? `${errorMsg}\n\n[오류 스택]\n${err.stack}` : errorMsg,
        onRetry: () => {
          setErrorModal((prev) => ({ ...prev, isOpen: false }));
          setItemToDelete(target);
        },
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleToggleInverse = async (item: QuestionnaireItem) => {
    const nextVal = !item.is_inverse;
    setItems((prev) =>
      prev.map((it) => (it.id === item.id ? { ...it, is_inverse: nextVal } : it))
    );
    try {
      await updateQuestionnaireItem(item.id, { is_inverse: nextVal });
    } catch (err: any) {
      console.error("Failed to toggle inverse state:", err);
      setItems((prev) =>
        prev.map((it) => (it.id === item.id ? { ...it, is_inverse: item.is_inverse } : it))
      );
      setErrorModal({
        isOpen: true,
        title: "옵션 역순 변경 실패",
        message: err.message || "옵션 역순 상태 변경 중 오류가 발생했습니다.",
      });
    }
  };

  const [savingBackup, setSavingBackup] = useState(false);
  const [isConfirmDlgOpen, setIsConfirmDlgOpen] = useState(false);
  const [isRestoreModalOpen, setIsRestoreModalOpen] = useState(false);
  const [isVersionsModalOpen, setIsVersionsModalOpen] = useState(false);
  const [isImgCountModalOpen, setIsImgCountModalOpen] = useState(false);

  const handleStartNewSurvey = async () => {
    if (items.length === 0) {
      setErrorModal({
        isOpen: true,
        title: "새 설문 시작 불가",
        message: "백업할 설문 문항이 없습니다.",
      });
      return;
    }

    setIsConfirmDlgOpen(false);
    setSavingBackup(true);
    try {
      // Create bucket if it doesn't exist
      try {
        await supabase.storage.createBucket("questionaires", { public: true });
      } catch (e) {
        // ignore
      }

      // Generate filename: questionaires-YYYY-MM-DD-HH-ss.json
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const yyyy = now.getFullYear();
      const mm = pad(now.getMonth() + 1);
      const dd = pad(now.getDate());
      const hh = pad(now.getHours());
      const ss = pad(now.getSeconds());
      const filename = `questionaires-${yyyy}-${mm}-${dd}-${hh}-${ss}.json`;

      // Convert items to json Blob
      const jsonContent = JSON.stringify(items, null, 2);
      const blob = new Blob([jsonContent], { type: "application/json" });

      // Upload to 'questionaires' bucket
      const { error: uploadError } = await supabase.storage
        .from("questionaires")
        .upload(filename, blob, {
          contentType: "application/json",
          cacheControl: "3600",
          upsert: true,
        });

      if (uploadError) {
        throw new Error(`백업 파일 업로드 실패: ${uploadError.message}`);
      }

      /*
       * 현재 문항 상태를 버전 대장(questionnaire_versions)에 스냅샷으로 남긴다.
       * 기존 문항(questionnaire_items)은 삭제하지 않고 그대로 유지한다.
       */
      const createdVersion = await createQuestionnaireVersion(items, `새 설문 시작 · 백업 ${filename}`);

      alert(
        `새 설문 버전이 정상적으로 생성되었습니다.\n` +
          `버전 v${createdVersion.version} 으로 문항 ${createdVersion.itemCount}개가 보관되었습니다.\n` +
          `백업 저장됨: ${filename}`
      );
      loadData();
    } catch (err: any) {
      console.error("Failed to start new survey:", err);
      setErrorModal({
        isOpen: true,
        title: "새 설문 생성 오류",
        message: err.message || "오류가 발생했습니다.",
        details: err.stack || String(err),
      });
    } finally {
      setSavingBackup(false);
    }
  };

  // Filter items
  const isKnockit = siteFilter === "knockit";
  const baseItems: QuestionnaireItem[] = isKnockit ? knockitItems : items;
  const siteAgeItems = filterByAges(baseItems, effectiveAgeFilter(siteFilter, ageFilter));
  const filteredItems = siteAgeItems.filter((item) => {
    if (filter === "all") return true;
    return item.type === filter;
  });

  if (checkingAuth) {
    return (
      <div className="flex-grow flex items-center justify-center bg-zinc-950 text-white min-h-[calc(100vh-64px)]">
        <p className="text-zinc-400 text-sm font-medium animate-pulse">인증 세션 확인 중...</p>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex-grow flex flex-col items-center justify-center bg-zinc-950 text-white min-h-[calc(100vh-64px)] px-6">
        <div className="max-w-md w-full text-center space-y-4">
          <h2 className="text-xl font-bold text-red-400">접근 권한이 없습니다.</h2>
          <p className="text-zinc-400 text-sm">설문 문항을 조회하려면 로그인이 필요합니다.</p>
          <button
            onClick={() => router.push("/login")}
            className="w-full h-11 rounded-lg font-bold text-xs bg-[#FAEA4C] text-[#121318] hover:bg-[#FAEA4C]/90 active:scale-95 transition-all cursor-pointer flex items-center justify-center"
          >
            로그인 화면으로 이동
          </button>
        </div>
      </div>
    );
  }

  const textCount = items.filter((it) => it.type === "text").length;
  const imageCount = items.filter((it) => it.type === "image").length;
  const tabTextCount = siteAgeItems.filter((it) => it.type === "text").length;
  const tabImageCount = siteAgeItems.filter((it) => it.type === "image").length;
  // 좌우가 둥근 칩. 고른 칩은 주황 테두리·글자, 고르지 않은 칩은 회색.
  const chipCls = (active: boolean, disabled = false) =>
    `h-8 px-4 rounded-full text-xs font-bold border transition-all ${
      disabled
        ? "bg-zinc-900/40 text-zinc-600 border-zinc-800 cursor-not-allowed"
        : active
        ? "bg-orange-500/15 text-orange-400 border-orange-500 cursor-pointer"
        : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white hover:bg-zinc-800 cursor-pointer"
    }`;
  const listLoading = isKnockit ? knockitLoading : loading;
  const listError = isKnockit ? knockitError : fetchError;

  return (
    <div className="flex-grow bg-zinc-950 text-white p-6 min-h-[calc(100vh-64px)] flex flex-col">
      <NavBar />
      {/* Top Header Row */}
      <div className="w-full max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-zinc-800 gap-4 mb-8">
        <div>
          <h2 className="text-xl font-bold">설문 문항 관리</h2>
          <p className="text-xs text-zinc-400 mt-1">
            사용자 스타일 판별을 위한 {textCount}개 텍스트 및 {imageCount}개 이미지 선택 대조 문항을 설정합니다.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3 shrink-0 self-start md:self-auto">
          {/* Image Selection Stats Button */}
          <button
            onClick={() => setIsImgCountModalOpen(true)}
            className="h-11 px-4 rounded-xl font-bold text-xs bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 active:scale-95 transition-all cursor-pointer flex items-center justify-center shadow-lg"
          >
            이미지 선택 통계
          </button>

          {/* View Versions Button */}
          <button
            onClick={() => setIsVersionsModalOpen(true)}
            className="h-11 px-4 rounded-xl font-bold text-xs bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 active:scale-95 transition-all cursor-pointer flex items-center justify-center shadow-lg"
          >
            버전 조회
          </button>

          {/* Restore Backup Button */}
          <button
            onClick={() => setIsRestoreModalOpen(true)}
            className="h-11 px-4 rounded-xl font-bold text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 active:scale-95 transition-all cursor-pointer flex items-center justify-center shadow-lg"
          >
            복구
          </button>

          {/* Start New Survey Button */}
          <button
            onClick={() => setIsConfirmDlgOpen(true)}
            disabled={savingBackup}
            className="h-11 px-4 rounded-xl font-bold text-xs bg-orange-500 hover:bg-orange-600 text-black active:scale-95 transition-all cursor-pointer flex items-center justify-center shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {savingBackup ? "새 설문 준비 중..." : "새 설문 시작"}
          </button>

          {/* Add Question Button */}
          <button
            onClick={() => {
              setItemToEdit(null);
              setIsModalOpen(true);
            }}
            className="h-11 px-5 rounded-xl font-bold text-xs bg-[#FAEA4C] text-[#121318] hover:bg-[#FAEA4C]/90 active:scale-95 transition-all cursor-pointer flex items-center space-x-1.5 shadow-lg"
          >
            <span>+</span>
            <span>문항 추가</span>
          </button>
        </div>
      </div>

      {/* Site / Age chips — 문항 버튼 그룹 위 두 줄 */}
      <div className="w-full max-w-7xl mx-auto flex flex-col gap-2.5 mb-4">
        {/* 1줄: 사이트(하나만 선택, 기본 STMX) */}
        <div role="radiogroup" aria-label="사이트" className="flex flex-wrap items-center gap-2">
          <span className="w-14 text-[11px] font-bold text-zinc-500">사이트</span>
          {QUESTIONNAIRE_SITES.map((site) => {
            const active = siteFilter === site.value;
            return (
              <button
                key={site.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => handleSiteChange(site.value)}
                className={chipCls(active)}
              >
                {site.label}
              </button>
            );
          })}
        </div>
        {/* 2줄: 연령대(라디오). STMX 문항은 연령 구분이 없어 노크잇에서만 쓸 수 있다. */}
        <div role="radiogroup" aria-label="연령대" aria-disabled={!isKnockit} className="flex flex-wrap items-center gap-2">
          <span className="w-14 text-[11px] font-bold text-zinc-500">연령대</span>
          {QUESTIONNAIRE_AGE_CHIPS.map((age) => {
            const active = ageFilter === age.value;
            return (
              <button
                key={age.value}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={!isKnockit}
                onClick={() => setAgeFilter(age.value)}
                className={chipCls(active, !isKnockit)}
              >
                {age.label}
              </button>
            );
          })}
          {!isKnockit && <span className="text-[11px] text-zinc-600">STMX 문항은 연령 구분이 없습니다</span>}
        </div>
      </div>

      {/* Filter and Summary Panel */}
      <div className="w-full max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        {/* Tab Filters */}
        <div className="flex flex-wrap items-center gap-2">
          {(["all", "text", "image"] as FilterType[]).map((typeVal) => {
            const isActive = filter === typeVal;
            const count =
              typeVal === "all"
                ? siteAgeItems.length
                : typeVal === "text"
                ? tabTextCount
                : tabImageCount;
            const label =
              typeVal === "all"
                ? `전체 문항 (${count}개)`
                : typeVal === "text"
                ? `텍스트 문항 (${count}개)`
                : `이미지 문항 (${count}개)`;
            return (
              <button
                key={typeVal}
                onClick={() => setFilter(typeVal)}
                className={`h-10 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  isActive
                    ? "bg-orange-500 text-black shadow-md scale-102"
                    : "bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800 hover:bg-zinc-800"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="text-zinc-500 text-xs">
          필터 결과: 총 {filteredItems.length}개 문항
        </div>
      </div>

      {/* Main Items Display List */}
      <div className="w-full max-w-7xl mx-auto flex-grow">
        {listLoading ? (
          <div className="py-20 text-center">
            <p className="text-sm text-zinc-400 animate-pulse">설문 문항 리스트 로드 중...</p>
          </div>
        ) : listError ? (
          <div className="py-20 text-center">
            <p className="text-sm text-red-400">{listError}</p>
          </div>
        ) : filteredItems.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl p-6 flex flex-col justify-between hover:border-zinc-700 transition-colors shadow-md relative group"
              >
                {/* Header Badge Row */}
                <div className="flex items-center justify-between mb-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-md ${item.type === "text" ? "bg-indigo-950/60 text-indigo-400 border border-indigo-900/40" : "bg-emerald-950/60 text-emerald-400 border border-emerald-900/40"
                      }`}>
                      {item.type === "text" ? "Sentence" : "Outfit Image"}
                    </span>
                    {item.category && (
                      <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-md bg-zinc-800 text-zinc-300 border border-zinc-700">
                        {item.category}
                      </span>
                    )}
                    <span className="text-sm font-black text-[#FAEA4C]">
                      Q{String(item.question_number).padStart(2, "0")}
                    </span>
                    {isKnockit && (
                      <span className="text-[10px] font-black px-2.5 py-1 rounded-md whitespace-nowrap bg-orange-950/60 text-orange-400 border border-orange-900/40">
                        단계 {item.stage ?? "-"}
                      </span>
                    )}
                    {isKnockit && item.ages && (
                      <span className="text-[10px] font-black px-2.5 py-1 rounded-md whitespace-nowrap bg-zinc-800 text-zinc-300 border border-zinc-700">
                        {AGE_LABELS[item.ages] ?? item.ages}
                      </span>
                    )}
                    {isKnockit && (() => {
                      // 받는 성별: 1·2단계는 공통, 3단계는 카탈로그에서 그 카테고리 쌍이 걸린 성별.
                      const genders = knockitItemGenders(item);
                      const tone =
                        genders.length === 0
                          ? "bg-red-950/50 text-red-400 border-red-900/50"
                          : genders.length === 1
                          ? "bg-sky-950/60 text-sky-300 border-sky-900/50"
                          : "bg-zinc-800 text-zinc-300 border-zinc-700";
                      return (
                        <span className={`text-[10px] font-black px-2.5 py-1 rounded-md whitespace-nowrap border ${tone}`}>
                          {knockitGenderLabel(genders)}
                        </span>
                      );
                    })()}
                  </div>

                  {/* Actions buttons */}
                  {!isKnockit && (
                  <div className="flex items-center space-x-2.5">
                    {/* Inverse Toggle Button */}
                    <button
                      type="button"
                      onClick={() => handleToggleInverse(item)}
                      title="클릭하여 옵션 순서(정순/역순)를 토글합니다"
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all border cursor-pointer ${
                        item.is_inverse
                          ? "bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30 shadow-xs"
                          : "bg-zinc-800 text-zinc-400 border-zinc-700 hover:text-zinc-200 hover:bg-zinc-700/80"
                      }`}
                    >
                      <span className={`inline-block size-2 rounded-full ${item.is_inverse ? "bg-amber-400" : "bg-zinc-500"}`} />
                      <span>{item.is_inverse ? "역순 (Inverse)" : "정순"}</span>
                    </button>

                    <button
                      onClick={() => {
                        setItemToEdit(item);
                        setIsModalOpen(true);
                      }}
                      className="text-xs text-zinc-400 hover:text-white font-bold cursor-pointer"
                    >
                      수정
                    </button>
                    <span className="text-zinc-700 text-xs">|</span>
                    <button
                      onClick={() => handleDeleteClick(item)}
                      className="text-xs text-red-400 hover:text-red-300 font-bold cursor-pointer"
                    >
                      삭제
                    </button>
                  </div>
                  )}
                </div>

                {/* Question Text & Media */}
                <div className="space-y-4 mb-5">
                  <p className="text-sm font-semibold text-zinc-200 leading-relaxed whitespace-pre-line">
                    {item.title}
                  </p>
                  {(() => {
                    // 제목 1칸 + 글 문항의 선택지 수. 이미지 선택지는 번역하지 않는다.
                    const gaps = questionnaireTranslationGaps([item], "en");
                    const total = 1 + (item.type === "text" && Array.isArray(item.options) ? item.options.length : 0);
                    return <TranslationBadge filled={total - gaps.items - gaps.options} total={total} />;
                  })()}

                  {item.type === "image" ? (
                    <div className="grid grid-cols-2 gap-3 w-full">
                      {item.options && Array.isArray(item.options) ? (
                        sortOptionsByValue(normalizeQuestionnaireOptions(item.options), !!item.is_inverse).map((opt: any, optIdx: number) => (
                          <div key={optIdx} className="flex flex-col items-center gap-2">
                            <span className="self-start text-[9px] text-zinc-500 font-black uppercase">선택지 #{optIdx + 1}</span>
                            {(() => {
                              // 노크잇: 선택지에 주소가 없다. 문항 키·선택지로 여성·남성 사진 주소를 만든다.
                              const knockit = isKnockit
                                ? knockitOptionImages(process.env.NEXT_PUBLIC_SUPABASE_URL, item.item_key, opt.value)
                                : null;
                              if (!knockit) return null;
                              return (
                                <div className="grid grid-cols-2 gap-1.5 w-full">
                                  {/* 받는 성별의 사진만. 3단계 가르기 문항은 한 성별 사진만 있다. */}
                                  {knockitItemGenders(item).map((g) => (
                                    <div key={g} className="flex flex-col gap-1">
                                      <div className="aspect-[5/9] w-full bg-zinc-950 rounded-xl overflow-hidden relative border border-zinc-800 shadow-md">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                          src={knockit[g]}
                                          alt={`Option ${optIdx + 1} ${g === "F" ? "여성" : "남성"}`}
                                          loading="lazy"
                                          className="absolute inset-0 w-full h-full object-cover"
                                        />
                                      </div>
                                      <span className="text-center text-[9px] font-bold text-zinc-500">{g === "F" ? "여성" : "남성"}</span>
                                    </div>
                                  ))}
                                </div>
                              );
                            })()}
                            {isKnockit ? null : opt.imageUrl || opt.image_url ? (
                              <div className="aspect-[5/9] w-full bg-zinc-950 rounded-xl overflow-hidden relative border border-zinc-800 shadow-md">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={opt.imageUrl || opt.image_url}
                                  alt={`Option ${optIdx + 1}`}
                                  className="absolute inset-0 w-full h-full object-cover"
                                />
                              </div>
                            ) : (
                              <div className="aspect-[5/9] w-full bg-zinc-950 rounded-xl border border-zinc-800 border-dashed flex items-center justify-center text-xs text-zinc-700">
                                이미지 없음
                              </div>
                            )}
                            {/* 선택 라디오 (ONB-001 · Frame 37269): 이미지 하단 중앙 정렬 */}
                            <CheckRadio className="w-6 h-6" />
                          </div>
                        ))
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {/* Options and weights mappings */}
                <div className="border-t border-zinc-800/60 pt-4 mt-auto space-y-2">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-black text-zinc-500 uppercase tracking-wider block">선택 옵션</span>
                    {item.is_inverse && (
                      <span className="text-[10px] font-bold text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded border border-amber-400/20">
                        역순 정렬됨
                      </span>
                    )}
                  </div>
                  {item.options && Array.isArray(item.options) ? (
                    sortOptionsByValue(normalizeQuestionnaireOptions(item.options), !!item.is_inverse).map((opt, idx) => (
                      <div
                        key={idx}
                        className="bg-zinc-950/60 rounded-xl p-3 flex items-center justify-between border border-zinc-800/30 text-xs"
                      >
                        <div className="flex items-center space-x-2 max-w-[70%]">
                          <span className="text-[10px] font-black text-[#FAEA4C]">#{idx + 1}</span>
                          <span className="text-zinc-300 truncate">{opt.label || (opt as { text?: string }).text || "텍스트 내용 없음"}</span>
                          {opt.gender && (
                            <span className="text-[9px] font-bold bg-zinc-800 text-zinc-400 px-1.5 py-0.5 rounded border border-zinc-700 shrink-0">
                              {opt.gender === "M" ? "남성" : opt.gender === "F" ? "여성" : opt.gender}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] font-mono text-emerald-400 shrink-0">
                          {opt.score !== undefined ? `점수: ${opt.score}` : `값: ${opt.value}`}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-zinc-600">등록된 옵션지가 없습니다.</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-24 text-center space-y-4 flex flex-col items-center justify-center border border-zinc-800 border-dashed rounded-2xl bg-zinc-900/10">
            <span className="text-5xl">📋</span>
            <h3 className="text-lg font-bold text-zinc-400">
              {isKnockit ? "조건에 맞는 노크잇 문항이 없습니다." : "등록된 설문 문항이 없습니다."}
            </h3>
            {!isKnockit && (
              <p className="text-xs text-zinc-500 max-w-sm">
                우측 상단의 "+ 문항 추가" 버튼을 눌러 사용자 스타일 판별 진단을 구성할 문항들을 생성해 주세요.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {itemToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex flex-col gap-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 shrink-0">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
              <div>
                <h3 className="text-base font-bold text-white">문항 삭제 확인</h3>
                <p className="text-xs text-zinc-400 mt-0.5">선택한 문항을 정말 삭제하시겠습니까?</p>
              </div>
            </div>

            <div className="bg-zinc-950/70 border border-zinc-800/80 rounded-xl p-3 text-xs space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="font-bold text-[#FAEA4C]">Q{String(itemToDelete.question_number).padStart(2, "0")}</span>
                <span className="text-zinc-400 font-medium">({itemToDelete.type === "text" ? "텍스트 문항" : "이미지 문항"})</span>
              </div>
              <p className="text-zinc-200 font-semibold line-clamp-2">{itemToDelete.title}</p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                onClick={() => setItemToDelete(null)}
                disabled={isDeleting}
                className="h-10 px-4 rounded-xl text-xs font-bold text-zinc-300 bg-zinc-800 hover:bg-zinc-700 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
              >
                취소
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="h-10 px-5 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-500 active:scale-95 transition-all cursor-pointer shadow-md disabled:opacity-50"
              >
                {isDeleting ? "삭제 중..." : "삭제하기"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Error Message Modal */}
      <ErrorMessageModal
        isOpen={errorModal.isOpen}
        onClose={() => setErrorModal((prev) => ({ ...prev, isOpen: false }))}
        title={errorModal.title}
        message={errorModal.message}
        details={errorModal.details}
        onRetry={errorModal.onRetry}
      />

      {/* Questionnaire Form Modal */}
      <QuestionnaireFormModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setItemToEdit(null);
        }}
        onSuccess={loadData}
        itemToEdit={itemToEdit}
      />

      {/* New Survey Confirm Modal */}
      <NewQuestionairesConfirmDlg
        visible={isConfirmDlgOpen}
        onClose={() => setIsConfirmDlgOpen(false)}
        onConfirm={handleStartNewSurvey}
        note={(() => {
          const gaps = questionnaireTranslationGaps(items, "en");
          return gaps.items + gaps.options > 0
            ? `영문 누락: 문항 ${gaps.items}개 · 선택지 ${gaps.options}개\n누락분은 영어 화면에 한국어로 나갑니다.`
            : null;
        })()}
      />

      {/* Questionnaire Restore Modal */}
      <QuestionnaireRestoreModal
        isOpen={isRestoreModalOpen}
        onClose={() => setIsRestoreModalOpen(false)}
        onSuccess={loadData}
      />

      {/* Questionnaire Versions Modal */}
      <QuestionnaireVersionsModal
        isOpen={isVersionsModalOpen}
        onClose={() => setIsVersionsModalOpen(false)}
        onSuccess={loadData}
      />

      {/* Image Selection Stats Modal */}
      <ImgClickCountModal
        visible={isImgCountModalOpen}
        onClose={() => setIsImgCountModalOpen(false)}
      />
    </div>
  );
}
