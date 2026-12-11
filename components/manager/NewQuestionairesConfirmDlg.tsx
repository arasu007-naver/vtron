"use client";

import React, { useState } from "react";
import Button from "./Button";

interface NewQuestionairesConfirmDlgProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  /** 배포 전 알림(예: 영문 누락 수). 막지는 않는다. */
  note?: string | null;
}

export default function NewQuestionairesConfirmDlg({
  visible,
  onClose,
  onConfirm,
  note,
}: NewQuestionairesConfirmDlgProps) {
  const [submitting, setSubmitting] = useState(false);

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await onConfirm();
    } finally {
      setSubmitting(false);
    }
  };

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-5">
      <div className="w-[320px] bg-white rounded-2xl p-3 pb-6 flex flex-col items-end gap-4 shadow-[0_24px_24px_rgba(16,19,23,0.1)] select-none">
        {/* Header Close button */}
        <div className="flex justify-end w-full">
          <button
            onClick={handleClose}
            className="w-7 h-7 rounded-full bg-black/5 flex items-center justify-center cursor-pointer active:scale-95 transition-all focus:outline-none"
            disabled={submitting}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M18 6L6 18M6 6l12 12" stroke="#101317" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="w-full text-left px-2 flex flex-col gap-4">
          <h2 className="text-[20px] font-bold text-[#101317] tracking-[-0.5px]">
            새 설문 시작
          </h2>
          <p className="text-[14px] text-[#5E6774] leading-[21px] tracking-[-0.35px] whitespace-pre-line">
            현재 설문 문항을 파일 및 새 버전으로 보관합니다. (기존 문항은 삭제되지 않고 유지됩니다)
          </p>
          {note ? (
            <p className="text-[13px] text-[#B45309] leading-[19px] tracking-[-0.3px] whitespace-pre-line">{note}</p>
          ) : null}

          <div className="flex gap-3 w-full mt-2">
            <Button
              title="취소"
              variant="solid"
              size="small"
              className="flex-1 h-11"
              onClick={handleClose}
              disabled={submitting}
            />
            <Button
              title={submitting ? "진행 중..." : "확인"}
              variant="icon"
              size="small"
              className="flex-1 h-11 bg-orange-500 hover:bg-orange-600 text-black border-transparent font-bold flex items-center justify-center"
              onClick={handleConfirm}
              disabled={submitting}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
