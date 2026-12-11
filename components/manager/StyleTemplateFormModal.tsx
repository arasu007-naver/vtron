"use client";

import React, { useState, useEffect } from "react";
import { supabase, type DbResult } from "@/lib/manager/browser-supabase";
import type { Session } from "@/lib/manager/browser-supabase";
import { upsertStyleTemplate, uploadStyleTemplateImage } from "@/lib/manager/style-api";
import { DEFAULT_LOCALE, LOCALE_LABELS, TRANSLATED_LOCALES, type Locale } from "@/lib/stmx-core/i18n/config";
import { rowLocaleOf } from "@/lib/stmx-core/i18n/localize";

interface StyleTemplateFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  defaultStyleCode?: string;
  styleCodes: string[];
}

interface SlotType {
  ages: string;
  gender: string;
  label: string;
}

/*
 * 연령대별 카드 아트 칸. 카드 아트는 두 벌뿐이다 — 25세 미만, 그리고 그 위
 * (25~29·30대·40대·50대 이상)가 함께 쓰는 30s 칸([[styleCardAgesFor]]).
 */
const SLOTS: SlotType[] = [
  { ages: "25_below", gender: "female", label: "여성 - 25세 미만" },
  { ages: "30s", gender: "female", label: "여성 - 25세 이상" },
  { ages: "25_below", gender: "male", label: "남성 - 25세 미만" },
  { ages: "30s", gender: "male", label: "남성 - 25세 이상" },
];

/**
 * 카드를 올릴 수 있는 언어. 카드 이미지에는 글자가 그려져 있어 언어마다 따로 둔다
 * (`style_templates.locale`). 번역을 입력받는 언어([[TRANSLATED_LOCALES]])와 같이 연다.
 */
const CARD_LOCALES: readonly Locale[] = [DEFAULT_LOCALE, ...TRANSLATED_LOCALES];

