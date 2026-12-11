"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/manager/browser-supabase";
import type { Session } from "@/lib/manager/browser-supabase";
import NavBar from "@/components/manager/ManagerNav";
import { DEFAULT_LOCALE, LOCALE_LABELS, TRANSLATED_LOCALES, type Locale } from "@/lib/stmx-core/i18n/config";
import { rowLocaleOf } from "@/lib/stmx-core/i18n/localize";

// Inline SVG Icons (No external dependencies required)
function SearchIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function RefreshIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M23 4v6h-6" />
      <path d="M1 20v-6h6" />
      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
    </svg>
  );
}

function MaximizeIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <polyline points="15 3 21 3 21 9" />
      <polyline points="9 21 3 21 3 15" />
      <line x1="21" y1="3" x2="14" y2="10" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  );
}

function ExternalLinkIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
  );
}

function CopyIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function CheckIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function ImageIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <polyline points="21 15 16 10 5 21" />
    </svg>
  );
}

function LayersIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <polygon points="12 2 2 7 12 12 22 7 12 2" />
      <polyline points="2 17 12 22 22 17" />
      <polyline points="2 12 12 17 22 12" />
    </svg>
  );
}

function FilterIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
    </svg>
  );
}

function CloseIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function EditIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
  );
}

function HistoryIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function ArrowRightIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  );
}

interface StyleTemplateItem {
  id: number | string;
  style_code: string;
  ages: string;
  gender: string;
  imageUrl?: string | null;
  imageurl?: string | null;
  /** 카드 이미지의 언어. 칸이 없는 DB(마이그레이션 전)의 행에는 없다 — 한국어로 본다. */
  locale?: string | null;
  written_by?: string | null;
  created_at?: string;
}

/** 카드를 둘 수 있는 언어. 등록 모달(StyleTemplateFormModal)과 같은 목록이다. */
const CARD_LOCALES: readonly Locale[] = [DEFAULT_LOCALE, ...TRANSLATED_LOCALES];

interface ReplaceModalState {
  item: StyleTemplateItem;
  file: File;
  newPreviewUrl: string;
}

