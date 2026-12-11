"use client";

import React, { useEffect, useRef, useState } from "react";
import { STYLE_ID_TRAITS, type StyleIdDecisionImage, type StyleIdTrait } from "@/lib/stmx-core/style-id-decision";
import { createStyleIdDecisionImage } from "@/lib/manager/style-id-decision-images-api";

export interface StyleIDDecisionImageModalProps {
  isOpen: boolean;
  initialFile: File | null;
  onClose: () => void;
  onSuccess: (item: StyleIdDecisionImage) => void;
}

export default function StyleIDDecisionImageModal({
  isOpen,
  initialFile,
  onClose,
  onSuccess,
}: StyleIDDecisionImageModalProps) {
  const [file, setFile] = useState<File | null>(initialFile);
  const [trait, setTrait] = useState<StyleIdTrait | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 열릴 때마다 상태를 초기화한다 (렌더 중 파생 상태 조정).
  const [prevOpen, setPrevOpen] = useState(false);
  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen);
    if (isOpen) {
      setFile(initialFile);
      setTrait(null);
      setError(null);
      setSubmitting(false);
    }
  }

  // 프리뷰 URL: 파일이 바뀌거나 모달이 닫히면 revoke.
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!isOpen || !file) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [isOpen, file]);

  if (!isOpen) return null;

  const canSubmit = !!file && !!trait && !submitting;

  const handleSubmit = async () => {
    if (!file || !trait) return;
    setSubmitting(true);
    setError(null);
    try {
      const item = await createStyleIdDecisionImage(file, trait);
      onSuccess(item);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "이미지 등록에 실패했습니다.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div
        role="dialog"
        aria-label="설문 이미지 등록"
        className="w-full max-w-2xl bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl p-6 relative my-8"
      >
        <div className="pb-4 border-b border-zinc-800">
          <h3 className="text-lg font-bold text-white">설문 이미지 등록</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-5">
          {/* Left: preview */}
          <div className="aspect-square bg-zinc-950 border border-zinc-800 rounded-xl flex items-center justify-center overflow-hidden">
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previewUrl} alt="선택한 이미지 프리뷰" className="w-full h-full object-contain" />
            ) : (
              <p className="text-xs text-zinc-500">선택된 이미지가 없습니다.</p>
            )}
          </div>

          {/* Right: FAB + radios */}
          <div className="relative">
            <button
              type="button"
              aria-label="파일 선택"
              title="파일 선택"
              disabled={submitting}
              onClick={() => fileInputRef.current?.click()}
              className="absolute top-0 right-0 w-11 h-11 rounded-full bg-[#FAEA4C] text-[#121318] text-xl font-black shadow-lg hover:bg-[#FAEA4C]/90 active:scale-95 transition-all cursor-pointer disabled:opacity-40"
            >
              +
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setFile(f);
                e.target.value = "";
              }}
            />
            <div role="radiogroup" aria-label="성향 값" className="pt-12 space-y-2">
              {STYLE_ID_TRAITS.map((t) => (
                <label
                  key={t.value}
                  className="flex items-center gap-2 text-sm text-zinc-200 cursor-pointer"
                >
                  <input
                    type="radio"
                    name="style-id-trait"
                    value={t.value}
                    checked={trait === t.value}
                    disabled={submitting}
                    onChange={() => setTrait(t.value)}
                    className="accent-[#FAEA4C]"
                  />
                  <span>
                    {t.value} · {t.label}
                  </span>
                </label>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs text-red-400 pb-3">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-4 border-t border-zinc-800">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="h-10 px-4 rounded-lg bg-zinc-800 text-xs font-semibold text-white hover:bg-zinc-700 disabled:opacity-40 cursor-pointer"
          >
            취소
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleSubmit}
            className="h-10 px-4 rounded-lg bg-[#FAEA4C] text-[#121318] text-xs font-bold hover:bg-[#FAEA4C]/90 disabled:opacity-40 cursor-pointer"
          >
            {submitting ? "등록 중..." : "확인"}
          </button>
        </div>
      </div>
    </div>
  );
}
