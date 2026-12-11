"use client";

import React, { useState, useEffect } from "react";

export interface ErrorMessageModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  message: string;
  details?: string | null;
  onRetry?: () => void | Promise<void>;
  actionLabel?: string;
}

export default function ErrorMessageModal({
  isOpen,
  onClose,
  title = "오류가 발생했습니다",
  message,
  details,
  onRetry,
  actionLabel = "확인",
}: ErrorMessageModalProps) {
  const [showDetails, setShowDetails] = useState(false);
  const [copied, setCopied] = useState(false);
  const [retrying, setRetrying] = useState(false);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Reset states on open
  useEffect(() => {
    if (isOpen) {
      setShowDetails(false);
      setCopied(false);
      setRetrying(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCopyDetails = async () => {
    const textToCopy = details ? `${message}\n\n[상세 정보]\n${details}` : message;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  const handleRetry = async () => {
    if (!onRetry || retrying) return;
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div
        className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col transition-all transform scale-100"
        role="dialog"
        aria-modal="true"
      >
        {/* Header with Red Warning Accent */}
        <div className="p-5 pb-4 border-b border-zinc-800/80 flex items-start justify-between gap-3 bg-zinc-950/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center shrink-0 text-red-400">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M12 9v4m0 4h.01M12 22C6.477 22 2 17.523 2 12S6.477 2 12 2s10 4.477 10 10-4.477 10-10 10Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div>
              <h3 className="text-base font-bold text-white tracking-tight">{title}</h3>
              <p className="text-xs text-zinc-400 mt-0.5">요청을 처리하는 중 문제가 발생했습니다.</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800/80 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="닫기"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M18 6L6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>

        {/* Body Content */}
        <div className="p-5 space-y-4">
          <div className="bg-red-950/20 border border-red-900/30 rounded-xl p-4 text-xs text-red-300 leading-relaxed break-words whitespace-pre-wrap font-medium">
            {message}
          </div>

          {details && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShowDetails((prev) => !prev)}
                  className="text-xs text-zinc-400 hover:text-zinc-200 font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span>{showDetails ? "▼ 상세 오류 접기" : "▶ 상세 오류 보기"}</span>
                </button>

                {showDetails && (
                  <button
                    type="button"
                    onClick={handleCopyDetails}
                    className="text-[11px] text-zinc-400 hover:text-white bg-zinc-800 hover:bg-zinc-700 px-2 py-0.5 rounded transition-colors cursor-pointer"
                  >
                    {copied ? "복사됨 ✓" : "오류 복사"}
                  </button>
                )}
              </div>

              {showDetails && (
                <div className="max-h-40 overflow-y-auto bg-zinc-950 border border-zinc-800 rounded-lg p-3 text-[11px] font-mono text-zinc-400 leading-relaxed break-all select-text">
                  {details}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 pt-2 border-t border-zinc-800/60 flex items-center justify-end gap-2.5 bg-zinc-950/20">
          {onRetry && (
            <button
              onClick={handleRetry}
              disabled={retrying}
              className="h-10 px-4 rounded-xl text-xs font-bold text-zinc-200 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
            >
              {retrying ? "재시도 중..." : "다시 시도"}
            </button>
          )}

          <button
            onClick={onClose}
            className="h-10 px-5 rounded-xl text-xs font-bold text-black bg-[#FAEA4C] hover:bg-[#FAEA4C]/90 active:scale-95 transition-all cursor-pointer shadow-md"
          >
            {actionLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
