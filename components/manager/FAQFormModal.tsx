"use client";

import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/manager/browser-supabase";
import Button from "@/components/manager/Button";
import EnglishTranslationFields from "@/components/manager/EnglishTranslationFields";
import { mergeTranslations, translationOf, translationsPatch } from "@/lib/stmx-core/i18n/localize";

interface FAQ {
  id: string;
  category: string;
  question: string;
  answer: string;
  is_active: boolean;
  source_inquiry_ids?: string[] | null;
  translations?: unknown;
}

interface FAQFormModalProps {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
  faqToEdit?: FAQ | null;
  // Options to pre-fill from an inquiry promotion
  prefillQuestion?: string;
  prefillAnswer?: string;
  prefillCategory?: string;
  sourceInquiryId?: string;
}

export default function FAQFormModal({
  visible,
  onClose,
  onSaved,
  faqToEdit,
  prefillQuestion = "",
  prefillAnswer = "",
  prefillCategory = "style",
  sourceInquiryId,
}: FAQFormModalProps) {
  const [category, setCategory] = useState("style");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [loading, setLoading] = useState(false);
  const [questionEn, setQuestionEn] = useState("");
  const [answerEn, setAnswerEn] = useState("");

  useEffect(() => {
    if (faqToEdit) {
      setCategory(faqToEdit.category);
      setQuestion(faqToEdit.question);
      setAnswer(faqToEdit.answer);
      setIsActive(faqToEdit.is_active);
      setQuestionEn(translationOf(faqToEdit.translations, "question", "en") ?? "");
      setAnswerEn(translationOf(faqToEdit.translations, "answer", "en") ?? "");
    } else {
      setQuestionEn("");
      setAnswerEn("");
      setCategory(prefillCategory);
      setQuestion(prefillQuestion);
      setAnswer(prefillAnswer);
      setIsActive(true);
    }
  }, [faqToEdit, visible, prefillQuestion, prefillAnswer, prefillCategory]);

  if (!visible) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || !answer.trim()) {
      alert("질문과 답변을 입력해 주세요.");
      return;
    }

    setLoading(true);
    // 폼에 없는 언어(ja·zh)의 기존 번역은 이어받는다.
    const translations = mergeTranslations(faqToEdit?.translations, "en", {
      question: questionEn.trim(),
      answer: answerEn.trim(),
    });
    try {
      if (faqToEdit) {
        // Update Mode
        const { error } = await supabase
          .from("support_faqs")
          .update({
            category,
            question: question.trim(),
            answer: answer.trim(),
            is_active: isActive,
            ...translationsPatch(faqToEdit, translations),
            updated_at: new Date().toISOString(),
          })
          .eq("id", faqToEdit.id);

        if (error) throw error;
        alert("FAQ가 수정되었습니다.");
      } else {
        // Create Mode
        const sources = sourceInquiryId ? [sourceInquiryId] : [];
        const { error } = await supabase.from("support_faqs").insert({
          category,
          question: question.trim(),
          answer: answer.trim(),
          is_active: isActive,
          source_inquiry_ids: sources,
          ...translationsPatch(null, translations),
        });

        if (error) throw error;

        // If promoted from an inquiry, mark the inquiry as faq_extracted = true
        if (sourceInquiryId) {
          await supabase
            .from("support_inquiries")
            .update({ faq_extracted: true })
            .eq("id", sourceInquiryId);
        }

        alert("FAQ가 등록되었습니다.");
      }

      onSaved();
      onClose();
    } catch (err: any) {
      console.error("Failed to save FAQ:", err);
      alert(err.message || "오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl space-y-4">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#F8F9FA] pb-3">
          <h3 className="text-sm font-bold text-[#101317]">
            {faqToEdit ? "FAQ 수정" : "FAQ 등록 (추출)"}
          </h3>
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

        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Category */}
          <div className="space-y-1">
            <label className="block text-[10px] text-[#8E96A2]">분류 선택</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full h-10 bg-white border border-[#E0E3E8] rounded-xl px-3 text-xs text-[#101317] focus:outline-none focus:border-zinc-950 transition-colors"
            >
              <option value="maintenance">서비스 점검</option>
              <option value="update">업데이트</option>
              <option value="account">계정</option>
              <option value="style">스타일 점검</option>
              <option value="credit">Credit</option>
              <option value="community">Community</option>
              <option value="system">오류 및 시스템</option>
              <option value="other">기타</option>
            </select>
          </div>

          {/* Question */}
          <div className="space-y-1">
            <label className="block text-[10px] text-[#8E96A2]">질문 문구 (FAQ Q)</label>
            <textarea
              rows={3}
              placeholder="자주 묻는 질문을 정리해 입력하세요."
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="w-full bg-white border border-[#E0E3E8] rounded-xl p-3 text-xs text-[#101317] focus:outline-none focus:border-zinc-950 transition-colors resize-none"
              required
              disabled={loading}
            />
          </div>

          {/* Answer */}
          <div className="space-y-1">
            <label className="block text-[10px] text-[#8E96A2]">답변 문구 (FAQ A)</label>
            <textarea
              rows={4}
              placeholder="답변 내용을 정리해 입력하세요."
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              className="w-full bg-white border border-[#E0E3E8] rounded-xl p-3 text-xs text-[#101317] focus:outline-none focus:border-zinc-950 transition-colors resize-none"
              required
              disabled={loading}
            />
          </div>

          <EnglishTranslationFields
            disabled={loading}
            fields={[
              { key: "question", label: "질문 문구", value: questionEn, onChange: setQuestionEn, rows: 3 },
              { key: "answer", label: "답변 문구", value: answerEn, onChange: setAnswerEn, rows: 4 },
            ]}
          />

          {/* Status Checkbox */}
          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="is_active"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-[#E0E3E8] text-[#101317] focus:ring-zinc-950 cursor-pointer"
              disabled={loading}
            />
            <label htmlFor="is_active" className="text-xs font-semibold text-[#101317] cursor-pointer">
              활성화 (고객센터에 노출)
            </label>
          </div>

          {/* Actions */}
          <div className="flex gap-2 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 border border-[#E0E3E8] rounded-xl text-xs font-semibold text-[#5E6774] hover:bg-zinc-50 active:scale-98 transition-all cursor-pointer"
              disabled={loading}
            >
              취소
            </button>
            <Button
              title={loading ? "저장 중..." : "저장하기"}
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
