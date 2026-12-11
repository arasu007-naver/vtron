"use client";

import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/manager/browser-supabase";
import type { Session } from "@/lib/manager/browser-supabase";
import { mergeTranslations, translationOf, translationsPatch } from "@/lib/stmx-core/i18n/localize";

import { createStyleCode, updateStyleCode } from "@/lib/manager/style-api";

/** 번역을 입력받는 필드. lib/api.ts 의 STYLE_CODE_TRANSLATED_FIELDS 와 같은 목록이다. */
type TranslatedField = "sub_title" | "definition" | "description" | "analysis";
type TranslatedValues = Record<TranslatedField, string>;
const EMPTY_TRANSLATION: TranslatedValues = { sub_title: "", definition: "", description: "", analysis: "" };

/** 빈 줄을 뺀 줄 수. 결과 화면은 analysis 를 줄마다 trait 하나로 나눈다. */
function lineCount(text: string) {
  return text.split("\n").filter((line) => line.trim().length > 0).length;
}

interface StyleCodeFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  styleToEdit?: any;
}

export default function StyleCodeFormModal({
  isOpen,
  onClose,
  onSuccess,
  styleToEdit,
}: StyleCodeFormModalProps) {
  const [session, setSession] = useState<Session | null>(null);

  // Form Fields State
  const [styleCode, setStyleCode] = useState("");
  const [name, setName] = useState("");
  const [subTitle, setSubTitle] = useState("");
  const [definition, setDefinition] = useState("");
  const [description, setDescription] = useState("");
  const [analysis, setAnalysis] = useState("");
  const [etc, setEtc] = useState("");
  // 영문 — 한국어가 원문이고, 비워 둔 칸은 화면에 한국어로 나간다(docs/db-i18n-design.md 3.1).
  const [lang, setLang] = useState<"ko" | "en">("ko");
  const [en, setEn] = useState<TranslatedValues>(EMPTY_TRANSLATION);
  const setEnField = (field: TranslatedField, value: string) => setEn((prev) => ({ ...prev, [field]: value }));

  // UI Flow State
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Pre-fill values if editing
  useEffect(() => {
    if (isOpen) {
      if (styleToEdit) {
        setStyleCode(styleToEdit.style_code || "");
        setName(styleToEdit.name || "");
        setSubTitle(styleToEdit.sub_title || "");
        setDefinition(styleToEdit.definition || "");
        setDescription(styleToEdit.description || "");
        setAnalysis(styleToEdit.analysis || "");
        setEtc(styleToEdit.etc ? JSON.stringify(styleToEdit.etc, null, 2) : "");
        setEn({
          sub_title: translationOf(styleToEdit.translations, "sub_title", "en") ?? "",
          definition: translationOf(styleToEdit.translations, "definition", "en") ?? "",
          description: translationOf(styleToEdit.translations, "description", "en") ?? "",
          analysis: translationOf(styleToEdit.translations, "analysis", "en") ?? "",
        });
      } else {
        setStyleCode("");
        setName("");
        setSubTitle("");
        setDefinition("");
        setDescription("");
        setAnalysis("");
        setEtc("");
        setEn(EMPTY_TRANSLATION);
      }
      setLang("ko");
      setErrorMsg("");
    }
  }, [isOpen, styleToEdit]);

  // Get active session
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    // Validation checks
    const cleanedCode = styleCode.trim();
    if (cleanedCode.length !== 4) {
      setErrorMsg("스타일 코드는 반드시 4자리 문자여야 합니다. (예: ECSM)");
      return;
    }

    // 영문 analysis 도 한국어와 같은 줄 수여야 결과 화면의 trait 개수가 같다.
    const enAnalysis = en.analysis.trim();
    if (enAnalysis && lineCount(enAnalysis) !== lineCount(analysis.trim())) {
      setLang("en");
      setErrorMsg(
        `영문 스타일 분석은 한국어와 같은 줄 수여야 합니다. (한국어 ${lineCount(analysis.trim())}줄 · 영문 ${lineCount(enAnalysis)}줄)`
      );
      return;
    }

    setLoading(true);
    setErrorMsg("");

    try {
      // Parse ETC JSON
      let parsedEtc = {};
      if (etc.trim()) {
        try {
          parsedEtc = JSON.parse(etc);
        } catch {
          throw new Error("기타(ETC) JSON 포맷이 올바르지 않습니다.");
        }
      }

      // 폼에 없는 언어(ja·zh)의 기존 번역은 그대로 이어받는다.
      const translations = mergeTranslations(styleToEdit?.translations, "en", {
        sub_title: en.sub_title.trim(),
        definition: en.definition.trim(),
        description: en.description.trim(),
        analysis: enAnalysis,
      });

      if (styleToEdit) {
        // Edit Mode: Update master style code
        await updateStyleCode(styleToEdit.style_code, {
          name: name.trim(),
          sub_title: subTitle.trim(),
          definition: definition.trim(),
          description: description.trim(),
          analysis: analysis.trim(),
          etc: parsedEtc,
          ...translationsPatch(styleToEdit, translations),
        });
      } else {
        // Create Mode: Insert master style code
        await createStyleCode({
          style_code: cleanedCode.toUpperCase(),
          name: name.trim(),
          sub_title: subTitle.trim(),
          definition: definition.trim(),
          description: description.trim(),
          analysis: analysis.trim(),
          etc: parsedEtc,
          ...translationsPatch(null, translations),
          written_by: session?.user?.id || null,
        });
      }

      // Reset form
      setStyleCode("");
      setName("");
      setSubTitle("");
      setDefinition("");
      setDescription("");
      setAnalysis("");
      setEtc("");
      setEn(EMPTY_TRANSLATION);

      onSuccess();
      onClose();
    } catch (err: any) {
      console.error("Style Code operations failed:", err);
      setErrorMsg(err.message || "스타일 코드 등록/수정 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl flex flex-col">
        {/* Header */}
        <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold">
              {styleToEdit ? "스타일 마스터 수정" : "스타일 마스터 등록"}
            </h3>
            <p className="text-xs text-zinc-400 mt-1">
              {styleToEdit ? "선택된 스타일 마스터의 텍스트 필드를 수정합니다." : "새로운 16가지 스타일 코드 마스터 정보를 생성합니다."}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 flex-grow">
          {errorMsg ? (
            <div className="text-sm font-semibold text-red-400 bg-red-950/20 border border-red-900/40 rounded-xl p-4">
              {errorMsg}
            </div>
          ) : null}

          {/* 언어 탭 — 한국어(원문) | English(번역) */}
          <div className="flex gap-2">
            {(["ko", "en"] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                className={`px-4 h-9 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  lang === code ? "bg-[#FAEA4C] text-[#121318]" : "bg-zinc-800 text-zinc-400 hover:text-white"
                }`}
              >
                {code === "ko" ? "한국어" : "English"}
              </button>
            ))}
          </div>

          {lang === "en" ? (
            <div className="space-y-5">
              <p className="text-xs text-zinc-500">
                비워 둔 칸은 영어 화면에 한국어로 나갑니다. 스타일 분석은 한국어와 같은 줄 수로 적어 주세요.
              </p>
              {(
                [
                  ["sub_title", "부제목 (Sub Title)", 1, subTitle],
                  ["definition", "정의 (Definition)", 2, definition],
                  ["description", "상세 설명 (Description)", 3, description],
                  ["analysis", "스타일 분석 (Analysis)", 4, analysis],
                ] as const
              ).map(([field, label, rows, original]) => (
                <div key={field}>
                  <label className="block text-xs font-semibold text-zinc-400 mb-2">
                    {label} — English
                  </label>
                  <textarea
                    rows={rows}
                    placeholder={original || ""}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-4 text-sm text-white focus:outline-none focus:border-[#FAEA4C] transition-colors resize-none"
                    value={en[field]}
                    onChange={(e) => setEnField(field, e.target.value)}
                    disabled={loading}
                  />
                </div>
              ))}
            </div>
          ) : null}

          <div className={lang === "ko" ? "space-y-5" : "hidden"}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Style Code (4-char) */}
            <div>
              <label className="block text-xs font-semibold text-zinc-400 mb-2">
                스타일 코드 (4자리) *
              </label>
              <input
                type="text"
                maxLength={4}
                placeholder="ECSM"
                className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-xl px-4 text-sm text-white focus:outline-none focus:border-[#FAEA4C] transition-colors uppercase disabled:opacity-50"
                value={styleCode}
                onChange={(e) => setStyleCode(e.target.value)}
                required
                disabled={loading || !!styleToEdit}
              />
            </div>

            {/* Name */}
            <div>
              <label className="block text-xs font-semibold text-zinc-400 mb-2">
                이름 (Name)
              </label>
              <input
                type="text"
                placeholder="Style Master"
                className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-xl px-4 text-sm text-white focus:outline-none focus:border-[#FAEA4C] transition-colors"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={loading}
              />
            </div>
          </div>

          {/* Sub Title */}
          <div>
            <label className="block text-xs font-semibold text-zinc-400 mb-2">
              부제목 (Sub Title)
            </label>
            <input
              type="text"
              placeholder="디자인이 특별해서? 나니까 특별해 보이는 거야."
              className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-xl px-4 text-sm text-white focus:outline-none focus:border-[#FAEA4C] transition-colors"
              value={subTitle}
              onChange={(e) => setSubTitle(e.target.value)}
              disabled={loading}
            />
          </div>

          {/* Definition */}
          <div>
            <label className="block text-xs font-semibold text-zinc-400 mb-2">
              정의 (Definition)
            </label>
            <textarea
              rows={2}
              placeholder="스타일 코드가 내포하고 있는 핵심 정의를 요약해 주세요."
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-4 text-sm text-white focus:outline-none focus:border-[#FAEA4C] transition-colors resize-none"
              value={definition}
              onChange={(e) => setDefinition(e.target.value)}
              disabled={loading}
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-zinc-400 mb-2">
              상세 설명 (Description)
            </label>
            <textarea
              rows={3}
              placeholder="이 스타일 유형에 관한 상세 특성 및 성향을 기술해 주세요."
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-4 text-sm text-white focus:outline-none focus:border-[#FAEA4C] transition-colors resize-none"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={loading}
            />
          </div>

          {/* Analysis */}
          <div>
            <label className="block text-xs font-semibold text-zinc-400 mb-2">
              스타일 분석 (Analysis)
            </label>
            <textarea
              rows={3}
              placeholder="이 스타일 유저들의 쇼핑 유형 및 패션 트렌드 선호도를 요약해 주세요."
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-4 text-sm text-white focus:outline-none focus:border-[#FAEA4C] transition-colors resize-none"
              value={analysis}
              onChange={(e) => setAnalysis(e.target.value)}
              disabled={loading}
            />
          </div>

          {/* ETC JSON */}
          <div>
            <label className="block text-xs font-semibold text-zinc-400 mb-2">
              기타 파라미터 (JSON)
            </label>
            <input
              type="text"
              placeholder='{ "dominantColor": "#4E51EB", "scores": [8, 5, 9, 3] }'
              className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-xl px-4 text-sm text-white focus:outline-none focus:border-[#FAEA4C] transition-colors"
              value={etc}
              onChange={(e) => setEtc(e.target.value)}
              disabled={loading}
            />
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
              {loading ? "저장 중..." : (styleToEdit ? "저장하기" : "등록하기")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
