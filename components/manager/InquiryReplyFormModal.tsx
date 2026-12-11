"use client";

import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/manager/browser-supabase";
import Button from "@/components/manager/Button";

interface Inquiry {
  id: string;
  category: string;
  title: string;
  content: string;
  answer: string | null;
}

interface InquiryReplyFormModalProps {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
  inquiry: Inquiry | null;
}

const CATEGORY_MAP: Record<string, string> = {
  maintenance: "서비스 점검",
  update: "업데이트",
  account: "계정",
  style: "스타일 점검",
  credit: "Credit",
  community: "Community",
  system: "오류 및 시스템",
  other: "기타",
};

export default function InquiryReplyFormModal({
  visible,
  onClose,
  onSaved,
  inquiry,
}: InquiryReplyFormModalProps) {
  const [answerText, setAnswerText] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (inquiry) {
      setAnswerText(inquiry.answer || "");
    } else {
      setAnswerText("");
    }
  }, [inquiry, visible]);

  if (!visible || !inquiry) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!answerText.trim()) {
      alert("답변 내용을 입력해 주세요.");
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase
        .from("support_inquiries")
        .update({
          answer: answerText.trim(),
          is_answered: true,
          updated_at: new Date().toISOString(),
        })
        .eq("id", inquiry.id);

      if (error) throw error;
      alert("답변이 성공적으로 등록되었습니다.");
      
      onSaved();
      onClose();
    } catch (err: any) {
      console.error("Failed to submit answer:", err);
      alert(err.message || "오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl space-y-4">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#F8F9FA] pb-3">
          <h3 className="text-sm font-bold text-[#101317]">1:1 문의 답변 등록</h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-[#E0E3E8] cursor-pointer hover:bg-zinc-300 transition-colors"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
              <path d="M18 6L6 18M6 6l12 12" stroke="#1D2330" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>

        {/* User Question View Details */}
        <div className="bg-[#F8F9FA] rounded-2xl p-4 space-y-2 text-xs text-[#5E6774] max-h-48 overflow-y-auto border border-[#F0F1F3]">
          <div>
            <span className="font-bold text-[#4E51E8] uppercase bg-[#F2F2FF] px-1.5 py-0.5 rounded">
              {CATEGORY_MAP[inquiry.category] || inquiry.category}
            </span>
          </div>
          <div className="font-semibold text-[#101317]">
            Q. {inquiry.title}
          </div>
          <div className="whitespace-pre-wrap leading-relaxed pt-1">
            {inquiry.content}
          </div>
        </div>

        {/* Admin Reply Form */}
        <form onSubmit={handleSubmit} className="space-y-3 pt-1">
          <div className="space-y-1">
            <label className="block text-[10px] text-[#8E96A2]">답변 작성</label>
            <textarea
              rows={5}
              placeholder="답변 내용을 자세하게 작성해 주세요."
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
              className="w-full bg-white border border-[#E0E3E8] rounded-xl p-3 text-xs text-[#101317] focus:outline-none focus:border-zinc-950 transition-colors resize-none"
              required
              disabled={loading}
            />
          </div>

          {/* Actions */}
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 border border-[#E0E3E8] rounded-xl text-xs font-semibold text-[#5E6774] hover:bg-zinc-50 active:scale-98 transition-all cursor-pointer"
              disabled={loading}
            >
              취소
            </button>
            <Button
              title={loading ? "저장 중..." : "답변 등록"}
              variant="icon"
              type="submit"
              disabled={loading}
              className="flex-1 h-11 text-xs"
            />
          </div>
        </form>

      </div>
    </div>
  );
}
