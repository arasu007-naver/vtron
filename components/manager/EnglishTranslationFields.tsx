"use client";

import React from "react";

export interface EnglishTranslationField {
  key: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** 0 이면 한 줄 입력, 그 이상이면 그 줄 수의 textarea. */
  rows?: number;
}

/**
 * 관리자 폼의 영문 입력란 묶음. 접어 둘 수 있게 `<details>` 로 둔다(docs/db-i18n-design.md 3.5).
 * 한 칸이라도 채워져 있으면 펼친 채로 연다. 비워 둔 칸은 영어 화면에 한국어로 나간다.
 */
export default function EnglishTranslationFields({
  fields,
  disabled,
}: {
  fields: EnglishTranslationField[];
  disabled?: boolean;
}) {
  const filled = fields.filter((field) => field.value.trim() !== "").length;
  const inputClass =
    "w-full bg-white border border-[#E0E3E8] rounded-xl text-xs text-[#101317] focus:outline-none focus:border-zinc-950 transition-colors";

  return (
    <details open={filled > 0} className="rounded-xl border border-[#E0E3E8] px-3 py-2">
      <summary className="cursor-pointer text-[11px] font-semibold text-[#5E6774] select-none">
        English ({filled}/{fields.length})
      </summary>
      <div className="space-y-3 pt-3">
        <p className="text-[10px] text-[#8E96A2]">비워 둔 칸은 영어 화면에 한국어로 나갑니다.</p>
        {fields.map((field) => (
          <div key={field.key} className="space-y-1">
            <label className="block text-[10px] text-[#8E96A2]">{field.label} — English</label>
            {field.rows ? (
              <textarea
                rows={field.rows}
                value={field.value}
                onChange={(e) => field.onChange(e.target.value)}
                className={`${inputClass} p-3 resize-none`}
                disabled={disabled}
              />
            ) : (
              <input
                type="text"
                value={field.value}
                onChange={(e) => field.onChange(e.target.value)}
                className={`${inputClass} h-10 px-3`}
                disabled={disabled}
              />
            )}
          </div>
        ))}
      </div>
    </details>
  );
}
