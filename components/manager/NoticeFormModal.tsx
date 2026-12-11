"use client";

import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/manager/browser-supabase";
import Button from "@/components/manager/Button";
import EnglishTranslationFields from "@/components/manager/EnglishTranslationFields";
import { mergeTranslations, translationOf, translationsPatch } from "@/lib/stmx-core/i18n/localize";

interface Notice {
  id: string;
  category: string;
  title: string;
  content: string;
  is_pinned: boolean;
  translations?: unknown;
}

interface NoticeFormModalProps {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
  noticeToEdit?: Notice | null;
}

export default function NoticeFormModal({
  visible,
  onClose,
  onSaved,
  noticeToEdit,
}: NoticeFormModalProps) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [isPinned, setIsPinned] = useState(false);
  const [category, setCategory] = useState("notice");
  const [loading, setLoading] = useState(false);
  const [titleEn, setTitleEn] = useState("");
  const [contentEn, setContentEn] = useState("");

  useEffect(() => {
    if (noticeToEdit) {
      setTitle(noticeToEdit.title);
      setContent(noticeToEdit.content);
      setIsPinned(noticeToEdit.is_pinned);
      setCategory(noticeToEdit.category || "notice");
      setTitleEn(translationOf(noticeToEdit.translations, "title", "en") ?? "");
      setContentEn(translationOf(noticeToEdit.translations, "content", "en") ?? "");
    } else {
      setTitleEn("");
      setContentEn("");
      setTitle("");
      setContent("");
      setIsPinned(false);
      setCategory("notice");
    }
  }, [noticeToEdit, visible]);

  if (!visible) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      alert("제목과 내용을 입력해 주세요.");
      return;
    }

    setLoading(true);
    // 폼에 없는 언어(ja·zh)의 기존 번역은 이어받는다.
    const translations = mergeTranslations(noticeToEdit?.translations, "en", {
      title: titleEn.trim(),
      content: contentEn.trim(),
    });
    try {
      if (noticeToEdit) {
        // Update Mode
        const { error } = await supabase
          .from("support_notices")
          .update({
            category,
            title: title.trim(),
            content: content.trim(),
            is_pinned: isPinned,
            ...translationsPatch(noticeToEdit, translations),
            updated_at: new Date().toISOString(),
          })
          .eq("id", noticeToEdit.id);

        if (error) throw error;
        alert("공지사항이 수정되었습니다.");
      } else {
        // Create Mode
        const { error } = await supabase.from("support_notices").insert({
          category,
          title: title.trim(),
          content: content.trim(),
          is_pinned: isPinned,
          ...translationsPatch(null, translations),
        });

        if (error) throw error;
        alert("공지사항이 등록되었습니다.");
      }

      onSaved();
      onClose();
    } catch (err: any) {
      console.error("Failed to save notice:", err);
      alert(err.message || "오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-[#F8F9FA] pb-3">
          <h3 className="text-sm font-bold text-[#101317]">
            {noticeToEdit ? "공지사항 수정" : "공지사항 작성"}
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
          {/* Category Select */}
          <div className="space-y-1">
            <label className="block text-[10px] text-[#8E96A2]">분류 선택</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full h-10 bg-white border border-[#E0E3E8] rounded-xl px-3 text-xs text-[#101317] focus:outline-none focus:border-zinc-950 transition-colors"
            >
              <option value="notice">알림</option>
              <option value="maintenance">서비스 점검</option>
              <option value="update">업데이트</option>
            </select>
          </div>
          {/* Title */}
          <div className="space-y-1">
            <label className="block text-[10px] text-[#8E96A2]">공지 제목</label>
            <input
              type="text"
              placeholder="제목을 입력하세요."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-10 bg-white border border-[#E0E3E8] rounded-xl px-3 text-xs text-[#101317] focus:outline-none focus:border-zinc-950 transition-colors"
              required
              disabled={loading}
            />
          </div>

          {/* Content */}
          <div className="space-y-1">
            <label className="block text-[10px] text-[#8E96A2]">공지 내용</label>
            <textarea
              rows={5}
              placeholder="공지사항 세부 내용을 입력하세요."
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full bg-white border border-[#E0E3E8] rounded-xl p-3 text-xs text-[#101317] focus:outline-none focus:border-zinc-950 transition-colors resize-none"
              required
              disabled={loading}
            />
          </div>

          <EnglishTranslationFields
            disabled={loading}
            fields={[
              { key: "title", label: "공지 제목", value: titleEn, onChange: setTitleEn },
              { key: "content", label: "공지 내용", value: contentEn, onChange: setContentEn, rows: 5 },
            ]}
          />

          {/* Is Pinned Checkbox */}
          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="is_pinned"
              checked={isPinned}
              onChange={(e) => setIsPinned(e.target.checked)}
              className="h-4 w-4 rounded border-[#E0E3E8] text-[#101317] focus:ring-zinc-950 cursor-pointer"
              disabled={loading}
            />
            <label htmlFor="is_pinned" className="text-xs font-semibold text-[#101317] cursor-pointer">
              중요 공지로 고정 (상단 노출)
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
