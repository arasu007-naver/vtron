"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/manager/browser-supabase";
import type { Session } from "@/lib/manager/browser-supabase";
import NavBar from "@/components/manager/ManagerNav";
import { fetchAllPolicies } from "@/lib/manager/policies";
import { POLICY_TABLES, POLICY_TYPES, type PolicyType } from "@/lib/stmx-core/api/policy";
import { DEFAULT_EXTRA_POLICIES } from "@/lib/stmx-core/api/policy-defaults";
import { TRANSLATED_LOCALES, type Locale } from "@/lib/stmx-core/i18n/config";

/**
 * 약관은 언어마다 따로 쓰는 문서(행)다. 시행일·법무 검토도 언어마다 따로다(docs/db-i18n-design.md 1.4).
 * 이 화면은 고른 언어의 행만 보여 주고 저장한다.
 */
const POLICY_LOCALES: readonly Locale[] = ["ko", ...TRANSLATED_LOCALES];
const POLICY_LOCALE_LABELS: Record<Locale, string> = { ko: "한국어", en: "English", ja: "日本語", zh: "中文" };

// Define the policy structure
interface PolicyData {
  id: PolicyType;
  title: string;
  content: string;
  effective_date: string;
}

// Default hardcoded content as fallback/templates (with empty effective_date)
const DEFAULT_POLICIES: Record<PolicyType, PolicyData> = {
  terms: {
    id: "terms",
    title: "STMX 서비스 이용약관",
    content: `제 1 조 (목적)
이 약관은 RSK Company(이하 "회사")가 제공하는 STMX 모바일 웹 및 관련 제반 서비스(이하 "서비스")의 이용과 관련하여 회사와 회원과의 권리, 의무 및 책임사항, 기타 필요한 사항을 규정함을 목적으로 합니다.

제 2 조 (용어의 정의)
1. "서비스"라 함은 단말기(PC, 휴대형 단말기 등의 각종 유무선 장치를 포함)와 상관없이 회원이 이용할 수 있는 STMX 서비스를 의미합니다.
2. "회원"이라 함은 회사의 "서비스"에 접속하여 이 약관에 따라 회사와 이용계약을 체결하고 회사가 제공하는 "서비스"를 이용하는 고객을 말합니다.
3. "아이디(ID)"라 함은 "회원"의 식별과 "서비스" 이용을 위하여 "회원"이 정하고 "회사"가 승인하는 이메일 주소를 의미합니다.

제 3 조 (약관의 게시와 개정)
1. "회사"는 이 약관의 내용을 "회원"이 쉽게 알 수 있도록 서비스 화면에 게시합니다.
2. "회사"는 필요한 경우 관련 법령을 위배하지 않는 범위에서 이 약관을 개정할 수 있습니다. 회사가 약관을 개정할 경우에는 적용일자 및 개정사유를 명시하여 적용일자 7일 이전부터 공지합니다.

제 4 조 (이용계약의 체결)
이용계약은 "회원"이 되고자 하는 자(이하 "가입신청자")가 약관의 내용에 대하여 동의를 하고 회원가입 신청을 한 후 "회사"가 이러한 신청에 대하여 승낙함으로써 체결됩니다.`,
    effective_date: "",
  },
  privacy: {
    id: "privacy",
    title: "개인정보 처리방침",
    content: `RSK Company(이하 "회사")는 관련 법령에 따라 회원의 개인정보를 보호하고 이와 관련한 고충을 신속하고 원활하게 처리할 수 있도록 다음과 같이 개인정보 처리방침을 수립·공개합니다.

제 1 조 (개인정보의 처리 목적)
회사는 다음의 목적을 위하여 개인정보를 처리합니다. 처리하고 있는 개인정보는 다음의 목적 이외의 용도로는 이용되지 않으며, 이용 목적이 변경되는 경우에는 관련 법령에 따라 별도의 동의를 받는 등 필요한 조치를 이행할 예정입니다.
1. 회원 가입 및 관리: 회원 가입의사 확인, 회원제 서비스 제공에 따른 본인 식별·인증, 회원자격 유지·관리, 서비스 부정이용 방지
2. 서비스 제공: 신규 서비스 개발, 맞춤 서비스 제공, 서비스 이용에 따른 인공지능 스타일 진단 결과 제공

제 2 조 (처리하는 개인정보의 항목)
회사는 서비스 제공을 위해 필요한 최소한의 범위 내에서 다음과 같이 개인정보를 수집하고 있습니다.
1. 회원가입 시 수집항목: 이메일 주소, 비밀번호, 닉네임, 성별, 연령대
2. 서비스 이용과정에서 생성되는 항목: 서비스 이용 기록, 접속 로그, 쿠키, IP 주소, 스타일 진단용 사진 데이터

제 3 조 (개인정보의 보유 및 이용기간)
회사는 회원탈퇴 시까지 또는 서비스 종료 시까지 개인정보를 보유하며, 목적 달성 시 즉시 파기합니다. 단, 관계법령의 규정에 의하여 보존할 필요가 있는 경우 법령이 정한 기간 동안 보존합니다.`,
    effective_date: "",
  },
  consent: {
    id: "consent",
    title: "개인정보 수집 및 이용 동의서",
    content: `STMX 서비스 제공을 위하여 다음과 같이 개인정보를 수집 및 이용하고자 합니다. 내용을 자세히 읽으신 후 동의 여부를 결정해 주시기 바랍니다.

1. 수집하는 개인정보 항목
- 필수 항목: 이메일 주소, 닉네임, 성별, 연령대, 스타일 이미지 데이터
- 선택 항목: 프로필 사진

2. 개인정보의 수집 및 이용 목적
- STMX 스타일 진단 서비스 제공 및 커스텀 프로필 템플릿 생성
- 회원 식별 및 가입 의사 확인, 고객 문의 대응

3. 개인정보의 보유 및 이용 기간
- 회원 탈퇴 시까지 또는 수집 목적이 달성된 때 즉시 파기 (단, 법령에 따른 보존 의무가 있는 경우는 해당 법령 준수)

동의를 거부할 권리가 있으나, 필수 항목 수집에 동의하지 않으실 경우 STMX 서비스 이용이 제한될 수 있습니다.`,
    effective_date: "",
  },
  marketing: { id: "marketing", ...DEFAULT_EXTRA_POLICIES.marketing, effective_date: "" },
  thirdParty: { id: "thirdParty", ...DEFAULT_EXTRA_POLICIES.thirdParty, effective_date: "" },
};

