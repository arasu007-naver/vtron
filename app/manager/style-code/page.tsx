"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/manager/browser-supabase";
import type { Session } from "@/lib/manager/browser-supabase";
import { getStyleCodes, getStyleTemplates, deleteStyleTemplate, STYLE_CODE_TRANSLATED_FIELDS } from "@/lib/manager/style-api";
import StyleCodeFormModal from "@/components/manager/StyleCodeFormModal";
import StyleTemplateFormModal from "@/components/manager/StyleTemplateFormModal";
import NavBar from "@/components/manager/ManagerNav";
import TranslationBadge from "@/components/manager/TranslationBadge";
import { rowLocaleOf, translationCoverage } from "@/lib/stmx-core/i18n/localize";
import { DEFAULT_LOCALE } from "@/lib/stmx-core/i18n/config";
interface StyleCodeItem {
  style_code: string;
  name?: string;
  sub_title: string;
  definition: string;
  description: string;
  analysis: string;
  etc: any;
  created_at: string;
  written_by: string;
  /** 언어별 번역. 마이그레이션 전 DB 에는 없다. */
  translations?: unknown;
}

interface StyleTemplateItem {
  id: string;
  style_code: string;
  ages: string;
  gender: string;
  imageUrl: string;
  created_at: string;
  /** 카드 이미지의 언어. 칸이 없는 DB(마이그레이션 전)의 행에는 없다 — 한국어로 본다. */
  locale?: string | null;
}