export default function StyleTemplateFormModal({
  isOpen,
  onClose,
  onSuccess,
  defaultStyleCode,
  styleCodes,
}: StyleTemplateFormModalProps) {
  const [session, setSession] = useState<Session | null>(null);

  // Form Fields State
  const [styleCode, setStyleCode] = useState("");
  const [locale, setLocale] = useState<Locale>(DEFAULT_LOCALE);
  
  // 8 slots states
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [previews, setPreviews] = useState<Record<string, string | null>>({});
  const [existingUrls, setExistingUrls] = useState<Record<string, string | null>>({});

  // UI Flow State
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Manage image preview memory
  useEffect(() => {
    return () => {
      // Revoke all object URLs to prevent leaks
      Object.values(previews).forEach((url) => {
        if (url) URL.revokeObjectURL(url);
      });
    };
  }, [previews]);

  // Set default values on open
  useEffect(() => {
    if (isOpen) {
      setStyleCode(defaultStyleCode || styleCodes[0] || "");
      setLocale(DEFAULT_LOCALE);
      setFiles({});
      setPreviews((prev) => {
        Object.values(prev).forEach((url) => {
          if (url) URL.revokeObjectURL(url);
        });
        return {};
      });
      setExistingUrls({});
      setErrorMsg("");
    }
  }, [isOpen, defaultStyleCode, styleCodes]);

  // Fetch existing templates for selected styleCode + 언어
  useEffect(() => {
    if (isOpen && styleCode) {
      supabase
        .from("style_templates")
        .select("*")
        .eq("style_code", styleCode.toUpperCase())
        .then(({ data, error }: DbResult) => {
          if (error) {
            console.error("Failed to load existing templates:", error);
          } else if (data) {
            const mapped: Record<string, string> = {};
            data.forEach((item: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
              // 고른 언어의 카드만 "기존 등록됨" 으로 보여 준다.
              if (rowLocaleOf(item) !== locale) return;
              const key = `${item.ages}_${item.gender}`;
              mapped[key] = item.imageUrl;
            });
            setExistingUrls(mapped);
          }
        });
    }
  }, [isOpen, styleCode, locale]);

  // Get active session
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });
  }, [isOpen]);

  if (!isOpen) return null;

  /** 언어를 바꾸면 고른 파일을 비운다 — 한국어용으로 고른 파일이 영문 칸에 올라가면 안 된다. */
  const handleLocaleChange = (next: Locale) => {
    if (next === locale) return;
    setFiles({});
    setPreviews((prev) => {
      Object.values(prev).forEach((url) => {
        if (url) URL.revokeObjectURL(url);
      });
      return {};
    });
    // 앞 언어의 "기존 등록됨" 표시가 새 목록이 올 때까지 남지 않게 비운다.
    setExistingUrls({});
    setLocale(next);
  };

  const handleSlotFileChange = (ages: string, gender: string, file: File | null) => {
    const key = `${ages}_${gender}`;
    setFiles((prev) => ({ ...prev, [key]: file }));

    // Manage preview URL
    if (previews[key]) {
      URL.revokeObjectURL(previews[key]!);
    }
    if (file) {
      const objectUrl = URL.createObjectURL(file);
      setPreviews((prev) => ({ ...prev, [key]: objectUrl }));
    } else {
      setPreviews((prev) => ({ ...prev, [key]: null }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    if (!styleCode) {
      setErrorMsg("대상 스타일 코드를 선택해 주세요.");
      return;
    }

    // Find slots where a new file was chosen
    const slotsToUpload = SLOTS.filter((slot) => {
      const key = `${slot.ages}_${slot.gender}`;
      return !!files[key];
    });

    if (slotsToUpload.length === 0) {
      setErrorMsg("새롭게 추가되거나 변경된 이미지 파일이 없습니다.");
      return;
    }

    setLoading(true);
    setErrorMsg("");

    try {
      for (const slot of slotsToUpload) {
        const key = `${slot.ages}_${slot.gender}`;
        const file = files[key]!;

        // 1. Upload file using API
        const imageUrl = await uploadStyleTemplateImage(styleCode, slot.ages, slot.gender, file, locale);

        // 2. Upsert template mapping in database
        await upsertStyleTemplate({
          style_code: styleCode,
          ages: slot.ages,
          gender: slot.gender,
          imageUrl,
          written_by: session?.user?.id || null,
          locale,
        });
      }

      // Clear states
      setFiles({});
      setPreviews((prev) => {
        Object.values(prev).forEach((url) => {
          if (url) URL.revokeObjectURL(url);
        });
        return {};
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      console.error("Style templates registration failed:", err);
      setErrorMsg(err.message || "템플릿 등록 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-6">
      {/* Width expanded to 1.8x: max-w-[1500px] w-full */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-[1500px] w-full max-h-[92vh] overflow-y-auto shadow-2xl flex flex-col">
        {/* Header */}
        <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold">이미지 템플릿 일괄 등록</h3>
            <p className="text-xs text-zinc-400 mt-1">연령대 및 성별 맞춤형 카드 디자인 이미지 8개를 일괄로 확인하고 업로드합니다.</p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6 flex-grow">
          {errorMsg ? (
            <div className="text-sm font-semibold text-red-400 bg-red-950/20 border border-red-900/40 rounded-xl p-4">
              {errorMsg}
            </div>
          ) : null}

          {/* Target Style Code + 언어 */}
          <div className="flex flex-wrap gap-4">
          <div className="bg-zinc-950 p-5 rounded-xl border border-zinc-800/80 max-w-md flex-1 min-w-[240px]">
            <label className="block text-xs font-bold text-zinc-400 mb-2 uppercase tracking-wider">
              대상 스타일 코드 *
            </label>
            <select
              className="w-full h-11 bg-zinc-900 border border-zinc-800 rounded-xl px-4 text-sm text-white focus:outline-none focus:border-[#FAEA4C] transition-colors cursor-pointer"
              value={styleCode}
              onChange={(e) => setStyleCode(e.target.value)}
              required
              disabled={loading}
            >
              <option value="">스타일 선택</option>
              {styleCodes.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-zinc-950 p-5 rounded-xl border border-zinc-800/80 max-w-md flex-1 min-w-[240px]">
            <label className="block text-xs font-bold text-zinc-400 mb-2 uppercase tracking-wider">
              카드 언어 *
            </label>
            <select
              className="w-full h-11 bg-zinc-900 border border-zinc-800 rounded-xl px-4 text-sm text-white focus:outline-none focus:border-[#FAEA4C] transition-colors cursor-pointer"
              value={locale}
              onChange={(e) => handleLocaleChange(e.target.value as Locale)}
              disabled={loading}
            >
              {CARD_LOCALES.map((code) => (
                <option key={code} value={code}>
                  {LOCALE_LABELS[code]}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-zinc-500 mt-2">
              카드에 그려진 글자의 언어입니다. 그 언어의 카드가 없으면 화면은 한국어 카드를 씁니다.
            </p>
          </div>
          </div>

          {/* Grid Area: 8 slots, 2 rows (Female first, then Male) */}
          <div className="space-y-6">
            {/* Female Row */}
            <div>
              <h4 className="text-sm font-bold text-[#FF0099] mb-3 flex items-center gap-2">
                <span>♀</span> 여성 스타일 템플릿 (Female)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {SLOTS.filter((s) => s.gender === "female").map((slot) => {
                  const key = `${slot.ages}_${slot.gender}`;
                  const preview = previews[key];
                  const existing = existingUrls[key];
                  return (
                    <div key={key} className="bg-zinc-950 border border-zinc-800/60 rounded-2xl p-4 flex flex-col space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-zinc-300">{slot.label}</span>
                        {existing && !preview && (
                          <span className="text-[10px] bg-green-500/10 text-green-400 px-2.5 py-0.5 rounded-full border border-green-500/20 font-black">기존 등록됨</span>
                        )}
                        {preview && (
                          <span className="text-[10px] bg-[#9747FF]/10 text-[#9747FF] px-2.5 py-0.5 rounded-full border border-[#9747FF]/20 font-black">변경됨</span>
                        )}
                      </div>
                      
                      <div className="h-[220px] bg-zinc-900/60 border border-zinc-800/80 rounded-xl relative overflow-hidden flex flex-col items-center justify-center">
                        {preview ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={preview} alt={slot.label} className="absolute inset-0 w-full h-full object-cover" />
                        ) : existing ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={existing} alt={slot.label} className="absolute inset-0 w-full h-full object-cover opacity-80" />
                        ) : (
                          <div className="text-center space-y-1.5 p-4">
                            <span className="text-xl text-zinc-700 block">📸</span>
                            <p className="text-[10px] text-zinc-500 font-bold uppercase">선택된 이미지 없음</p>
                          </div>
                        )}
                      </div>

                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null;
                          handleSlotFileChange(slot.ages, slot.gender, file);
                        }}
                        className="w-full text-[11px] text-zinc-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:bg-zinc-850 file:text-zinc-300 hover:file:bg-zinc-700 file:cursor-pointer transition-colors"
                        disabled={loading}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Male Row */}
            <div>
              <h4 className="text-sm font-bold text-[#9747FF] mb-3 flex items-center gap-2">
                <span>♂</span> 남성 스타일 템플릿 (Male)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {SLOTS.filter((s) => s.gender === "male").map((slot) => {
                  const key = `${slot.ages}_${slot.gender}`;
                  const preview = previews[key];
                  const existing = existingUrls[key];
                  return (
                    <div key={key} className="bg-zinc-950 border border-zinc-800/60 rounded-2xl p-4 flex flex-col space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-zinc-300">{slot.label}</span>
                        {existing && !preview && (
                          <span className="text-[10px] bg-green-500/10 text-green-400 px-2.5 py-0.5 rounded-full border border-green-500/20 font-black">기존 등록됨</span>
                        )}
                        {preview && (
                          <span className="text-[10px] bg-[#9747FF]/10 text-[#9747FF] px-2.5 py-0.5 rounded-full border border-[#9747FF]/20 font-black">변경됨</span>
                        )}
                      </div>
                      
                      <div className="h-[220px] bg-zinc-900/60 border border-zinc-800/80 rounded-xl relative overflow-hidden flex flex-col items-center justify-center">
                        {preview ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={preview} alt={slot.label} className="absolute inset-0 w-full h-full object-cover" />
                        ) : existing ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={existing} alt={slot.label} className="absolute inset-0 w-full h-full object-cover opacity-80" />
                        ) : (
                          <div className="text-center space-y-1.5 p-4">
                            <span className="text-xl text-zinc-700 block">📸</span>
                            <p className="text-[10px] text-zinc-500 font-bold uppercase">선택된 이미지 없음</p>
                          </div>
                        )}
                      </div>

                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null;
                          handleSlotFileChange(slot.ages, slot.gender, file);
                        }}
                        className="w-full text-[11px] text-zinc-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:bg-zinc-850 file:text-zinc-300 hover:file:bg-zinc-700 file:cursor-pointer transition-colors"
                        disabled={loading}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Footer buttons */}
          <div className="flex items-center justify-end space-x-3 pt-4 border-t border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-5 h-11 rounded-xl text-sm font-semibold border border-zinc-700 text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-6 h-11 rounded-xl text-sm font-bold bg-[#FAEA4C] text-[#121318] hover:bg-[#FAEA4C]/90 active:scale-95 transition-all flex items-center justify-center cursor-pointer disabled:bg-zinc-800 disabled:text-zinc-500"
            >
              {loading ? "일괄 등록 중..." : "일괄 등록/수정 완료"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