const POLICY_LABELS: Record<PolicyType, string> = {
  terms: "이용약관",
  privacy: "개인정보 처리방침",
  consent: "동의서",
  marketing: "마케팅 동의",
  thirdParty: "제3자 제공",
};

export default function PolicyManagerPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  // States
  const [selectedType, setSelectedType] = useState<PolicyType>("terms");
  const [policyLocale, setPolicyLocale] = useState<Locale>("ko");
  // 표에 `locale` 컬럼이 있는지. 마이그레이션 전 DB 면 false — 그때는 예전 방식(시행일만 유일)으로 저장한다.
  const [hasLocaleColumn, setHasLocaleColumn] = useState(true);

  /**
   * 행이 없을 때 편집기에 띄울 내용. 한국어는 기본 문구를, 다른 언어는 빈 문서를 띄운다 —
   * 한국어 기본 문구를 그대로 저장해 영문판으로 내보내는 일을 막는다.
   */
  const templateFor = (type: PolicyType, lang: Locale = policyLocale): PolicyData =>
    lang === "ko" ? DEFAULT_POLICIES[type] : { ...DEFAULT_POLICIES[type], title: "", content: "", effective_date: "" };
  
  // Database stores holding all rows for each category
  const [dbPolicies, setDbPolicies] = useState<Record<PolicyType, PolicyData[]>>(
    () => Object.fromEntries(POLICY_TYPES.map((type) => [type, []])) as unknown as Record<PolicyType, PolicyData[]>
  );

  // Current active policy loaded in editor
  const [currentPolicy, setCurrentPolicy] = useState<PolicyData>(DEFAULT_POLICIES.terms);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  // Get local today string in YYYY-MM-DD format
  const getTodayString = () => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  // Check auth session
  useEffect(() => {
    let isMounted = true;

    const checkUser = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!isMounted) return;

      if (!session) {
        setSession(null);
        setIsAdmin(false);
        setCheckingAuth(false);
        return;
      }

      setSession(session);

      // Verify if user is admin
      const { data: profile } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", session.user.id)
        .maybeSingle();

      if (isMounted) {
        const adminStatus = profile?.is_admin || false;
        setIsAdmin(adminStatus);
        setCheckingAuth(false);
        if (adminStatus) {
          loadPolicies();
        }
      }
    };

    checkUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (isMounted) {
        setSession(newSession);
        if (!newSession) {
          setIsAdmin(false);
        }
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Fetch all policy rows from individual tables
  const loadPolicies = async (targetType?: PolicyType, targetLocale?: Locale) => {
    setLoading(true);
    const lang = targetLocale ?? policyLocale;
    try {
      // Query individual tables in parallel using the API module.
      // 고른 언어의 행만 읽는다. 없을 때 한국어 행으로 대신 채우지 않는다(fallback: false).
      const data = await fetchAllPolicies(lang, { fallback: false });

      const anyRow = POLICY_TYPES.flatMap((type) => data[type])[0];
      if (anyRow) setHasLocaleColumn("locale" in anyRow);

      const loaded = Object.fromEntries(
        POLICY_TYPES.map((type) => [
          type,
          data[type].map((p) => ({ id: type, title: p.title, content: p.content, effective_date: p.effective_date })),
        ])
      ) as Record<PolicyType, PolicyData[]>;

      setDbPolicies(loaded);

      // Set the active policy to render
      const activeType = targetType || selectedType;
      const activeList = loaded[activeType];
      if (activeList.length > 0) {
        const match = activeList.find(p => p.effective_date === currentPolicy.effective_date);
        const nextPolicy = match || activeList[0];
        setCurrentPolicy(nextPolicy);
      } else {
        // Fallback to default template when table is empty
        setCurrentPolicy(templateFor(activeType, lang));
      }
    } catch (err) {
      console.warn("Failed to load from Supabase tables, falling back to LocalStorage:", err);
      loadFromLocalStorage(targetType);
    } finally {
      setLoading(false);
    }
  };

  const loadFromLocalStorage = (targetType?: PolicyType) => {
    try {
      const saved = localStorage.getItem("stmx_policies");
      if (saved) {
        const parsed = JSON.parse(saved);
        const loaded = Object.fromEntries(
          POLICY_TYPES.map((type) => [type, parsed[type] ? [parsed[type]] : []])
        ) as Record<PolicyType, PolicyData[]>;
        setDbPolicies(loaded);

        const activeType = targetType || selectedType;
        const activeList = loaded[activeType];
        if (activeList.length > 0) {
          const nextPolicy = activeList[0];
          setCurrentPolicy(nextPolicy);
        } else {
          setCurrentPolicy(DEFAULT_POLICIES[activeType]);
        }
      } else {
        const activeType = targetType || selectedType;
        setCurrentPolicy(DEFAULT_POLICIES[activeType]);
      }
    } catch (err) {
      console.error("LocalStorage load error:", err);
    }
  };

  // Sync editor policy when active tab switches
  const handleTypeSelect = (type: PolicyType) => {
    setSelectedType(type);
    const activeList = dbPolicies[type];
    if (activeList.length > 0) {
      setCurrentPolicy(activeList[0]);
    } else {
      setCurrentPolicy(templateFor(type));
    }
  };

  // 언어를 바꾸면 그 언어의 행을 다시 읽는다.
  const handleLocaleSelect = (lang: Locale) => {
    if (lang === policyLocale) return;
    setPolicyLocale(lang);
    loadPolicies(selectedType, lang);
  };

  // Load selected row version into the editor
  const handleVersionSelect = (policyRow: PolicyData) => {
    setCurrentPolicy(policyRow);
  };

  const handleTextChange = (field: "title" | "content" | "effective_date", value: string) => {
    setCurrentPolicy((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  // Save changes to the specific table
  const handleSave = async () => {
    setSaving(true);
    setStatusMessage(null);
    const tableName = POLICY_TABLES[selectedType];

    try {
      if (!currentPolicy.effective_date) {
        throw new Error("시행일(effective_date)을 설정해야 합니다.");
      }
      if (!currentPolicy.content) {
        throw new Error("본문 내용을 입력해야 합니다.");
      }

      if (!hasLocaleColumn && policyLocale !== "ko") {
        throw new Error("DB 에 약관 언어(locale) 컬럼이 아직 없습니다. 다국어 마이그레이션을 먼저 적용해 주세요.");
      }

      // Upsert based on the (locale, effective_date) conflict.
      // 유일 제약은 (locale, effective_date) 다(supabase/migrations/20261106000000_db_i18n.sql).
      // 마이그레이션 전 DB 는 예전처럼 시행일만으로 겹침을 판단한다.
      const { error } = await supabase
        .from(tableName)
        .upsert(
          {
            title: currentPolicy.title,
            content: currentPolicy.content,
            effective_date: currentPolicy.effective_date,
            ...(hasLocaleColumn ? { locale: policyLocale } : {}),
            updated_at: new Date().toISOString(),
            written_by: session?.user.id,
          },
          { onConflict: hasLocaleColumn ? "locale,effective_date" : "effective_date" }
        );

      if (error) throw error;

      setStatusMessage({ text: "데이터베이스에 성공적으로 저장되었습니다.", type: "success" });
      
      // Reload all versions to refresh the list and current selections
      await loadPolicies(selectedType);
    } catch (err: any) {
      try {
        // Sync local storage
        const updatedList = [...dbPolicies[selectedType]];
        const idx = updatedList.findIndex(p => p.effective_date === currentPolicy.effective_date);
        if (idx >= 0) {
          updatedList[idx] = currentPolicy;
        } else {
          updatedList.unshift(currentPolicy);
        }
        const newDb = { ...dbPolicies, [selectedType]: updatedList };
        localStorage.setItem(
          "stmx_policies",
          JSON.stringify(Object.fromEntries(POLICY_TYPES.map((type) => [type, newDb[type][0]])))
        );
        
        setDbPolicies(newDb);
        setStatusMessage({
          text: `로컬 저장소에 저장되었습니다. (DB 오류: ${err.message || "연결 안 됨"})`,
          type: "success",
        });
      } catch (lsErr) {
        setStatusMessage({ text: "저장에 실패하였습니다.", type: "error" });
      }
    } finally {
      setSaving(false);
      setTimeout(() => setStatusMessage(null), 3000);
    }
  };

  // Smart reset/new version action: keeps content if populated, loads template if empty
  const handleNewVersionClick = () => {
    if (confirm("작성 중인 내용을 유지한 채 시행일자만 초기화하여 새 버전으로 등록하시겠습니까? (내용이 없으면 기본 템플릿이 로드됩니다.)")) {
      setCurrentPolicy((prev) => {
        const hasContent = prev.content && prev.content.trim().length > 0;
        return {
          ...prev,
          effective_date: "", // Reset date picker to empty
          title: prev.title || templateFor(selectedType).title,
          content: hasContent ? prev.content : templateFor(selectedType).content
        };
      });
    }
  };

  if (checkingAuth) {
    return (
      <div className="flex-grow flex items-center justify-center bg-zinc-950 text-white min-h-[calc(100vh-64px)]">
        <p className="text-zinc-400 text-sm font-medium animate-pulse">인증 세션 확인 중...</p>
      </div>
    );
  }

  if (!session || !isAdmin) {
    return (
      <div className="flex-grow flex flex-col items-center justify-center bg-zinc-950 text-white min-h-[calc(100vh-64px)] px-6">
        <div className="max-w-md w-full text-center space-y-4">
          <h2 className="text-xl font-bold text-red-400">접근 권한이 없습니다.</h2>
          <p className="text-zinc-400 text-sm">관리자 계정만 약관 관리가 가능합니다.</p>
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

  const activeVersions = dbPolicies[selectedType];
  const todayStr = getTodayString();

  // Check if current loaded policy is an already saved historical record
  const isSavedVersion = activeVersions.some(
    (p) => p.effective_date === currentPolicy.effective_date && p.effective_date !== ""
  );

  // Locked as read-only if it is a saved version AND the effective date is in the past
  const isPastVersion = isSavedVersion && currentPolicy.effective_date < todayStr;
  
  // Is this a saved version set for today or the future? If yes, it is editable and can be updated
  const isFutureOrTodaySaved = isSavedVersion && currentPolicy.effective_date >= todayStr;

  return (
    <div className="flex-grow bg-zinc-950 text-white p-6 min-h-[calc(100vh-64px)] flex flex-col">
      <NavBar />

      <div className="w-full max-w-7xl mx-auto flex-grow flex flex-col mt-6">
        {/* Top Header & Navigation Group Area */}
        <div className="flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-zinc-800 gap-4">
          <div>
            <h2 className="text-xl font-bold">약관 및 동의서 관리</h2>
            <p className="text-xs text-zinc-400 mt-1">이용약관, 개인정보보호정책, 동의서, 마케팅 동의, 제3자 제공 동의를 각각의 테이블에서 관리합니다.</p>
          </div>

          {/* Custom Orange Radio Buttons Group (Right) */}
          <div className="flex items-center bg-zinc-900/50 p-1.5 rounded-full border border-zinc-800 shrink-0">
            <div className="flex items-center space-x-1.5">
              {POLICY_TYPES.map((type) => {
                const label = POLICY_LABELS[type];
                const isChecked = selectedType === type;

                return (
                  <label
                    key={type}
                    className={`relative flex items-center justify-center px-4 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 cursor-pointer select-none border border-orange-500 ${
                      isChecked
                        ? "bg-orange-500 text-white shadow-md shadow-orange-500/20"
                        : "bg-transparent text-orange-500 hover:bg-orange-500/10"
                    }`}
                  >
                    <input
                      type="radio"
                      name="policy_type"
                      checked={isChecked}
                      onChange={() => handleTypeSelect(type)}
                      className="sr-only"
                    />
                    {label}
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        {/* 문서 언어 — 언어마다 따로 쓰는 문서다 */}
        <div className="w-full pt-4 flex items-center gap-3">
          <span className="text-[11px] font-bold text-zinc-400 tracking-wide">문서 언어:</span>
          <div className="flex items-center gap-2">
            {POLICY_LOCALES.map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => handleLocaleSelect(lang)}
                disabled={loading || saving}
                className={`px-3 py-1 rounded-full text-xs font-semibold border border-orange-500 transition-all cursor-pointer disabled:opacity-50 ${
                  policyLocale === lang ? "bg-orange-500 text-white" : "bg-transparent text-orange-500 hover:bg-orange-500/10"
                }`}
              >
                {POLICY_LOCALE_LABELS[lang]}
              </button>
            ))}
          </div>
          {policyLocale !== "ko" ? (
            <span className="text-[11px] text-zinc-500">
              이 언어판이 없으면 사용자 화면에는 한국어판이 나갑니다. 시행일은 언어마다 따로 정합니다.
            </span>
          ) : null}
        </div>

        {/* Dynamic Orange-Border Version Toggle Bar */}
        <div className="w-full py-4 flex flex-col sm:flex-row sm:items-center gap-3 border-b border-zinc-800/60 mb-6">
          <span className="text-[11px] font-bold text-zinc-400 tracking-wide">등록된 버전 목록 (시행일):</span>
          <div className="flex flex-wrap items-center gap-2">
            {activeVersions.length > 0 ? (
              activeVersions.map((p) => {
                const isActive = currentPolicy.effective_date === p.effective_date;
                return (
                  <button
                    key={p.effective_date}
                    type="button"
                    onClick={() => handleVersionSelect(p)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold transition-all select-none border border-orange-500 cursor-pointer ${
                      isActive
                        ? "bg-orange-500 text-white shadow-md shadow-orange-500/20"
                        : "bg-transparent text-orange-500 hover:bg-orange-500/10"
                    }`}
                  >
                    {p.effective_date}
                  </button>
                );
              })
            ) : (
              <span className="text-xs text-zinc-500 italic">등록된 이력이 없습니다.</span>
            )}
          </div>
        </div>

        {/* Effective Date Input Control Bar (Under top header) */}
        <div className="w-full flex items-center justify-between bg-zinc-900/20 border border-zinc-800/80 rounded-2xl p-4 mb-6">
          <div className="flex items-center space-x-3">
            <span className="text-xs font-bold text-zinc-400">시행일 설정:</span>
            <input
              type="date"
              value={currentPolicy.effective_date}
              min={todayStr} // Restrict selection to today and future
              disabled={isSavedVersion} // Lock the date once it is saved in the database
              onChange={(e) => handleTextChange("effective_date", e.target.value)}
              className="bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2 text-xs text-white focus:border-orange-500 focus:outline-none transition-colors disabled:opacity-55 disabled:cursor-not-allowed"
            />
          </div>
          {isPastVersion && (
            <span className="text-[10px] text-zinc-400 font-bold">
              🔒 읽기 전용 (과거 시행 버전)
            </span>
          )}
          {isFutureOrTodaySaved && (
            <span className="text-[10px] text-orange-500 font-bold animate-pulse">
              ✏️ 수정 모드 활성화 (오늘/미래 버전)
            </span>
          )}
        </div>

        {/* Status Notification Popups */}
        {statusMessage && (
          <div
            className={`w-full p-4 mb-6 rounded-xl border text-xs font-medium transition-all ${
              statusMessage.type === "success"
                ? "bg-emerald-950/20 border-emerald-800 text-emerald-400"
                : "bg-rose-950/20 border-rose-800 text-rose-400"
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        {/* Loading Overlay */}
        {loading ? (
          <div className="flex-grow flex items-center justify-center py-20">
            <p className="text-sm text-zinc-400 animate-pulse">약관 데이터를 조회하고 있습니다...</p>
          </div>
        ) : (
          /* Editor Work Area Container */
          <div className="flex flex-col gap-6 flex-grow">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 flex-grow min-h-[500px]">
              {/* Left side: Editor */}
              <div className="flex flex-col bg-zinc-900/30 border border-zinc-800/80 rounded-2xl p-6 shadow-lg">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">에디터 (수정)</h3>
                  {isPastVersion && (
                    <span className="text-[10px] text-red-400 font-bold animate-pulse">
                      수정 불가 (이미 경과된 과거 약관)
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-4 flex-grow">
                  <div>
                    <label className="text-[11px] font-bold text-zinc-400 block mb-1.5">제목</label>
                    <input
                      type="text"
                      value={currentPolicy.title}
                      disabled={isPastVersion}
                      onChange={(e) => handleTextChange("title", e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none transition-colors text-white disabled:opacity-55 disabled:cursor-not-allowed"
                      placeholder="약관 제목을 입력해 주세요"
                    />
                  </div>

                  <div className="flex-grow flex flex-col">
                    <label className="text-[11px] font-bold text-zinc-400 block mb-1.5">내용 (마크다운 및 텍스트 줄바꿈 지원)</label>
                    <textarea
                      value={currentPolicy.content}
                      disabled={isPastVersion}
                      onChange={(e) => handleTextChange("content", e.target.value)}
                      className="w-full flex-grow bg-zinc-950 border border-zinc-800 rounded-xl p-4 text-xs font-mono leading-6 focus:border-orange-500 focus:outline-none transition-colors text-zinc-300 resize-none min-h-[380px] disabled:opacity-55 disabled:cursor-not-allowed"
                      placeholder="약관 본문 내용을 입력해 주세요"
                    />
                  </div>
                </div>
              </div>

              {/* Right side: Preview */}
              <div className="flex flex-col bg-zinc-900/10 border border-zinc-800/80 rounded-2xl p-6 shadow-lg">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-4">실시간 미리보기</h3>

                <div className="flex-grow bg-zinc-950/60 border border-zinc-800/50 rounded-xl p-6 overflow-y-auto max-h-[550px]">
                  <div className="max-w-none">
                    <h1 className="text-base font-extrabold text-white pb-3 border-b border-zinc-800 mb-4">
                      {currentPolicy.title || "제목 없음"}
                    </h1>
                    {currentPolicy.effective_date && (
                      <p className="text-[10px] text-zinc-500 mb-4">
                        시행일: {currentPolicy.effective_date}
                      </p>
                    )}
                    <div className="text-xs text-zinc-300/90 leading-6 whitespace-pre-wrap font-sans">
                      {currentPolicy.content || "본문 내용이 없습니다."}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Actions Bar */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-zinc-800/40">
              <button
                type="button"
                onClick={handleNewVersionClick}
                className="px-4 h-10 rounded-lg border border-zinc-800 bg-zinc-900 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 hover:text-white transition-all active:scale-95 cursor-pointer"
              >
                새 버전 작성
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving || loading || isPastVersion}
                className="px-6 h-10 rounded-lg bg-[#FAEA4C] text-[#121318] text-xs font-black hover:bg-[#FAEA4C]/90 transition-all active:scale-95 disabled:opacity-50 disabled:pointer-events-none cursor-pointer flex items-center justify-center gap-1.5"
              >
                {saving ? (
                  <span className="w-3.5 h-3.5 border-2 border-[#121318] border-t-transparent rounded-full animate-spin" />
                ) : null}
                {isFutureOrTodaySaved ? "수정하기" : "저장하기"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