export default function StyleCodePage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  // Database Data States
  const [styleCodes, setStyleCodes] = useState<StyleCodeItem[]>([]);
  const [selectedStyle, setSelectedStyle] = useState<StyleCodeItem | null>(null);
  const [templates, setTemplates] = useState<StyleTemplateItem[]>([]);

  // UI States
  const [loadingCodes, setLoadingCodes] = useState(false);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [fetchError, setFetchError] = useState("");

  // Modals Visibility States
  const [isCodeModalOpen, setIsCodeModalOpen] = useState(false);
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [styleToEdit, setStyleToEdit] = useState<StyleCodeItem | null>(null);

  // 로그인 세션과 관리자 여부(profiles.is_admin)를 확인한다. 관리자일 때만 목록을 불러온다.
  // 화면의 이 확인은 안내용이고, 실제 쓰기 차단은 /api/manager/style-codes 의 requireAdmin 이 한다.
  useEffect(() => {
    let isMounted = true;

    const applySession = async (next: Session | null) => {
      if (!isMounted) return;
      setSession(next);
      if (!next) {
        setIsAdmin(false);
        setCheckingAuth(false);
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", next.user.id)
        .maybeSingle();
      if (!isMounted) return;

      const admin = !!profile?.is_admin;
      setIsAdmin(admin);
      setCheckingAuth(false);
      if (admin) loadData();
    };

    supabase.auth.getSession().then(({ data: { session } }) => applySession(session));

    // 토큰 갱신(TOKEN_REFRESHED)마다 다시 조회하지 않도록 로그인·로그아웃만 따른다.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
        // 콜백 안에서 supabase 를 바로 부르면 auth 잠금에 걸릴 수 있어 다음 틱으로 미룬다.
        setTimeout(() => applySession(session), 0);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Fetch templates when selected style code changes
  useEffect(() => {
    if (selectedStyle) {
      loadTemplates();
    } else {
      setTemplates([]);
    }
  }, [selectedStyle]);

  // Load Style Codes Master
  const loadData = async () => {
    setLoadingCodes(true);
    setFetchError("");
    try {
      const data = await getStyleCodes();
      const typedData = data as unknown as StyleCodeItem[];
      setStyleCodes(typedData);

      if (typedData.length > 0) {
        setSelectedStyle((prev) => {
          if (prev) {
            const current = typedData.find((x) => x.style_code === prev.style_code);
            if (current) return current;
          }
          return typedData[0];
        });
      } else {
        setSelectedStyle(null);
      }
    } catch (err: any) {
      console.error("Failed to load style codes:", err);
      setFetchError("스타일 마스터 리스트를 불러오는데 실패했습니다.");
    } finally {
      setLoadingCodes(false);
    }
  };

  // Load Templates for Active Style Code
  const loadTemplates = async () => {
    if (!selectedStyle) return;
    setLoadingTemplates(true);
    try {
      const data = await getStyleTemplates(selectedStyle.style_code);
      setTemplates(data as unknown as StyleTemplateItem[]);
    } catch (err) {
      console.error("Failed to load style templates:", err);
    } finally {
      setLoadingTemplates(false);
    }
  };

  // Handle template deletion
  const handleDeleteTemplate = async (templateId: string) => {
    if (!confirm("해당 연령/성별 매칭 템플릿 이미지를 삭제하시겠습니까?")) return;
    try {
      await deleteStyleTemplate(templateId);
      await loadTemplates();
    } catch (err: any) {
      console.error("Failed to delete template:", err);
      alert(err.message || "템플릿 삭제 중 오류가 발생했습니다.");
    }
  };

  // Label Formatter for Audiences
  const getAudienceLabel = (ages: string, gender: string) => {
    let ageStr = "공통 (All Ages)";
    if (ages === "25_below" || ages === "25s_below") ageStr = "25세 미만";
    if (ages === "25_29" || ages === "25~29") ageStr = "25~29";
    if (ages === "30s") ageStr = "30대";
    if (ages === "40s") ageStr = "40대";
    if (ages === "50s_above") ageStr = "50대 이상";
    if (ages === "10s") ageStr = "10대";
    if (ages === "20s") ageStr = "20대";
    if (ages === "40s_above") ageStr = "40대 이상";

    let genderStr = "공용 (Unisex)";
    if (gender === "female") genderStr = "여성";
    if (gender === "male") genderStr = "남성";

    return `${ageStr} · ${genderStr}`;
  };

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
          <p className="text-zinc-400 text-sm">스타일 아이디를 조회하려면 로그인이 필요합니다.</p>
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

  if (!isAdmin) {
    return (
      <div className="flex-grow flex flex-col items-center justify-center bg-zinc-950 text-white min-h-[calc(100vh-64px)] px-6">
        <div className="max-w-md w-full text-center space-y-4">
          <h2 className="text-xl font-bold text-red-400">접근 권한이 없습니다.</h2>
          <p className="text-zinc-400 text-sm">이 페이지는 STMX 관리자 계정으로 로그인한 경우에만 사용할 수 있습니다.</p>
          <button
            onClick={() => router.push("/manager")}
            className="w-full h-11 rounded-lg font-bold text-xs bg-[#FAEA4C] text-[#121318] hover:bg-[#FAEA4C]/90 active:scale-95 transition-all cursor-pointer flex items-center justify-center"
          >
            관리자 홈으로 이동
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-grow bg-zinc-950 text-white p-6 min-h-[calc(100vh-64px)] flex flex-col">

      <NavBar />
      {/* Top Navigation Row */}
      <div className="w-full max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-zinc-800 gap-4 mb-8">
        <div>
          <h2 className="text-xl font-bold">스타일 관리 대시보드</h2>
          <p className="text-xs text-zinc-400 mt-1">STMX 16가지 마스터 스타일 메타데이터 및 카드 템플릿 관리</p>
        </div>

        {/* Right Side Actions: Count & Add Button */}
        <div className="flex items-center space-x-4 shrink-0 justify-end">
          <div className="text-zinc-500 text-xs">
            총 {styleCodes.length}개 스타일 유형
          </div>
          <button
            onClick={() => setIsCodeModalOpen(true)}
            className="h-11 px-5 rounded-xl font-bold text-xs bg-[#FAEA4C] text-[#121318] hover:bg-[#FAEA4C]/90 active:scale-95 transition-all cursor-pointer flex items-center space-x-1.5 shadow-lg"
          >
            <span>+</span>
            <span>새 스타일 등록</span>
          </button>
        </div>
      </div>

      {/* Navigation Button Group (Below Top Row with wrap support) */}
      <div className="w-full max-w-7xl mx-auto flex flex-wrap gap-2 mb-8">
        {styleCodes.length > 0 ? (
          styleCodes.map((item) => {
            const isActive = selectedStyle?.style_code === item.style_code;
            return (
              <button
                key={item.style_code}
                onClick={() => setSelectedStyle(item)}
                className={`h-11 px-5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${isActive
                  ? "bg-orange-500 text-black shadow-md scale-102"
                  : "bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800 hover:bg-zinc-800"
                  }`}
              >
                <span className="flex items-center gap-1.5">
                  {item.style_code}
                  <TranslationBadge
                    {...translationCoverage(item.translations, STYLE_CODE_TRANSLATED_FIELDS, "en")}
                  />
                </span>
              </button>
            );
          })
        ) : (
          <span className="text-xs text-zinc-500 font-medium pl-1">등록된 스타일이 없습니다.</span>
        )}
      </div>

      {/* Main View Area */}
      <div className="w-full max-w-7xl mx-auto flex-grow flex flex-col">
        {loadingCodes ? (
          <div className="flex-grow flex items-center justify-center py-20">
            <p className="text-sm text-zinc-400 animate-pulse">스타일 아이디 정보를 불러오는 중...</p>
          </div>
        ) : fetchError ? (
          <div className="flex-grow flex items-center justify-center py-20">
            <p className="text-sm text-red-400">{fetchError}</p>
          </div>
        ) : selectedStyle ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
            {/* Left Column: Style Metadata Fields */}
            <div className="space-y-6">
              {/* Header Title Section */}
              <div className="bg-zinc-900/30 p-6 rounded-2xl border border-zinc-800/30 flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center space-x-3 mb-2">
                    <span className="bg-[#FAEA4C] text-[#121318] text-xs font-black px-2.5 py-1 rounded-md">
                      {selectedStyle.style_code}
                    </span>
                    <h3 className="text-xl font-bold">{selectedStyle.name || selectedStyle.style_code} </h3>
                  </div>
                  {selectedStyle.sub_title ? (
                    <p className="text-sm text-zinc-400 italic">" {selectedStyle.sub_title} "</p>
                  ) : null}
                </div>
                {/* Edit Button */}
                <button
                  onClick={() => {
                    setStyleToEdit(selectedStyle);
                    setIsCodeModalOpen(true);
                  }}
                  className="h-9 px-4 rounded-xl font-bold text-xs bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-700 hover:bg-zinc-700 active:scale-95 transition-all cursor-pointer flex items-center space-x-1 shadow-md shrink-0"
                >
                  <span>✏️</span>
                  <span>수정</span>
                </button>
              </div>

              {/* Text Fields */}
              <div className="space-y-4">
                {/* Definition */}
                {selectedStyle.definition ? (
                  <div className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-6 shadow-md">
                    <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-3">유형 정의 (Definition)</h4>
                    <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-line">{selectedStyle.definition}</p>
                  </div>
                ) : null}

                {/* Description */}
                {selectedStyle.description ? (
                  <div className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-6 shadow-md">
                    <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-3">특성 분석 (Description)</h4>
                    <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-line">{selectedStyle.description}</p>
                  </div>
                ) : null}

                {/* Analysis */}
                {selectedStyle.analysis ? (
                  <div className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-6 shadow-md">
                    <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-3">패션 성향 분석 (Analysis)</h4>
                    <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-line">{selectedStyle.analysis}</p>
                  </div>
                ) : null}

                {/* ETC JSON */}
                {selectedStyle.etc && Object.keys(selectedStyle.etc).length > 0 ? (
                  <div className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl p-6 shadow-md">
                    <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-3">확장 정보 (ETC JSON)</h4>
                    <pre className="text-xs text-emerald-400 bg-zinc-950 p-4 rounded-xl overflow-x-auto font-mono">
                      {JSON.stringify(selectedStyle.etc, null, 2)}
                    </pre>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Right Column: Audience Image Templates Grid */}
            <div className="space-y-6">
              {/* Header Box */}
              <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
                <div>
                  <h3 className="text-lg font-bold">카드 이미지 템플릿</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">연령대 및 성별 맞춤형 디자인 이미지</p>
                </div>
                {/* Add Template Button */}
                <button
                  onClick={() => setIsTemplateModalOpen(true)}
                  className="h-9 px-4 rounded-xl font-bold text-xs bg-zinc-100 text-zinc-950 hover:bg-zinc-200 active:scale-95 transition-all cursor-pointer flex items-center space-x-1.5 shadow-md"
                >
                  <span>+</span>
                  <span>템플릿 추가</span>
                </button>
              </div>

              {/* Templates View */}
              {loadingTemplates ? (
                <div className="py-20 text-center">
                  <p className="text-sm text-zinc-400 animate-pulse">템플릿 리스트를 로드 중...</p>
                </div>
              ) : templates.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {templates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="bg-zinc-900/50 border border-zinc-800/80 rounded-2xl overflow-hidden shadow-lg flex flex-col group relative"
                    >
                      {/* Image Box */}
                      <div className="aspect-[4/3] w-full bg-zinc-950 relative overflow-hidden flex items-center justify-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={tpl.imageUrl}
                          alt="Template Layout"
                          className="absolute inset-0 w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
                        />
                        {/* Delete Button on Hover */}
                        <button
                          onClick={() => handleDeleteTemplate(tpl.id)}
                          className="absolute top-3 right-3 w-8 h-8 rounded-full bg-red-900/90 text-white flex items-center justify-center hover:bg-red-800 active:scale-90 transition-all cursor-pointer shadow-md opacity-0 group-hover:opacity-100"
                          title="템플릿 매칭 삭제"
                        >
                          ✕
                        </button>
                      </div>

                      {/* Info bar */}
                      <div className="p-4 flex items-center justify-between border-t border-zinc-800/60 bg-zinc-900/80">
                        <span className="text-xs font-bold text-zinc-200">
                          {getAudienceLabel(tpl.ages, tpl.gender)}
                          {rowLocaleOf(tpl) !== DEFAULT_LOCALE && (
                            <span className="ml-2 rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-black uppercase text-sky-300">
                              {rowLocaleOf(tpl)}
                            </span>
                          )}
                        </span>
                        <button
                          onClick={() => handleDeleteTemplate(tpl.id)}
                          className="text-[10px] text-red-400 hover:text-red-300 font-semibold sm:hidden transition-colors"
                        >
                          삭제
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-zinc-900/20 border border-zinc-800/60 border-dashed rounded-2xl py-24 text-center space-y-4 flex flex-col items-center justify-center">
                  <span className="text-4xl text-zinc-700">🖼️</span>
                  <h4 className="text-sm font-bold text-zinc-400">등록된 이미지 템플릿이 없습니다.</h4>
                  <p className="text-xs text-zinc-500 max-w-xs leading-relaxed">
                    상단의 "템플릿 추가" 버튼을 통해 연령/성별 매치 조건에 맞는 카드 이미지를 업로드해 주세요.
                  </p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-grow flex flex-col items-center justify-center py-20 text-center space-y-4">
            <span className="text-5xl">📁</span>
            <h3 className="text-lg font-bold text-zinc-400">조회할 스타일 아이디가 없습니다.</h3>
            <p className="text-sm text-zinc-500 max-w-sm">
              상단의 "+ 새 스타일 등록" 버튼을 클릭하여 첫 번째 스타일 마스터를 시스템에 등록해 주세요.
            </p>
          </div>
        )}
      </div>

      {/* Modal 1: Master Style Code registration form */}
      <StyleCodeFormModal
        isOpen={isCodeModalOpen}
        onClose={() => {
          setIsCodeModalOpen(false);
          setStyleToEdit(null);
        }}
        onSuccess={loadData}
        styleToEdit={styleToEdit}
      />

      {/* Modal 2: Style Template image upload & mapping form */}
      <StyleTemplateFormModal
        isOpen={isTemplateModalOpen}
        onClose={() => setIsTemplateModalOpen(false)}
        onSuccess={loadTemplates}
        defaultStyleCode={selectedStyle?.style_code}
        styleCodes={styleCodes.map((x) => x.style_code)}
      />
    </div>
  );
}