export default function StyleCardsPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  // Data states
  const [templates, setTemplates] = useState<StyleTemplateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filter states
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedAge, setSelectedAge] = useState<string>("all");
  const [selectedGender, setSelectedGender] = useState<string>("all");
  // 카드는 언어마다 한 벌이다. 한 번에 한 언어만 보여 준다 — 섞으면 같은 칸에 두 장이 걸린다.
  const [selectedLocale, setSelectedLocale] = useState<Locale>(DEFAULT_LOCALE);

  // Modal / Interaction states
  const [selectedImage, setSelectedImage] = useState<{
    url: string;
    title: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | number | null>(null);

  // Image Replacement states
  const [targetItemForEdit, setTargetItemForEdit] = useState<StyleTemplateItem | null>(null);
  const [replaceModalData, setReplaceModalData] = useState<ReplaceModalState | null>(null);
  const [isReplacing, setIsReplacing] = useState(false);
  const [isUpdatingUsers, setIsUpdatingUsers] = useState(false);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [targetUserCount, setTargetUserCount] = useState<number | null>(null);
  const [isLoadingCount, setIsLoadingCount] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  // Toast auto-hide
  useEffect(() => {
    if (toastMsg) {
      const timer = setTimeout(() => setToastMsg(null), 3500);
      return () => clearTimeout(timer);
    }
  }, [toastMsg]);

  // Check auth session
  useEffect(() => {
    let isMounted = true;

    const checkUser = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!isMounted) return;

      if (!session) {
        setSession(null);
        setIsAdmin(false);
        setCheckingAuth(false);
        return;
      }

      setSession(session);

      const { data: profile } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", session.user.id)
        .maybeSingle();

      if (isMounted) {
        setIsAdmin(profile?.is_admin || false);
        setCheckingAuth(false);
      }
    };

    checkUser();

    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch style_templates
  const fetchTemplates = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const { data, error } = await supabase
        .from("style_templates")
        .select("*")
        .order("style_code", { ascending: true })
        .order("ages", { ascending: true })
        .order("gender", { ascending: false });

      if (error) {
        throw error;
      }
      setTemplates(data || []);
    } catch (err: any) {
      console.error("Failed to fetch style_templates:", err);
      setErrorMsg(err.message || "스타일 템플릿 목록을 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTemplates();
  }, []);

  // URL 복사
  const handleCopyUrl = async (id: string | number, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      console.error("Failed to copy URL:", err);
    }
  };

  // 이미지 교체 파일 선택 트리거
  const handleTriggerFileSelect = (item: StyleTemplateItem) => {
    setTargetItemForEdit(item);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  // 파일 선택 완료 시
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !targetItemForEdit) return;

    // 이미지 파일 유효성 검사
    if (!file.type.startsWith("image/")) {
      setToastMsg({ type: "error", text: "이미지 파일만 선택 가능합니다." });
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setReplaceModalData({
      item: targetItemForEdit,
      file,
      newPreviewUrl: previewUrl,
    });
  };

  // 교체 모달 닫기
  const handleCloseReplaceModal = () => {
    if (isReplacing) return;
    if (replaceModalData?.newPreviewUrl) {
      URL.revokeObjectURL(replaceModalData.newPreviewUrl);
    }
    setReplaceModalData(null);
    setTargetItemForEdit(null);
  };

  // 교체 확정 실행
  const handleConfirmReplace = async () => {
    if (!replaceModalData) return;

    setIsReplacing(true);
    try {
      const formData = new FormData();
      formData.append("file", replaceModalData.file);
      formData.append("id", String(replaceModalData.item.id));
      formData.append("style_code", replaceModalData.item.style_code);
      formData.append("ages", replaceModalData.item.ages);
      formData.append("gender", replaceModalData.item.gender);

      const { data: { session: current } } = await supabase.auth.getSession();
      const res = await fetch("/api/manager/style-cards/upload", {
        method: "POST",
        headers: { Authorization: `Bearer ${current?.access_token ?? ""}` },
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "이미지 교체에 실패했습니다.");
      }

      // 로컬 state 업데이트
      const newImageUrl = data.imageUrl;
      setTemplates((prev) =>
        prev.map((t) =>
          t.id === replaceModalData.item.id
            ? { ...t, imageUrl: newImageUrl, imageurl: newImageUrl }
            : t
        )
      );

      setToastMsg({
        type: "success",
        text: `[${replaceModalData.item.style_code} - ${replaceModalData.item.ages}/${replaceModalData.item.gender}] 이미지가 성공적으로 교체되었습니다.`,
      });

      handleCloseReplaceModal();
    } catch (err: any) {
      console.error("Replacement error:", err);
      setToastMsg({
        type: "error",
        text: err.message || "교체 처리 중 오류가 발생했습니다.",
      });
    } finally {
      setIsReplacing(false);
    }
  };

  // 기사용자 카드 일괄 업데이트 모달 열기
  const handleOpenUpdateModal = async () => {
    setUpdateModalOpen(true);
    setIsLoadingCount(true);
    try {
      const { count, error } = await supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .not("style_code", "is", null);

      if (!error && typeof count === "number") {
        setTargetUserCount(count);
      } else {
        // Fallback fetch
        const { data: { session: current } } = await supabase.auth.getSession();
        const res = await fetch("/api/manager/style-cards/update-style-card", {
          headers: { Authorization: `Bearer ${current?.access_token ?? ""}` },
        });
        const data = await res.json();
        setTargetUserCount(data.totalProfiles ?? 0);
      }
    } catch (err) {
      console.error("Failed to fetch target user count:", err);
      setTargetUserCount(0);
    } finally {
      setIsLoadingCount(false);
    }
  };

  // 모달 확인 클릭 시 실제 업데이트 진행
  const handleConfirmUpdateUserCards = async () => {
    if (isUpdatingUsers) return;

    setIsUpdatingUsers(true);
    try {
      const { data: { session: current } } = await supabase.auth.getSession();
      const res = await fetch("/api/manager/style-cards/update-style-card", {
        method: "POST",
        headers: { Authorization: `Bearer ${current?.access_token ?? ""}` },
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "사용자 카드 갱신에 실패했습니다.");
      }
      setUpdateModalOpen(false);
      setToastMsg({
        type: "success",
        text: data.message || `기존 사용자 카드 갱신 완료 (${data.updatedCount || 0}명 업데이트)`,
      });
      // 템플릿 목록 새로고침
      await fetchTemplates();
    } catch (err: any) {
      console.error("Update style cards error:", err);
      setToastMsg({
        type: "error",
        text: err.message || "카드 갱신 중 오류가 발생했습니다.",
      });
    } finally {
      setIsUpdatingUsers(false);
    }
  };

  // 연령대 2개 버킷 판별 헬퍼 (25세 미만: 10s, 25_below, 25s_below / 25세 이상: 30s 등)
  const is25Below = (ages?: string | null) =>
    ages === "10s" || ages === "25_below" || ages === "25s_below";

  const getAgeBucket = (ages?: string | null): "25_below" | "25_above" =>
    is25Below(ages) ? "25_below" : "25_above";

  const getAgeDisplayLabel = (ages?: string | null): string =>
    is25Below(ages) ? "25세 미만" : "25세 이상";

  // DB 전체 템플릿 중 각 (스타일 아이디, 연령대버킷, 성별)별 현재 활성 템플릿(각 1쌍: 남/여)만 선별
  const activeTemplates = useMemo(() => {
    const byCode: { [code: string]: StyleTemplateItem[] } = {};
    templates.forEach((t) => {
      if (rowLocaleOf(t) !== selectedLocale) return;
      const code = t.style_code?.toUpperCase() || "기타";
      if (!byCode[code]) byCode[code] = [];
      byCode[code].push(t);
    });

    const result: StyleTemplateItem[] = [];

    Object.keys(byCode).sort().forEach((code) => {
      const list = byCode[code];

      // 1. 25세 미만 (남/녀 각 1장씩 한 쌍)
      ["female", "male"].forEach((g) => {
        let hit = list.find(
          (r) => (r.ages === "25_below" || r.ages === "25s_below") && r.gender === g
        );
        if (!hit) {
          hit = list.find((r) => r.ages === "10s" && r.gender === g);
        }
        if (hit) {
          result.push(hit);
        }
      });

      // 2. 25세 이상 (남/녀 각 1장씩 한 쌍)
      ["female", "male"].forEach((g) => {
        let hit = list.find((r) => r.ages === "30s" && r.gender === g);
        if (!hit) {
          hit = list.find((r) => !is25Below(r.ages) && r.gender === g);
        }
        if (hit) {
          result.push(hit);
        }
      });
    });

    return result;
  }, [templates, selectedLocale]);

  const availableGenders = useMemo(() => {
    const set = new Set<string>();
    activeTemplates.forEach((t) => {
      if (t.gender) set.add(t.gender);
    });
    return Array.from(set).sort();
  }, [activeTemplates]);

  // 필터링 적용 (연령대: 25세 미만 / 25세 이상)
  const filteredTemplates = useMemo(() => {
    return activeTemplates.filter((item) => {
      const ageBucket = getAgeBucket(item.ages);
      const ageDisplay = getAgeDisplayLabel(item.ages);

      const matchSearch =
        !searchQuery.trim() ||
        item.style_code?.toLowerCase().includes(searchQuery.toLowerCase().trim()) ||
        ageDisplay.toLowerCase().includes(searchQuery.toLowerCase().trim()) ||
        item.ages?.toLowerCase().includes(searchQuery.toLowerCase().trim()) ||
        item.gender?.toLowerCase().includes(searchQuery.toLowerCase().trim());

      const matchAge =
        selectedAge === "all" || ageBucket === selectedAge;

      const matchGender =
        selectedGender === "all" ||
        item.gender?.toLowerCase() === selectedGender.toLowerCase();

      return matchSearch && matchAge && matchGender;
    });
  }, [activeTemplates, searchQuery, selectedAge, selectedGender]);

  // style_code별 그룹핑
  const groupedByStyleCode = useMemo(() => {
    const groups: { [code: string]: StyleTemplateItem[] } = {};
    filteredTemplates.forEach((item) => {
      const code = item.style_code || "기타";
      if (!groups[code]) {
        groups[code] = [];
      }
      groups[code].push(item);
    });
    return groups;
  }, [filteredTemplates]);

  const groupKeys = useMemo(() => {
    return Object.keys(groupedByStyleCode).sort();
  }, [groupedByStyleCode]);

  // style_code 그룹 내에서 '25세 미만', '25세 이상' 2개 연령대로 분리하고 각 연령대 내 남/녀 1쌍 정렬
  const getAgeSubGroups = (items: StyleTemplateItem[]) => {
    const ageGroups: { [ageBucket: string]: StyleTemplateItem[] } = {};
    items.forEach((item) => {
      const bucket = getAgeDisplayLabel(item.ages);
      if (!ageGroups[bucket]) {
        ageGroups[bucket] = [];
      }
      ageGroups[bucket].push(item);
    });

    // female, male 순서 정렬
    Object.keys(ageGroups).forEach((k) => {
      ageGroups[k].sort((a, b) => (a.gender === "female" ? -1 : 1));
    });

    return ageGroups;
  };

  return (
    <div className="min-h-screen bg-[#0E0F12] text-white flex flex-col">
      <NavBar />

      {/* 숨겨진 이미지 파일 선택 인풋 */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/png, image/jpeg, image/webp, image/gif"
        className="hidden"
      />

      {/* 상단 알림 토스트 */}
      {toastMsg && (
        <div
          className={`fixed top-20 right-6 z-50 px-4 py-3 rounded-xl shadow-2xl border flex items-center gap-3 backdrop-blur-md transition-all ${
            toastMsg.type === "success"
              ? "bg-emerald-950/90 border-emerald-500/80 text-emerald-200 shadow-emerald-900/30"
              : "bg-red-950/90 border-red-500/80 text-red-200 shadow-red-900/30"
          }`}
        >
          {toastMsg.type === "success" ? (
            <CheckIcon className="w-5 h-5 text-emerald-400 flex-none" />
          ) : (
            <CloseIcon className="w-5 h-5 text-red-400 flex-none" />
          )}
          <span className="text-xs sm:text-sm font-medium">{toastMsg.text}</span>
        </div>
      )}

      <main className="flex-1 max-w-[1700px] w-full mx-auto p-4 sm:p-6 lg:p-8 flex flex-col gap-6">
        {/* 상단 페이지 타이틀 및 통계 요약 */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-5">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-amber-400/10 text-amber-400 border border-amber-400/20">
                <ImageIcon className="w-5 h-5" />
              </span>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                스타일 카드 에셋 관리 (Style Card Assets)
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-zinc-400">
              <code className="text-amber-300 font-mono">style_templates</code> 테이블의
              연령대/성별 카드 이미지를 스타일 아이디 및 연령대별로 조회하고 교체합니다.
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {/* 기사용자 카드 Update 버튼 */}
            <button
              type="button"
              onClick={handleOpenUpdateModal}
              disabled={isUpdatingUsers}
              className="px-3.5 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 hover:text-amber-200 border border-amber-500/30 font-medium text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50 shadow-sm"
              title="기존 사용자 profiles의 style_photo_url을 현재 등록된 최신 스타일 카드로 일괄 업데이트합니다"
            >
              <RefreshIcon className={`w-3.5 h-3.5 ${isUpdatingUsers ? "animate-spin text-amber-400" : "text-amber-400"}`} />
              <span>{isUpdatingUsers ? "카드 갱신 중..." : "기사용자 카드 Update"}</span>
            </button>

            {/* 변경 로그 링크 버튼 */}
            <Link
              href="/manager/style-card-logs"
              className="px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-800 font-medium text-xs sm:text-sm flex items-center gap-2 transition-all shadow-sm"
              title="스타일 카드 변경 이력 로그 페이지로 이동"
            >
              <HistoryIcon className="w-3.5 h-3.5 text-zinc-400" />
              <span>변경 로그</span>
            </Link>

            <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-1.5 text-xs text-zinc-300">
              <LayersIcon className="w-4 h-4 text-amber-400" />
              <span>
                스타일 아이디: <strong className="text-white">{groupKeys.length}</strong>개
              </span>
              <span className="text-zinc-600">|</span>
              <span>
                총 카드: <strong className="text-amber-400">{filteredTemplates.length}</strong>장
              </span>
            </div>

            <button
              onClick={fetchTemplates}
              disabled={loading}
              title="새로고침"
              className="p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white transition-all disabled:opacity-50 cursor-pointer"
            >
              <RefreshIcon className={`w-4 h-4 ${loading ? "animate-spin text-amber-400" : ""}`} />
            </button>
          </div>
        </div>

        {/* 검색 및 필터 툴바 */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-zinc-900/60 p-3.5 rounded-2xl border border-zinc-800/80 backdrop-blur-sm">
          {/* 검색 인풋 */}
          <div className="relative">
            <SearchIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="스타일 아이디 검색 (예: ETSD, ECSD...)"
              className="w-full pl-9 pr-8 py-2 bg-zinc-950 border border-zinc-800 rounded-xl text-xs sm:text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400 transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 p-1 cursor-pointer"
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* 연령대 필터 (25세 미만 / 25세 이상 2개 옵션) */}
          <div className="flex items-center gap-2 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1.5">
            <FilterIcon className="w-3.5 h-3.5 text-zinc-500 flex-none" />
            <span className="text-xs text-zinc-400 whitespace-nowrap">연령대:</span>
            <select
              value={selectedAge}
              onChange={(e) => setSelectedAge(e.target.value)}
              className="w-full bg-transparent text-xs sm:text-sm text-white outline-none cursor-pointer"
            >
              <option value="all" className="bg-zinc-900">
                전체 연령대
              </option>
              <option value="25_below" className="bg-zinc-900">
                25세 미만
              </option>
              <option value="25_above" className="bg-zinc-900">
                25세 이상
              </option>
            </select>
          </div>

          {/* 언어 필터 */}
          <div className="flex items-center gap-2 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1.5">
            <FilterIcon className="w-3.5 h-3.5 text-zinc-500 flex-none" />
            <span className="text-xs text-zinc-400 whitespace-nowrap">언어:</span>
            <select
              value={selectedLocale}
              onChange={(e) => setSelectedLocale(e.target.value as Locale)}
              className="w-full bg-transparent text-xs sm:text-sm text-white outline-none cursor-pointer"
            >
              {CARD_LOCALES.map((code) => (
                <option key={code} value={code} className="bg-zinc-900">
                  {LOCALE_LABELS[code]}
                </option>
              ))}
            </select>
          </div>

          {/* 성별 필터 */}
          <div className="flex items-center gap-2 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1.5">
            <FilterIcon className="w-3.5 h-3.5 text-zinc-500 flex-none" />
            <span className="text-xs text-zinc-400 whitespace-nowrap">성별:</span>
            <select
              value={selectedGender}
              onChange={(e) => setSelectedGender(e.target.value)}
              className="w-full bg-transparent text-xs sm:text-sm text-white outline-none cursor-pointer"
            >
              <option value="all" className="bg-zinc-900">
                전체 성별
              </option>
              {availableGenders.map((g) => (
                <option key={g} value={g} className="bg-zinc-900">
                  {g === "female" ? "female (여성)" : g === "male" ? "male (남성)" : g}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 에러 메시지 */}
        {errorMsg && (
          <div className="p-4 rounded-xl bg-red-950/40 border border-red-800/60 text-red-300 text-xs sm:text-sm">
            {errorMsg}
          </div>
        )}

        {/* 로딩 인디케이터 */}
        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-zinc-400">
            <div className="w-8 h-8 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs sm:text-sm">스타일 카드 데이터를 불러오는 중입니다...</p>
          </div>
        ) : groupKeys.length === 0 ? (
          /* 검색 결과 없음 */
          <div className="py-24 flex flex-col items-center justify-center gap-3 bg-zinc-900/30 rounded-2xl border border-zinc-800/60 text-zinc-500">
            <ImageIcon className="w-10 h-10 stroke-[1.2] opacity-40" />
            <p className="text-sm font-medium">일치하는 스타일 템플릿이 없습니다.</p>
            {(searchQuery || selectedAge !== "all" || selectedGender !== "all") && (
              <button
                onClick={() => {
                  setSearchQuery("");
                  setSelectedAge("all");
                  setSelectedGender("all");
                }}
                className="px-3.5 py-1.5 rounded-lg bg-zinc-800 text-xs text-zinc-300 hover:text-white"
              >
                필터 초기화
              </button>
            )}
          </div>
        ) : (
          /* 그룹별 표 (Table) 렌더링 - 나이대별 줄바꿈 및 480px 너비 적용 */
          <div className="flex flex-col gap-10">
            {groupKeys.map((styleCode) => {
              const items = groupedByStyleCode[styleCode];
              const ageGroups = getAgeSubGroups(items);
              const ageKeys = Object.keys(ageGroups).sort((a, b) =>
                a === "25세 미만" ? -1 : b === "25세 미만" ? 1 : 0
              );
              // 각 나이대별 컬럼 수 중 최댓값
              const maxCols = Math.max(...ageKeys.map((k) => ageGroups[k].length), 1);

              return (
                <div
                  key={styleCode}
                  className="rounded-2xl border border-zinc-800 bg-zinc-950/80 overflow-hidden shadow-2xl"
                >
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[1050px]">
                      <tbody>
                        {/* 1. 맨 윗줄: style_code BOLD 헤더 행 */}
                        <tr className="bg-zinc-900/95 border-b border-zinc-800">
                          <td
                            colSpan={maxCols}
                            className="px-6 py-4 text-left"
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                <span className="font-extrabold text-2xl sm:text-3xl tracking-wider text-amber-400 font-mono">
                                  {styleCode}
                                </span>
                                <span className="text-xs px-2.5 py-0.5 rounded-full bg-zinc-800 text-zinc-300 font-medium border border-zinc-700/60">
                                  총 {items.length}개 카드 ({ageKeys.length}개 연령대)
                                </span>
                              </div>
                              <span className="text-xs text-zinc-500 font-mono">
                                STYLE_CODE: {styleCode}
                              </span>
                            </div>
                          </td>
                        </tr>

                        {/* 2. 나이대(ages)별로 줄을 바꾸어 상하 2단(텍스트 / 이미지) 렌더링 */}
                        {ageKeys.map((ageKey, ageIdx) => {
                          const ageItems = ageGroups[ageKey];

                          return (
                            <React.Fragment key={`${styleCode}-${ageKey}`}>
                              {/* 윗줄: CONCAT(${연령대} / ${성별}) 텍스트 및 edit icon 버튼 행 */}
                              <tr
                                className={`bg-zinc-900/40 border-b border-zinc-800/80 divide-x divide-zinc-800/60 ${
                                  ageIdx > 0 ? "border-t-4 border-t-zinc-900" : ""
                                }`}
                              >
                                {ageItems.map((item) => {
                                  const labelText = `${getAgeDisplayLabel(item.ages)} / ${item.gender || "—"}`;
                                  return (
                                    <td
                                      key={`label-${item.id}`}
                                      className="px-6 py-3.5 text-center font-bold text-sm sm:text-base text-zinc-200 tracking-wide bg-zinc-900/30"
                                      style={{ width: `${100 / ageItems.length}%` }}
                                    >
                                      <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-xl bg-zinc-800/90 border border-zinc-700/60 text-amber-300 font-mono text-sm sm:text-base shadow-sm">
                                        <span>{labelText}</span>
                                        <button
                                          type="button"
                                          onClick={() => handleTriggerFileSelect(item)}
                                          title={`${item.style_code} (${labelText}) 이미지 교체`}
                                          className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-amber-500/20 active:scale-95 transition-all cursor-pointer"
                                        >
                                          <EditIcon className="w-4 h-4 text-amber-400" />
                                        </button>
                                      </div>
                                    </td>
                                  );
                                })}
                                {Array.from({ length: maxCols - ageItems.length }).map((_, i) => (
                                  <td key={`empty-label-${i}`} className="bg-zinc-900/10" />
                                ))}
                              </tr>

                              {/* 아랫줄: 해당 imageUrl의 img 행 (너비 480px 적용: w-[480px]) */}
                              <tr className="divide-x divide-zinc-800/60 border-b border-zinc-800/60">
                                {ageItems.map((item) => {
                                  const imgUrl = item.imageUrl || item.imageurl;
                                  const labelText = `${getAgeDisplayLabel(item.ages)} / ${item.gender || "—"}`;

                                  return (
                                    <td
                                      key={`img-${item.id}`}
                                      className="p-6 sm:p-8 align-top text-center"
                                      style={{ width: `${100 / ageItems.length}%` }}
                                    >
                                      <div className="flex flex-col items-center gap-3.5">
                                        {/* 카드 이미지 컨테이너 (너비 480px: w-[480px]) */}
                                        <div className="relative group w-[480px] max-w-full aspect-[2/3] rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-800 shadow-xl transition-all hover:border-amber-400/80 hover:shadow-amber-400/20 hover:shadow-2xl">
                                          {imgUrl ? (
                                            <>
                                              {/* eslint-disable-next-line @next/next/no-img-element */}
                                              <img
                                                src={imgUrl}
                                                alt={`${styleCode} ${labelText}`}
                                                loading="lazy"
                                                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                                              />

                                              {/* 호버 시 오버레이 버튼들 */}
                                              <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-3 p-3 backdrop-blur-[2px]">
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    setSelectedImage({
                                                      url: imgUrl,
                                                      title: `${styleCode} (${labelText})`,
                                                    })
                                                  }
                                                  className="px-4 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 backdrop-blur-md transition-colors cursor-pointer"
                                                >
                                                  <MaximizeIcon className="w-4 h-4" />
                                                  <span>확대 보기</span>
                                                </button>

                                                <button
                                                  type="button"
                                                  onClick={() => handleTriggerFileSelect(item)}
                                                  className="px-4 py-2 rounded-xl bg-amber-500/80 hover:bg-amber-500 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 backdrop-blur-md transition-colors cursor-pointer"
                                                >
                                                  <EditIcon className="w-4 h-4" />
                                                  <span>이미지 교체</span>
                                                </button>

                                                <a
                                                  href={imgUrl}
                                                  target="_blank"
                                                  rel="noreferrer"
                                                  className="px-4 py-2 rounded-xl bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 text-xs sm:text-sm font-semibold flex items-center gap-2 backdrop-blur-md transition-colors"
                                                >
                                                  <ExternalLinkIcon className="w-4 h-4" />
                                                  <span>새 탭 열기</span>
                                                </a>
                                              </div>
                                            </>
                                          ) : (
                                            <div className="w-full h-full flex flex-col items-center justify-center p-4 text-zinc-600 gap-3">
                                              <ImageIcon className="w-10 h-10 stroke-[1.5]" />
                                              <span className="text-xs">이미지 없음</span>
                                              <button
                                                type="button"
                                                onClick={() => handleTriggerFileSelect(item)}
                                                className="px-3.5 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-semibold hover:bg-amber-500/30 transition-colors cursor-pointer flex items-center gap-1.5"
                                              >
                                                <EditIcon className="w-3.5 h-3.5" />
                                                <span>이미지 등록</span>
                                              </button>
                                            </div>
                                          )}
                                        </div>

                                        {/* 하단 URL 복사 및 메타정보 */}
                                        {imgUrl && (
                                          <div className="flex items-center gap-2 max-w-[480px] w-full justify-between px-3 py-1.5 bg-zinc-900/60 rounded-xl border border-zinc-800/80">
                                            <span
                                              title={imgUrl}
                                              className="text-xs text-zinc-400 font-mono truncate flex-1 text-left"
                                            >
                                              {imgUrl.split("/").pop()}
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() => handleCopyUrl(item.id, imgUrl)}
                                              title="이미지 URL 복사"
                                              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer flex-none"
                                            >
                                              {copiedId === item.id ? (
                                                <CheckIcon className="w-4 h-4 text-green-400" />
                                              ) : (
                                                <CopyIcon className="w-4 h-4" />
                                              )}
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    </td>
                                  );
                                })}
                                {Array.from({ length: maxCols - ageItems.length }).map((_, i) => (
                                  <td key={`empty-img-${i}`} className="bg-zinc-900/10" />
                                ))}
                              </tr>
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* 이미지 교체 확인 모달 (Replacement Confirmation Modal) - 모달 2배 크기(max-w-[1536px]), 이미지 2.4배(w-[576px]) */}
      {replaceModalData && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 sm:p-6 overflow-y-auto animate-fade-in"
          onClick={handleCloseReplaceModal}
        >
          <div
            className="relative max-w-[1536px] w-full max-h-[94vh] overflow-y-auto bg-[#121316] border border-zinc-700/80 rounded-3xl overflow-hidden shadow-2xl flex flex-col p-6 sm:p-10 gap-6 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 모달 상단 헤더 */}
            <div className="flex items-center justify-between border-b border-zinc-800 pb-5">
              <div className="flex items-center gap-3.5">
                <span className="p-2.5 rounded-2xl bg-orange-500/10 text-orange-400 border border-orange-500/20">
                  <EditIcon className="w-6 h-6" />
                </span>
                <div>
                  <h3 className="font-extrabold text-xl sm:text-2xl text-white">
                    스타일 카드 이미지 교체
                  </h3>
                  <p className="text-xs sm:text-sm text-zinc-400 font-mono mt-0.5">
                    대상: <strong className="text-amber-400">{replaceModalData.item.style_code}</strong> ({getAgeDisplayLabel(replaceModalData.item.ages)} / {replaceModalData.item.gender})
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isReplacing}
                onClick={handleCloseReplaceModal}
                className="p-2.5 rounded-full text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <CloseIcon className="w-6 h-6" />
              </button>
            </div>

            {/* 모달 바디: 좌우 2개로 나누고 왼쪽: 이전 이미지, 오른쪽: 새로운 이미지, 중앙: 주황색 원형 오른쪽 화살표 (2.4배 크기: w-[576px]) */}
            <div className="flex flex-col lg:flex-row items-center justify-center gap-6 sm:gap-10 py-2">
              {/* 왼쪽: 이전 이미지 (2.4배: w-[576px]) */}
              <div className="flex flex-col items-center gap-3 flex-1 w-full max-w-[576px]">
                <span className="text-sm sm:text-base font-bold text-zinc-300 bg-zinc-900 px-4 py-1.5 rounded-xl border border-zinc-700/80">
                  이전 이미지
                </span>
                <div className="relative w-full aspect-[2/3] rounded-3xl overflow-hidden bg-zinc-900 border-2 border-zinc-700 shadow-2xl">
                  {(replaceModalData.item.imageUrl || replaceModalData.item.imageurl) ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={replaceModalData.item.imageUrl || replaceModalData.item.imageurl || ""}
                      alt="이전 이미지"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-zinc-600 gap-3">
                      <ImageIcon className="w-12 h-12 opacity-40" />
                      <span className="text-sm">이미지 없음</span>
                    </div>
                  )}
                </div>
              </div>

              {/* 바디 좌우 중앙: 오른쪽 화살표 아이콘 (바탕 주황색, 원형, 글자색 흰색) */}
              <div className="flex items-center justify-center my-4 lg:my-0 flex-none">
                <div className="w-16 h-16 rounded-full bg-orange-500 text-white flex items-center justify-center shadow-2xl shadow-orange-500/40 ring-8 ring-orange-500/20">
                  <ArrowRightIcon className="w-8 h-8 stroke-[3]" />
                </div>
              </div>

              {/* 오른쪽: 새로운 이미지 (2.4배: w-[576px]) */}
              <div className="flex flex-col items-center gap-3 flex-1 w-full max-w-[576px]">
                <span className="text-sm sm:text-base font-bold text-orange-300 bg-orange-500/10 px-4 py-1.5 rounded-xl border border-orange-500/30">
                  새로운 이미지
                </span>
                <div className="relative w-full aspect-[2/3] rounded-3xl overflow-hidden bg-zinc-900 border-2 border-orange-500 shadow-2xl shadow-orange-500/20">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={replaceModalData.newPreviewUrl}
                    alt="새로운 이미지 미리보기"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute bottom-3 right-3 bg-black/80 backdrop-blur-sm px-3 py-1 rounded-lg text-xs text-zinc-300 font-mono border border-zinc-700/60">
                    {replaceModalData.file.name}
                  </div>
                </div>
              </div>
            </div>

            {/* 이미지 아래 한줄로 '교체하시겠습니까?' 문구 */}
            <div className="text-center flex flex-col items-center gap-1.5 pt-3">
              <p className="font-extrabold text-2xl sm:text-3xl text-white tracking-tight">
                교체하시겠습니까?
              </p>
              <p className="text-xs sm:text-sm text-zinc-400">
                확인을 누르면 스토리지에 새 이미지가 저장되고 데이터베이스의 카드 URL이 즉시 변경됩니다.
              </p>
            </div>

            {/* 모달 하단 버튼 액션 */}
            <div className="flex items-center justify-end gap-3.5 pt-4 border-t border-zinc-800">
              <button
                type="button"
                disabled={isReplacing}
                onClick={handleCloseReplaceModal}
                className="px-6 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm sm:text-base font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                취소
              </button>
              <button
                type="button"
                disabled={isReplacing}
                onClick={handleConfirmReplace}
                className="px-8 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm sm:text-base font-bold shadow-lg shadow-orange-500/30 transition-all active:scale-95 disabled:opacity-50 flex items-center gap-2 cursor-pointer"
              >
                {isReplacing ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>교체 중...</span>
                  </>
                ) : (
                  <>
                    <CheckIcon className="w-5 h-5 stroke-[2.5]" />
                    <span>확인 (교체하기)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 이미지 확대 모달 (LightBox Modal) */}
      {selectedImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in"
          onClick={() => setSelectedImage(null)}
        >
          <div
            className="relative max-w-xl w-full bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col items-center p-4 sm:p-6 gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 모달 헤더 */}
            <div className="flex items-center justify-between w-full border-b border-zinc-800 pb-3">
              <span className="font-bold text-base text-amber-400 font-mono">
                {selectedImage.title}
              </span>
              <button
                type="button"
                onClick={() => setSelectedImage(null)}
                className="p-1.5 rounded-full text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>

            {/* 확대 이미지 */}
            <div className="relative max-h-[75vh] w-auto aspect-[2/3] overflow-hidden rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center shadow-2xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={selectedImage.url}
                alt={selectedImage.title}
                className="max-h-[75vh] w-auto object-contain rounded-xl"
              />
            </div>

            {/* 모달 풋터 */}
            <div className="flex items-center justify-between w-full pt-2 text-xs text-zinc-400">
              <span className="truncate max-w-[320px] font-mono text-[11px]">
                {selectedImage.url}
              </span>
              <a
                href={selectedImage.url}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2 rounded-xl bg-amber-400 text-zinc-950 font-bold hover:bg-amber-300 transition-colors flex items-center gap-1.5"
              >
                <ExternalLinkIcon className="w-4 h-4" />
                <span>원본 다운로드</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* 기사용자 Style ID Card 일괄 변경 확인 모달 */}
      {updateModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 sm:p-6 overflow-y-auto animate-fade-in"
          onClick={() => !isUpdatingUsers && setUpdateModalOpen(false)}
        >
          <div
            className="relative max-w-xl w-full bg-[#121316] border border-zinc-700/80 rounded-3xl overflow-hidden shadow-2xl flex flex-col p-6 sm:p-8 gap-6 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 모달 상단 헤더 */}
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div className="flex items-center gap-3">
                <span className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  <RefreshIcon className="w-5 h-5" />
                </span>
                <h3 className="font-bold text-lg sm:text-xl text-white">
                  기사용자 Style ID Card 갱신
                </h3>
              </div>
              <button
                type="button"
                disabled={isUpdatingUsers}
                onClick={() => setUpdateModalOpen(false)}
                className="p-2 rounded-full text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>

            {/* 모달 본문 */}
            <div className="flex flex-col items-center gap-4 py-2">
              <div className="p-4 rounded-full bg-amber-500/10 text-amber-400 ring-8 ring-amber-500/10">
                <LayersIcon className="w-10 h-10" />
              </div>

              <p className="font-extrabold text-xl sm:text-2xl text-white tracking-tight text-center leading-snug">
                현재 대상 인원 총{" "}
                {isLoadingCount ? (
                  <span className="inline-block w-5 h-5 border-2 border-amber-400 border-t-transparent rounded-full animate-spin align-middle mx-1" />
                ) : (
                  <strong className="text-amber-400 font-mono text-2xl sm:text-3xl mx-1">
                    {targetUserCount !== null ? targetUserCount.toLocaleString() : "0"}명
                  </strong>
                )}
                의 Style ID card를 변경하시겠습니까?
              </p>

              <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 w-full flex flex-col gap-2 text-xs sm:text-sm text-zinc-300">
                <div className="flex items-center gap-1.5 text-amber-300 font-semibold text-xs">
                  <span>✦ 적용 안내</span>
                </div>
                <ul className="list-disc list-inside space-y-1 text-zinc-400 text-xs leading-relaxed">
                  <li>
                    <strong className="text-zinc-200">10대 / 20대 (10s, 20s, 25_below, 25s_below):</strong> 현재 등록된 10대(25세 미만) 이미지로 교체
                  </li>
                  <li>
                    <strong className="text-zinc-200">나머지 나이대 (30s, 40s, 50s_above):</strong> 현재 등록된 30대(25세 이상) 이미지로 교체
                  </li>
                  <li>
                    <strong className="text-zinc-200">기존 20s 사용자:</strong> 프로필 나이대를 <code className="text-amber-300 font-mono">25s_below</code>로 자동 갱신
                  </li>
                </ul>
              </div>
            </div>

            {/* 모달 하단 버튼 액션 */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
              <button
                type="button"
                disabled={isUpdatingUsers}
                onClick={() => setUpdateModalOpen(false)}
                className="px-5 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs sm:text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                취소
              </button>
              <button
                type="button"
                disabled={isUpdatingUsers || isLoadingCount}
                onClick={handleConfirmUpdateUserCards}
                className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-zinc-950 font-bold text-xs sm:text-sm shadow-lg shadow-amber-500/20 transition-all active:scale-95 disabled:opacity-50 flex items-center gap-2 cursor-pointer"
              >
                {isUpdatingUsers ? (
                  <>
                    <div className="w-4 h-4 border-2 border-zinc-950 border-t-transparent rounded-full animate-spin" />
                    <span>변경 진행 중...</span>
                  </>
                ) : (
                  <>
                    <CheckIcon className="w-4 h-4 stroke-[2.5]" />
                    <span>확인 (변경하기)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
