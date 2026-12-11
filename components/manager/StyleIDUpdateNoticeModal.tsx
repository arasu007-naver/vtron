"use client";

import React, { useEffect, useState } from "react";

export type NoticeModalType = "confirm" | "success" | "error" | "warning" | "info";

export interface MappingField {
  from: string;
  to: string;
  desc?: string;
}

export interface StyleIDUpdateNoticeModalProps {
  isOpen: boolean;
  onClose: () => void;
  type?: NoticeModalType;
  title?: string;
  message: string;
  subMessage?: string;
  styleCodes?: string[];
  mappings?: MappingField[];
  details?: string | null;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm?: () => void | Promise<void>;
  loading?: boolean;
}

const DEFAULT_MAPPINGS: MappingField[] = [
  { from: "style_name", to: "name", desc: "스타일명" },
  { from: "ko_hook", to: "sub_title", desc: "한글 훅 (부제목)" },
  { from: "ko_definition", to: "definition", desc: "유형 정의" },
  { from: "ko_description", to: "description", desc: "특성 분석" },
  { from: "ko_analysis", to: "analysis", desc: "패션 성향 분석" },
  { from: "en_hook · en_definition · en_description · en_analysis", to: "translations.en", desc: "영문 (칸이 있을 때만)" },
];

export default function StyleIDUpdateNoticeModal({
  isOpen,
  onClose,
  type = "info",
  title,
  message,
  subMessage,
  styleCodes = [],
  mappings,
  details,
  confirmLabel = "확인",
  cancelLabel = "취소",
  onConfirm,
  loading = false,
}: StyleIDUpdateNoticeModalProps) {
  const [showDetails, setShowDetails] = useState(false);
  const [copied, setCopied] = useState(false);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen && !loading) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, loading]);

  useEffect(() => {
    if (isOpen) {
      setShowDetails(false);
      setCopied(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const isConfirmMode = type === "confirm" && typeof onConfirm === "function";

  const handleCopyDetails = async () => {
    const text = details ? `${message}\n\n[상세 내용]\n${details}` : message;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  // Header Colors & Icons by Type
  const renderIconAndColors = () => {
    switch (type) {
      case "confirm":
        return {
          icon: (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6 text-[#FAEA4C]">
              <path d="M12 2l2.4 7.2L21.6 12l-7.2 2.4L12 21.6l-2.4-7.2L2.4 12l7.2-2.4L12 2z" />
            </svg>
          ),
          bgColor: "bg-amber-950/40 border-amber-800/60",
          badgeColor: "bg-[#FAEA4C] text-[#121318]",
          defaultTitle: "Style ID 갱신 확인",
        };
      case "success":
        return {
          icon: (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6 text-emerald-400">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
          ),
          bgColor: "bg-emerald-950/40 border-emerald-800/60",
          badgeColor: "bg-emerald-500 text-black",
          defaultTitle: "Style ID 갱신 성공",
        };
      case "error":
        return {
          icon: (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6 text-red-400">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          ),
          bgColor: "bg-red-950/40 border-red-800/60",
          badgeColor: "bg-red-500 text-white",
          defaultTitle: "Style ID 갱신 오류",
        };
      case "warning":
        return {
          icon: (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6 text-amber-400">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          ),
          bgColor: "bg-amber-950/40 border-amber-800/60",
          badgeColor: "bg-amber-500 text-black",
          defaultTitle: "알림",
        };
      case "info":
      default:
        return {
          icon: (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6 text-blue-400">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
          ),
          bgColor: "bg-blue-950/40 border-blue-800/60",
          badgeColor: "bg-blue-500 text-white",
          defaultTitle: "안내",
        };
    }
  };

  const { icon, bgColor, defaultTitle } = renderIconAndColors();
  const displayTitle = title || defaultTitle;
  const activeMappings = mappings || (isConfirmMode ? DEFAULT_MAPPINGS : undefined);

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-lg w-full max-h-[90vh] shadow-2xl flex flex-col overflow-hidden animate-fadeIn">
        {/* Header */}
        <div className={`p-5 border-b flex items-start space-x-3.5 ${bgColor}`}>
          <div className="p-2 rounded-xl bg-zinc-900/80 border border-zinc-800 shadow-inner shrink-0">
            {icon}
          </div>
          <div className="flex-grow pt-0.5">
            <h3 className="text-base font-bold text-white leading-snug">{displayTitle}</h3>
            {subMessage && <p className="text-xs text-zinc-400 mt-0.5">{subMessage}</p>}
          </div>
          {!loading && (
            <button
              onClick={onClose}
              className="text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-zinc-800 transition-colors"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          )}
        </div>

        {/* Content Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-grow text-xs leading-relaxed text-zinc-300">
          {/* Main Message */}
          <p className="whitespace-pre-line font-medium text-zinc-200">{message}</p>

          {/* Style Codes Badges List (if provided) */}
          {styleCodes.length > 0 && (
            <div className="bg-zinc-950 p-3.5 rounded-xl border border-zinc-800/90 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-zinc-400 font-semibold">
                <span>적용 대상 스타일 코드 ({styleCodes.length}개)</span>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto pr-1">
                {styleCodes.map((code) => (
                  <span
                    key={code}
                    className="px-2 py-0.5 rounded-md bg-[#FAEA4C]/15 border border-[#FAEA4C]/40 text-[#FAEA4C] font-mono font-bold text-[11px]"
                  >
                    {code}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Mapping Table / Rules (if provided) */}
          {activeMappings && activeMappings.length > 0 && (
            <div className="bg-zinc-950 p-3.5 rounded-xl border border-zinc-800/90 space-y-2">
              <div className="text-[11px] font-semibold text-zinc-400 flex items-center space-x-1.5">
                <span>🔄</span>
                <span>테이블 컬럼 덮어쓰기 (매핑 규칙)</span>
              </div>
              <div className="grid grid-cols-1 gap-1.5 text-[11px] font-mono">
                {activeMappings.map((m) => (
                  <div
                    key={m.from}
                    className="flex items-center justify-between bg-zinc-900/90 px-2.5 py-1.5 rounded-lg border border-zinc-800"
                  >
                    <div className="flex items-center space-x-1.5">
                      <span className="text-amber-300 font-bold">{m.from}</span>
                      <span className="text-zinc-500">→</span>
                      <span className="text-emerald-400 font-bold">{m.to}</span>
                    </div>
                    {m.desc && <span className="text-zinc-400 font-sans text-[10px]">{m.desc}</span>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Extra Details toggle (e.g. error stack/technical details) */}
          {details && (
            <div className="space-y-1.5 pt-1">
              <button
                type="button"
                onClick={() => setShowDetails(!showDetails)}
                className="text-[11px] text-zinc-400 hover:text-zinc-200 flex items-center space-x-1 font-semibold cursor-pointer"
              >
                <span>{showDetails ? "▼ 상세 오류 접기" : "▶ 상세 오류 보기"}</span>
              </button>
              {showDetails && (
                <div className="bg-zinc-950 p-3 rounded-xl border border-zinc-800 space-y-2">
                  <pre className="text-[11px] text-red-300 font-mono overflow-x-auto whitespace-pre-wrap max-h-36">
                    {details}
                  </pre>
                  <button
                    type="button"
                    onClick={handleCopyDetails}
                    className="h-7 px-2.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[10px] flex items-center space-x-1 cursor-pointer"
                  >
                    <span>{copied ? "✓ 복사됨" : "📋 상세 내용 복사"}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-zinc-800 bg-zinc-900/90 flex items-center justify-end space-x-2.5">
          {isConfirmMode && (
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="h-9 px-4 rounded-xl font-semibold text-xs bg-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-700 border border-zinc-700 transition-all cursor-pointer disabled:opacity-50"
            >
              {cancelLabel}
            </button>
          )}

          <button
            type="button"
            onClick={isConfirmMode ? onConfirm : onClose}
            disabled={loading}
            className={`h-9 px-5 rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center space-x-1.5 shadow-md ${
              type === "error"
                ? "bg-red-600 hover:bg-red-500 text-white"
                : type === "confirm"
                ? "bg-[#FAEA4C] hover:bg-[#FAEA4C]/90 text-[#121318] active:scale-95 shadow-[#FAEA4C]/20"
                : "bg-zinc-100 hover:bg-white text-zinc-950 active:scale-95"
            } disabled:opacity-50`}
          >
            {loading ? (
              <>
                <svg className="animate-spin -ml-1 mr-1.5 h-3.5 w-3.5 text-current" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <span>처리 중...</span>
              </>
            ) : (
              <span>{confirmLabel}</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
