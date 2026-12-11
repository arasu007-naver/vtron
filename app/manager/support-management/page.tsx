"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/manager/browser-supabase";
import NavBar from "@/components/manager/ManagerNav";
import NoticeFormModal from "@/components/manager/NoticeFormModal";
import InquiryReplyFormModal from "@/components/manager/InquiryReplyFormModal";
import FAQFormModal from "@/components/manager/FAQFormModal";

interface Notice {
  id: string;
  category: string;
  title: string;
  content: string;
  is_pinned: boolean;
  created_at: string;
  translations?: unknown;
}

interface Inquiry {
  id: string;
  user_id: string;
  category: string;
  title: string;
  content: string;
  answer: string | null;
  is_answered: boolean;
  faq_extracted: boolean;
  created_at: string;
}

interface FAQ {
  id: string;
  category: string;
  question: string;
  answer: string;
  is_active: boolean;
  translations?: unknown;
}

const CATEGORY_MAP: Record<string, string> = {
  notice: "알림",
  maintenance: "서비스 점검",
  update: "업데이트",
  account: "계정",
  style: "스타일 점검",
  credit: "Credit",
  community: "Community",
  system: "오류 및 시스템",
  other: "기타",
};

const ITEMS_PER_PAGE = 5;

export default function SupportManagementPage() {
  const router = useRouter();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [activeTab, setActiveTab] = useState<"notice" | "inquiry" | "faq">("notice");

  // Data lists & page counts
  const [notices, setNotices] = useState<Notice[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [faqs, setFaqs] = useState<FAQ[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(false);

  // Modal Visibility
  const [noticeModalVisible, setNoticeModalVisible] = useState(false);
  const [replyModalVisible, setReplyModalVisible] = useState(false);
  const [faqModalVisible, setFaqModalVisible] = useState(false);

  // Selected Data for Modals
  const [selectedNotice, setSelectedNotice] = useState<Notice | null>(null);
  const [selectedInquiry, setSelectedInquiry] = useState<Inquiry | null>(null);
  const [selectedFAQ, setSelectedFAQ] = useState<FAQ | null>(null);

  // Prefill Data for Promoted FAQ
  const [faqPrefill, setFaqPrefill] = useState({ question: "", answer: "", category: "style", sourceId: "" });

  // Accordion lists
  const [expandedInquiryId, setExpandedInquiryId] = useState<string | null>(null);

  useEffect(() => {
    checkAdminAccess();
  }, []);

  useEffect(() => {
    if (isAdmin) {
      setCurrentPage(1);
      loadData(1);
    }
  }, [activeTab, isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isAdmin) {
      loadData(currentPage);
    }
  }, [currentPage]); // eslint-disable-line react-hooks/exhaustive-deps

  const checkAdminAccess = async () => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData?.session?.user;
      if (!user) {
        setIsAdmin(false);
        router.replace("/");
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", user.id)
        .maybeSingle();

      if (profile?.is_admin) {
        setIsAdmin(true);
      } else {
        setIsAdmin(false);
        router.replace("/");
      }
    } catch {
      setIsAdmin(false);
      router.replace("/");
    }
  };

  const loadData = async (page: number) => {
    setLoading(true);
    const from = (page - 1) * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    try {
      if (activeTab === "notice") {
        // Load notices count
        const { count } = await supabase
          .from("support_notices")
          .select("*", { count: "exact", head: true });
        setTotalCount(count || 0);

        const { data, error } = await supabase
          .from("support_notices")
          .select("*")
          .order("is_pinned", { ascending: false })
          .order("created_at", { ascending: false })
          .range(from, to);

        if (error) throw error;
        setNotices(data || []);
      } else if (activeTab === "inquiry") {
        // Load inquiries count
        const { count } = await supabase
          .from("support_inquiries")
          .select("*", { count: "exact", head: true });
        setTotalCount(count || 0);

        const { data, error } = await supabase
          .from("support_inquiries")
          .select("*")
          .order("created_at", { ascending: false })
          .range(from, to);

        if (error) throw error;
        setInquiries(data || []);
      } else if (activeTab === "faq") {
        // Load FAQs count
        const { count } = await supabase
          .from("support_faqs")
          .select("*", { count: "exact", head: true });
        setTotalCount(count || 0);

        const { data, error } = await supabase
          .from("support_faqs")
          .select("*")
          .order("created_at", { ascending: false })
          .range(from, to);

        if (error) throw error;
        setFaqs(data || []);
      }
    } catch (err) {
      console.error("Failed to load management logs:", err);
    } finally {
      setLoading(false);
    }
  };

  // Trigger modals
  const handleCreateNotice = () => {
    setSelectedNotice(null);
    setNoticeModalVisible(true);
  };

  const handleEditNotice = (n: Notice) => {
    setSelectedNotice(n);
    setNoticeModalVisible(true);
  };

  const handleCreateFAQ = () => {
    setSelectedFAQ(null);
    setFaqPrefill({ question: "", answer: "", category: "style", sourceId: "" });
    setFaqModalVisible(true);
  };

  const handleEditFAQ = (f: FAQ) => {
    setSelectedFAQ(f);
    setFaqModalVisible(true);
  };

  const handleReplyInquiry = (i: Inquiry) => {
    setSelectedInquiry(i);
    setReplyModalVisible(true);
  };

  const handlePromoteToFAQ = (i: Inquiry) => {
    setSelectedFAQ(null);
    setFaqPrefill({
      question: i.title,
      answer: i.answer || "",
      category: i.category,
      sourceId: i.id,
    });
    setFaqModalVisible(true);
  };

  const handleRefresh = () => {
    loadData(currentPage);
  };

  if (isAdmin === null) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-white">
        <span className="h-8 w-8 animate-spin rounded-full border-4 border-[#E0E3E8] border-t-[#101317]" />
      </div>
    );
  }

  const totalPages = Math.ceil(totalCount / ITEMS_PER_PAGE) || 1;

  return (
    <div className="min-h-screen w-full flex flex-col bg-[#F8F9FA] select-none text-[#101317]">
      <NavBar />

      {/* Centered Desktop Container wrapper */}
      <div className="max-w-5xl mx-auto w-full bg-white flex-1 flex flex-col border-x border-[#E0E3E8] shadow-sm">
        
        {/* Navigation header */}
        <div className="flex h-16 shrink-0 items-center px-6 border-b border-[#F8F9FA]">
          <button
            type="button"
            onClick={() => router.back()}
            className="flex h-10 w-10 items-center justify-start active:scale-95 transition-transform cursor-pointer"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <path d="M15 19L8 12L15 5" stroke="#101317" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <span className="flex-1 text-center text-[16px] font-bold tracking-[-0.4px] text-[#101317]">
            고객센터 관리 대시보드
          </span>
          <div className="w-10 h-10" />
        </div>

        {/* Action Header Button Group & Tab Selectors */}
        <div className="flex justify-between items-center px-6 py-4 bg-[#F8F9FA] border-b border-[#F0F1F3] shrink-0">
          <div className="flex gap-2">
            {activeTab === "notice" && (
              <button
                onClick={handleCreateNotice}
                className="px-4 py-2 bg-[#101317] hover:bg-zinc-800 text-[11px] font-bold text-white rounded-xl cursor-pointer transition-all active:scale-95"
              >
                새 공지사항 작성
              </button>
            )}
            {activeTab === "faq" && (
              <button
                onClick={handleCreateFAQ}
                className="px-4 py-2 bg-[#101317] hover:bg-zinc-800 text-[11px] font-bold text-white rounded-xl cursor-pointer transition-all active:scale-95"
              >
                새 FAQ 추가
              </button>
            )}
          </div>

          {/* Toggle buttons (tabs) */}
          <div className="flex gap-1 bg-[#E0E3E8] p-1 rounded-xl">
            {(["notice", "inquiry", "faq"] as const).map((tab) => {
              const isActive = activeTab === tab;
              const labels = { notice: "공지사항 관리", inquiry: "1:1 고객문의", faq: "자주 묻는 질문(FAQ)" };
              return (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={
                    "px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer " +
                    (isActive ? "bg-white text-[#101317] shadow-sm" : "text-[#5E6774] hover:text-[#101317]")
                  }
                >
                  {labels[tab]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Pagination bar, aligned right */}
        <div className="flex justify-end items-center px-6 py-3 border-b border-[#F8F9FA] bg-white text-xs text-[#5E6774] font-semibold shrink-0 gap-3">
          <span>{currentPage} / {totalPages} 페이지 (총 {totalCount}개 레코드)</span>
          <div className="flex gap-1.5">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1 || loading}
              className="h-8 px-3 border border-[#E0E3E8] rounded-lg disabled:opacity-40 hover:bg-zinc-50 active:scale-95 transition-all cursor-pointer font-bold"
            >
              이전
            </button>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages || loading}
              className="h-8 px-3 border border-[#E0E3E8] rounded-lg disabled:opacity-40 hover:bg-zinc-50 active:scale-95 transition-all cursor-pointer font-bold"
            >
              다음
            </button>
          </div>
        </div>

        {/* Scrollable list content */}
        <div className="flex-1 overflow-y-auto min-h-0 bg-[#F8F9FA]">
          {loading ? (
            <div className="flex h-40 items-center justify-center">
              <span className="h-8 w-8 animate-spin rounded-full border-3 border-[#E0E3E8] border-t-[#101317]" />
            </div>
          ) : (
            <div className="p-6 space-y-4 pb-20">

              {/* --- NOTICE LIST --- */}
              {activeTab === "notice" && (
                notices.length === 0 ? (
                  <p className="text-center py-12 text-sm text-[#8E96A2]">등록된 공지사항이 없습니다.</p>
                ) : (
                  notices.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => handleEditNotice(n)}
                      className="bg-white rounded-2xl border border-[#F0F1F3] p-5 cursor-pointer hover:border-zinc-400 hover:shadow-sm transition-all space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold text-[#5E6774] uppercase bg-zinc-100 px-2 py-0.5 rounded">
                            {CATEGORY_MAP[n.category] || n.category || "일반"}
                          </span>
                          <span className="text-xs text-[#8E96A2]">
                            작성일: {new Date(n.created_at).toLocaleDateString()}
                          </span>
                        </div>
                        {n.is_pinned && (
                          <span className="text-[10px] font-bold text-white bg-red-500 px-2 py-0.5 rounded">
                            중요 공지
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-[#101317]">{n.title}</h4>
                      <p className="text-xs text-[#5E6774] leading-relaxed whitespace-pre-wrap">{n.content}</p>
                    </div>
                  ))
                )
              )}

              {/* --- INQUIRY LIST --- */}
              {activeTab === "inquiry" && (
                inquiries.length === 0 ? (
                  <p className="text-center py-12 text-sm text-[#8E96A2]">등록된 문의 내역이 없습니다.</p>
                ) : (
                  inquiries.map((i) => {
                    const isExpanded = expandedInquiryId === i.id;
                    return (
                      <div key={i.id} className="bg-white rounded-2xl border border-[#F0F1F3] overflow-hidden hover:shadow-sm transition-all">
                        <div className="p-5 space-y-3">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-bold text-[#5E6774] uppercase bg-zinc-100 px-2 py-0.5 rounded">
                                {CATEGORY_MAP[i.category] || i.category}
                              </span>
                              <span
                                className={
                                  "text-[10px] font-bold px-2 py-0.5 rounded " +
                                  (i.is_answered
                                    ? "bg-[#F2F2FF] text-[#4E51E8]"
                                    : "bg-orange-50 text-orange-600")
                                }
                              >
                                {i.is_answered ? "답변완료" : "답변대기"}
                              </span>
                            </div>
                            <span className="text-xs text-[#8E96A2]">
                              문의일: {new Date(i.created_at).toLocaleDateString()}
                            </span>
                          </div>

                          <h4 className="text-sm font-bold text-[#101317]">Q. {i.title}</h4>
                          <p className="text-xs text-[#5E6774] leading-relaxed whitespace-pre-wrap border-b border-[#F8F9FA] pb-3">{i.content}</p>

                          {/* Answers toggled view */}
                          {i.is_answered && i.answer && (
                            <div
                              onClick={() => setExpandedInquiryId(isExpanded ? null : i.id)}
                              className="mt-3 p-4 bg-[#F8F9FA] border border-[#E0E3E8] rounded-xl cursor-pointer hover:border-zinc-400 transition-colors"
                            >
                              <div className="flex items-center justify-between text-xs font-bold text-[#4E51E8]">
                                <span>A. 등록된 답변 내용</span>
                                <svg
                                  className={`w-4 h-4 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  stroke="currentColor"
                                >
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                </svg>
                              </div>
                              {isExpanded && (
                                <p className="mt-3 text-xs text-[#5E6774] leading-relaxed whitespace-pre-wrap border-t border-[#E0E3E8] pt-3">
                                  {i.answer}
                                </p>
                              )}
                            </div>
                          )}

                          {/* Action Button Row */}
                          <div className="flex gap-2 justify-end pt-2">
                            {/* Reply button */}
                            <button
                              type="button"
                              onClick={() => handleReplyInquiry(i)}
                              className="px-3.5 py-1.5 text-xs font-bold border border-[#E0E3E8] text-[#5E6774] rounded-lg hover:bg-zinc-50 active:scale-95 transition-all cursor-pointer"
                            >
                              {i.is_answered ? "답변 수정" : "답변 작성"}
                            </button>

                            {/* Promote to FAQ button */}
                            <button
                              type="button"
                              onClick={() => handlePromoteToFAQ(i)}
                              className="px-3.5 py-1.5 text-xs font-bold bg-[#4E51E8] text-white rounded-lg hover:bg-[#3D40C5] active:scale-95 transition-all cursor-pointer"
                            >
                              FAQs로 등록 (추출)
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )
              )}

              {/* --- FAQ LIST --- */}
              {activeTab === "faq" && (
                faqs.length === 0 ? (
                  <p className="text-center py-12 text-sm text-[#8E96A2]">등록된 FAQ가 없습니다.</p>
                ) : (
                  faqs.map((f) => (
                    <div
                      key={f.id}
                      onClick={() => handleEditFAQ(f)}
                      className="bg-white rounded-2xl border border-[#F0F1F3] p-5 cursor-pointer hover:border-zinc-400 hover:shadow-sm transition-all space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-[#4E51E8] uppercase bg-[#F2F2FF] px-2 py-0.5 rounded">
                          {CATEGORY_MAP[f.category] || f.category}
                        </span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${f.is_active ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"}`}>
                          {f.is_active ? "활성 상태" : "비활성 상태"}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-[#101317]">Q. {f.question}</h4>
                      <div className="text-xs text-[#5E6774] leading-relaxed border-t border-[#F8F9FA] pt-3 whitespace-pre-wrap">
                        {f.answer}
                      </div>
                    </div>
                  ))
                )
              )}

            </div>
          )}
        </div>

      </div>

      {/* Modals wrappers */}
      <NoticeFormModal
        visible={noticeModalVisible}
        onClose={() => setNoticeModalVisible(false)}
        onSaved={handleRefresh}
        noticeToEdit={selectedNotice}
      />

      <InquiryReplyFormModal
        visible={replyModalVisible}
        onClose={() => setReplyModalVisible(false)}
        onSaved={handleRefresh}
        inquiry={selectedInquiry}
      />

      <FAQFormModal
        visible={faqModalVisible}
        onClose={() => setFaqModalVisible(false)}
        onSaved={handleRefresh}
        faqToEdit={selectedFAQ}
        prefillQuestion={faqPrefill.question}
        prefillAnswer={faqPrefill.answer}
        prefillCategory={faqPrefill.category}
        sourceInquiryId={faqPrefill.sourceId}
      />

    </div>
  );
}
