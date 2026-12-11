"use client";

import React, { useState, useEffect, useRef } from "react";
import { mergeTranslations, translationOf, translationsPatch } from "@/lib/stmx-core/i18n/localize";

import { createQuestionnaireItem, updateQuestionnaireItem, uploadQuestionnaireImage, QuestionnaireItem } from "@/lib/manager/questionnaires-api";

const textQuestionairesOptions = [
  { text: "매우 그렇다.", score: 3 },
  { text: "그렇다.", score: 2 },
  { text: "조금 그렇다.", score: 1 },
  { text: "조금 그렇지 않다.", score: -1 },
  { text: "그렇지 않다.", score: -2 },
  { text: "매우 그렇지 않다.", score: -3 }
];

interface QuestionnaireFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  itemToEdit?: QuestionnaireItem | null;
}

export default function QuestionnaireFormModal({
  isOpen,
  onClose,
  onSuccess,
  itemToEdit,
}: QuestionnaireFormModalProps) {
  // Form Fields State
  const [type, setType] = useState<"text" | "image">("text");
  const [questionNumber, setQuestionNumber] = useState<number>(1);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [isInverse, setIsInverse] = useState(false);
  // 영문 제목. 선택지 영문은 options[].textEn 에 둔다(docs/db-i18n-design.md 3.2).
  // 비워 둔 칸은 영어 화면에 한국어로 나간다.
  const [titleEn, setTitleEn] = useState("");

  // Dynamic Options State
  // options structure: [{ text: "", score: 0, gender: "", imageFile: null, imagePreviewUrl: "", image_url: "" }]
  const [options, setOptions] = useState<any[]>([
    { text: "", score: 0, gender: "", imageFile: null, imagePreviewUrl: "", image_url: "" },
    { text: "", score: 0, gender: "", imageFile: null, imagePreviewUrl: "", image_url: "" }
  ]);

  // UI Flow State
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Handle automatic option generation based on question type when creating new item
  useEffect(() => {
    if (isOpen && !itemToEdit) {
      if (type === "image") {
        setOptions([
          { text: "여성 선택지 1", score: 1, gender: "F", imageFile: null, imagePreviewUrl: "", image_url: "" },
          { text: "여성 선택지 2", score: -1, gender: "F", imageFile: null, imagePreviewUrl: "", image_url: "" },
          { text: "남성 선택지 1", score: 1, gender: "M", imageFile: null, imagePreviewUrl: "", image_url: "" },
          { text: "남성 선택지 2", score: -1, gender: "M", imageFile: null, imagePreviewUrl: "", image_url: "" }
        ]);
      } else {
        setOptions(textQuestionairesOptions.map(o => ({
          text: o.text,
          score: o.score,
          gender: "",
          imageFile: null,
          imagePreviewUrl: "",
          image_url: ""
        })));
      }
    }
  }, [type, isOpen, itemToEdit]);

  // Pre-fill values if editing
  useEffect(() => {
    if (isOpen) {
      if (itemToEdit) {
        setType(itemToEdit.type);
        setQuestionNumber(itemToEdit.question_number);
        setTitle(itemToEdit.title);
        setCategory(itemToEdit.category || "");
        setIsInverse(itemToEdit.is_inverse ?? false);
        setTitleEn(translationOf(itemToEdit.translations, "title", "en") ?? "");

        // Parse options and scores back, preloading image URLs and gender values
        if (itemToEdit.options && Array.isArray(itemToEdit.options)) {
          setOptions(itemToEdit.options.map((opt, idx) => ({
            text: opt.text || "",
            textEn: translationOf(opt.translations, "text", "en") ?? "",
            // 폼에 없는 언어(ja·zh)의 선택지 번역을 저장할 때 이어받으려고 원래 값을 들고 있는다.
            translations: opt.translations,
            score: opt.score !== undefined ? opt.score : 0,
            gender: opt.gender || (idx < 2 ? "F" : "M"),
            imageFile: null,
            image_url: opt.image_url || "",
            imagePreviewUrl: opt.image_url || ""
          })));
        } else {
          setOptions(
            type === "image"
              ? [
                { text: "여성 선택지 1", score: 1, gender: "F", imageFile: null, imagePreviewUrl: "", image_url: "" },
                { text: "여성 선택지 2", score: -1, gender: "F", imageFile: null, imagePreviewUrl: "", image_url: "" },
                { text: "남성 선택지 1", score: 1, gender: "M", imageFile: null, imagePreviewUrl: "", image_url: "" },
                { text: "남성 선택지 2", score: -1, gender: "M", imageFile: null, imagePreviewUrl: "", image_url: "" }
              ]
              : textQuestionairesOptions.map(o => ({
                text: o.text,
                score: o.score,
                gender: "",
                imageFile: null,
                imagePreviewUrl: "",
                image_url: ""
              }))
          );
        }
      }
      if (!itemToEdit) setTitleEn("");
      setErrorMsg("");
    }
  }, [isOpen, itemToEdit]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep a ref of options to clean up blob URLs safely on unmount without re-triggering cleanup on every state change
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  useEffect(() => {
    return () => {
      optionsRef.current.forEach(opt => {
        if (opt.imagePreviewUrl && opt.imagePreviewUrl.startsWith("blob:")) {
          URL.revokeObjectURL(opt.imagePreviewUrl);
        }
      });
    };
  }, []);

  if (!isOpen) return null;

  const handleAddOption = () => {
    setOptions([...options, { text: "", score: 0, imageFile: null, imagePreviewUrl: "", image_url: "" }]);
  };

  const handleRemoveOption = (index: number) => {
    if (options.length <= 1) {
      setErrorMsg("문항 옵션은 최소 1개 이상 존재해야 합니다.");
      return;
    }
    const target = options[index];
    if (target.imagePreviewUrl && target.imagePreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(target.imagePreviewUrl);
    }
    setOptions(options.filter((_, idx) => idx !== index));
  };

  const handleOptionChange = (index: number, key: string, value: any) => {
    const updated = [...options];
    updated[index][key] = value;
    setOptions(updated);
  };

  const handleOptionImageChange = (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      const updated = [...options];

      // Clean up previous blob URL if exists
      if (updated[index].imagePreviewUrl && updated[index].imagePreviewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(updated[index].imagePreviewUrl);
      }

      updated[index].imageFile = file;
      updated[index].imagePreviewUrl = URL.createObjectURL(file);
      setOptions(updated);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    if (!title.trim()) {
      setErrorMsg("설문 문항 질문(Title)을 입력해 주세요.");
      return;
    }

    if (!category) {
      setErrorMsg("카테고리를 선택해 주세요.");
      return;
    }

    setLoading(true);
    setErrorMsg("");

    try {
      // 1. Process options and upload images if needed
      const parsedOptions = [];
      for (let i = 0; i < options.length; i++) {
        const opt = options[i];
        let optImageUrl = opt.image_url;

        // If a new file was selected, upload it
        if (type === "image" && opt.imageFile) {
          optImageUrl = await uploadQuestionnaireImage(opt.imageFile);
        }

        const score = Number(opt.score) || 0;

        // 이미지 선택지의 text("여성 선택지 1")는 관리 화면에만 나오므로 번역하지 않는다.
        // 다만 예전에 넣어 둔 번역이 있으면 지우지 않고 그대로 옮긴다.
        const optTranslations =
          type === "text"
            ? mergeTranslations(opt.translations, "en", { text: opt.textEn?.trim() })
            : opt.translations;

        parsedOptions.push({
          text: opt.text.trim(),
          score: score,
          image_url: type === "image" ? (optImageUrl || undefined) : undefined,
          gender: type === "image" ? (opt.gender || (i < 2 ? "F" : "M")) : undefined,
          ...(optTranslations && Object.keys(optTranslations).length > 0 ? { translations: optTranslations } : {}),
        });
      }

      // 2. Trigger Create or Update (image_url on item level is NULL)
      if (itemToEdit) {
        await updateQuestionnaireItem(itemToEdit.id, {
          type,
          question_number: questionNumber,
          title: title.trim(),
          category: category.trim() || undefined,
          image_url: undefined,
          options: parsedOptions,
          is_inverse: isInverse,
          ...translationsPatch(itemToEdit, mergeTranslations(itemToEdit.translations, "en", { title: titleEn.trim() })),
        });
      } else {
        await createQuestionnaireItem({
          type,
          question_number: questionNumber,
          title: title.trim(),
          category: category.trim() || undefined,
          image_url: undefined,
          options: parsedOptions,
          is_inverse: isInverse,
          ...translationsPatch(null, mergeTranslations(undefined, "en", { title: titleEn.trim() })),
        });
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      console.error("Failed to submit questionnaire item:", err);
      setErrorMsg(err.message || "설문 문항 저장 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl flex flex-col">
        {/* Header */}
        <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold">
              {itemToEdit ? "설문 문항 수정" : "설문 문항 등록"}
            </h3>
            <p className="text-xs text-zinc-400 mt-1">사용자 스타일 판별을 위한 설문 및 대조 선택 항목을 관리합니다.</p>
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Left Column: Metadata Inputs */}
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                {/* Type Selection */}
                <div>
                  <label className="block text-xs font-semibold text-zinc-400 mb-2">
                    문항 유형 *
                  </label>
                  <select
                    className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-xl px-4 text-sm text-white focus:outline-none focus:border-[#FAEA4C] transition-colors"
                    value={type}
                    onChange={(e) => setType(e.target.value as any)}
                    required
                    disabled={loading}
                  >
                    <option value="text">텍스트 문장 선택 (Sentence)</option>
                    <option value="image">이미지 대조 선택 (Outfit Image)</option>
                  </select>
                </div>

                {/* Question Number */}
                <div>
                  <label className="block text-xs font-semibold text-zinc-400 mb-2">
                    문항 번호 *
                  </label>
                  <input
                    type="number"
                    min={1}
                    className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-xl px-4 text-sm text-white focus:outline-none focus:border-[#FAEA4C] transition-colors"
                    value={questionNumber}
                    onChange={(e) => setQuestionNumber(parseInt(e.target.value) || 1)}
                    required
                    disabled={loading}
                  />
                </div>
              </div>

              {/* Category Selection */}
              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-2">
                  카테고리 *
                </label>
                <div className="flex gap-2">
                  {["E/I", "C/T", "S/R", "D/M"].map((cat) => {
                    const isSelected = category === cat;
                    return (
                      <label
                        key={cat}
                        className={`flex-1 h-11 rounded-xl border flex items-center justify-center text-xs font-bold cursor-pointer transition-all active:scale-95 select-none ${isSelected
                          ? "bg-[#FAEA4C] text-[#121318] border-[#FAEA4C] shadow-lg shadow-[#FAEA4C]/10"
                          : "bg-zinc-950 text-zinc-400 border-zinc-800 hover:border-zinc-700 hover:text-white"
                          }`}
                      >
                        <input
                          type="radio"
                          name="category"
                          value={cat}
                          checked={isSelected}
                          onChange={() => setCategory(cat)}
                          disabled={loading}
                          className="sr-only"
                        />
                        {cat}
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Inverse Options Toggle */}
              <div className="flex items-center justify-between p-3.5 bg-zinc-950/70 border border-zinc-800 rounded-xl">
                <div>
                  <span className="block text-xs font-semibold text-white">옵션 순서 반전 (Inverse)</span>
                  <span className="block text-[11px] text-zinc-400 mt-0.5">선택지 옵션을 화면에 역순으로 나열합니다.</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsInverse(!isInverse)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${isInverse ? "bg-amber-400" : "bg-zinc-700"
                    }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-zinc-950 shadow-lg ring-0 transition duration-200 ease-in-out ${isInverse ? "translate-x-5" : "translate-x-0"
                      }`}
                  />
                </button>
              </div>

              {/* Title / Sentence */}
              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-2">
                  질문 본문 (Question Title / Sentence) *
                </label>
                <textarea
                  rows={4}
                  placeholder={type === "text" ? "예: 당신은 새로운 트렌드가 나오면 어떻게 반응하나요?" : "예: 어떤 스타일의 코디가 더 마음에 드나요?"}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-4 text-sm text-white focus:outline-none focus:border-[#FAEA4C] transition-colors resize-none h-[140px]"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>

              {/* Title — English */}
              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-2">
                  질문 본문 — English
                </label>
                <textarea
                  rows={3}
                  placeholder="비워 두면 영어 화면에 한국어로 나갑니다."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-4 text-sm text-white focus:outline-none focus:border-[#FAEA4C] transition-colors resize-none"
                  value={titleEn}
                  onChange={(e) => setTitleEn(e.target.value)}
                  disabled={loading}
                />
              </div>
            </div>

            {/* Right Column: Choices Options Builder (for both text and image types) */}
            <div className="flex flex-col h-full space-y-4">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-zinc-400">
                  선택지 옵션 및 가중치 매핑 (Options)
                </label>
                <button
                  type="button"
                  onClick={handleAddOption}
                  disabled={loading}
                  className="text-xs text-[#FAEA4C] hover:underline font-bold cursor-pointer"
                >
                  + 옵션 추가
                </button>
              </div>

              <div className="space-y-4 flex-grow overflow-y-auto max-h-[350px] pr-2 scrollbar-thin scrollbar-thumb-zinc-800">
                {options.map((opt, idx) => (
                  <div
                    key={idx}
                    className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3 relative group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black text-zinc-500 uppercase">옵션 #{idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveOption(idx)}
                        disabled={loading}
                        className="text-[10px] text-red-400 hover:text-red-300 font-bold cursor-pointer"
                      >
                        삭제
                      </button>
                    </div>

                    {/* Option Text */}
                    <div>
                      <input
                        type="text"
                        placeholder="선택지 텍스트 문구"
                        className="w-full h-9 bg-zinc-900 border border-zinc-800 rounded-lg px-3 text-xs text-white focus:outline-none focus:border-[#FAEA4C] transition-colors"
                        value={opt.text}
                        onChange={(e) => handleOptionChange(idx, "text", e.target.value)}
                        required
                        disabled={loading}
                      />
                    </div>

                    {/* Option Text — English (글 문항만) */}
                    {type === "text" && (
                      <div>
                        <input
                          type="text"
                          placeholder="English (비워 두면 한국어로 나갑니다)"
                          className="w-full h-9 bg-zinc-900 border border-zinc-800 rounded-lg px-3 text-xs text-white focus:outline-none focus:border-[#FAEA4C] transition-colors"
                          value={opt.textEn ?? ""}
                          onChange={(e) => handleOptionChange(idx, "textEn", e.target.value)}
                          disabled={loading}
                        />
                      </div>
                    )}

                    {/* Score (number) */}
                    <div>
                      <input
                        type="number"
                        placeholder="문항별 점수 (숫자) 예: 2"
                        className="w-full h-9 bg-zinc-900 border border-zinc-800 rounded-lg px-3 text-xs text-emerald-400 focus:outline-none focus:border-[#FAEA4C] transition-colors font-mono"
                        value={opt.score}
                        onChange={(e) => handleOptionChange(idx, "score", e.target.value === "" ? "" : Number(e.target.value))}
                        required
                        disabled={loading}
                      />
                    </div>

                    {/* Image-specific fields (only for image type) */}
                    {type === "image" && (
                      <>
                        {/* Option gender selection */}
                        <div>
                          <select
                            className="w-full h-9 bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 text-xs text-white focus:outline-none focus:border-[#FAEA4C] transition-colors"
                            value={opt.gender || "F"}
                            onChange={(e) => handleOptionChange(idx, "gender", e.target.value)}
                            required
                            disabled={loading}
                          >
                            <option value="F">여성용 옵션 (Female - F)</option>
                            <option value="M">남성용 옵션 (Male - M)</option>
                          </select>
                        </div>

                        {/* Option-level image file input */}
                        <div className="space-y-2 pt-1">
                          <label className="block text-[10px] font-semibold text-zinc-400">옵션 비교 이미지 *</label>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleOptionImageChange(idx, e)}
                            className="w-full text-[10px] text-zinc-400 file:mr-2 file:py-1 file:px-2 file:rounded-md file:border-0 file:text-[10px] file:bg-zinc-800 file:text-white hover:file:bg-zinc-700 file:cursor-pointer"
                            disabled={loading}
                            required={!opt.image_url}
                          />
                          {opt.imagePreviewUrl ? (
                            <div className="aspect-video w-full rounded-lg overflow-hidden relative bg-zinc-900 border border-zinc-800">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={opt.imagePreviewUrl}
                                alt={`Option ${idx + 1}`}
                                className="absolute inset-0 w-full h-full object-cover"
                              />
                            </div>
                          ) : null}
                        </div>
                      </>
                    )}
                  </div>
                ))}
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
              {loading ? "저장 중..." : (itemToEdit ? "저장하기" : "등록하기")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
