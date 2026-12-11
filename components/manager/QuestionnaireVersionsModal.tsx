"use client";

import React, { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/manager/browser-supabase";
import type { QuestionnaireItem } from "@/lib/manager/questionnaires-api";

export interface QuestionnaireVersionRecord {
  version: number;
  label: string | null;
  status: "draft" | "active" | "archived";
  questionnaires: any[];
  axis_bounds: Record<string, number>;
  score_bands?: Record<string, any>;
  code_threshold: number;
  activated_at: string | null;
  created_at: string;
}

interface QuestionnaireVersionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const PAGE_SIZE = 5;

export default function QuestionnaireVersionsModal({
  isOpen,
  onClose,
  onSuccess,
}: QuestionnaireVersionsModalProps) {
  const [versions, setVersions] = useState<QuestionnaireVersionRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Selected version number for restoration
  const [selectedVersionNum, setSelectedVersionNum] = useState<number | null>(null);

  // Accordion expanded version number (for item preview)
  const [expandedVersionNum, setExpandedVersionNum] = useState<number | null>(null);
  const [previewFilter, setPreviewFilter] = useState<"all" | "text" | "image">("all");

  // Restoring state
  const [restoring, setRestoring] = useState(false);

  // Fetch paginated versions
  const fetchVersions = useCallback(async (page: number) => {
    setLoading(true);
    setErrorMsg("");
    try {
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      // Fetch total count and paginated rows
      const { data, count, error } = await supabase
        .from("questionnaire_versions")
        .select("*", { count: "exact" })
        .order("version", { ascending: false })
        .range(from, to);

      if (error) {
        throw error;
      }

      setVersions(data || []);
      setTotalCount(count || 0);

      // Auto-select first version if none selected
      if (data && data.length > 0) {
        setSelectedVersionNum((prev) => (prev !== null ? prev : data[0].version));
      }
    } catch (err: any) {
      console.error("Failed to fetch questionnaire_versions:", err);
      setErrorMsg(err.message || "버전 목록을 불러오는데 실패했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setCurrentPage(1);
      setSelectedVersionNum(null);
      setExpandedVersionNum(null);
      setErrorMsg("");
      fetchVersions(1);
    }
  }, [isOpen, fetchVersions]);

  const handlePageChange = (newPage: number) => {
    setCurrentPage(newPage);
    fetchVersions(newPage);
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  // Toggle item preview accordion
  const handleToggleExpand = (versionNum: number) => {
    setExpandedVersionNum((prev) => (prev === versionNum ? null : versionNum));
  };

  // Execute restore by overwriting questionnaire_items with selected version's snapshot
  const handleRestore = async () => {
    if (selectedVersionNum === null || restoring) return;

    let targetVersion: QuestionnaireVersionRecord | undefined = versions.find(
      (v) => v.version === selectedVersionNum
    );

    setRestoring(true);
    setErrorMsg("");

    try {
      if (!targetVersion) {
        const { data, error } = await supabase
          .from("questionnaire_versions")
          .select("*")
          .eq("version", selectedVersionNum)
          .single();

        if (error || !data) {
          throw new Error("선택한 버전 정보를 찾을 수 없습니다.");
        }
        targetVersion = data as QuestionnaireVersionRecord;
      }

      if (!targetVersion) {
        throw new Error("선택한 버전 정보를 찾을 수 없습니다.");
      }

      const snapshotItems: QuestionnaireItem[] = Array.isArray(targetVersion.questionnaires)
        ? (targetVersion.questionnaires as QuestionnaireItem[])
        : [];

      if (snapshotItems.length === 0) {
        throw new Error(`버전 v${targetVersion.version} 에 저장된 문항 데이터가 없습니다.`);
      }

      // Prepare cleaned rows for questionnaire_items
      const cleanedRows = snapshotItems.map((item) => ({
        type: item.type,
        question_number: Number(item.question_number),
        title: item.title,
        category: item.category || null,
        image_url: item.image_url || null,
        options: Array.isArray(item.options) ? item.options : [],
        // 번역도 작업본으로 되돌린다. 선택지 번역은 options 안에 함께 들어 있다.
        // 번역이 없는 옛 백업·버전이면 싣지 않는다(마이그레이션 전 DB 에서도 복구가 돌게).
        ...((item as { translations?: unknown }).translations
          ? { translations: (item as { translations?: unknown }).translations }
          : {}),
      }));

      // 1. Delete existing questionnaire_items
      const { error: deleteError } = await supabase
        .from("questionnaire_items")
        .delete()
        .eq("site", "stmx");

      if (deleteError) {
        throw new Error(`기존 문항 삭제 실패: ${deleteError.message}`);
      }

      // 2. Insert restored questionnaire_items
      const { error: insertError } = await supabase
        .from("questionnaire_items")
        .insert(cleanedRows);

      if (insertError) {
        throw new Error(`문항 복구 저장 실패: ${insertError.message}`);
      }

      alert(
        `버전 v${targetVersion.version}의 문항 데이터(${cleanedRows.length}개)로 성공적으로 덮어쓰기 복구되었습니다!`
      );

      onSuccess();
      onClose();
    } catch (err: any) {
      console.error("Failed to restore version items:", err);
      setErrorMsg(err.message || "버전 복구 중 오류가 발생했습니다.");
    } finally {
      setRestoring(false);
    }
  };

  if (!isOpen) return null;

  const selectedVersionObj = versions.find((v) => v.version === selectedVersionNum);

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="p-6 border-b border-zinc-800 flex items-center justify-between shrink-0 bg-zinc-900/90">
          <div>
            <div className="flex items-center space-x-2">
              <span className="text-xl">📜</span>
              <h3 className="text-lg font-bold text-white">설문 버전 조회 (questionnaire_versions)</h3>
            </div>
            <p className="text-xs text-zinc-400 mt-1">
              등록된 설문 버전 대장 목록을 조회하고, 선택한 버전의 문항으로 현재 설문을 덮어쓰기 복구합니다.
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={restoring}
            className="w-8 h-8 rounded-full bg-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        {/* Warning Banner */}
        <div className="px-6 py-2.5 bg-amber-950/30 border-b border-amber-900/40 flex items-center space-x-2 text-xs text-amber-300 shrink-0">
          <span className="text-sm">⚠️</span>
          <span>
            <strong>복구 시 주의:</strong> &apos;복구&apos; 버튼을 누르면 현재 등록된 설문 문항이 삭제되고 선택한 버전의 문항들로 즉시 덮어쓰기 됩니다.
          </span>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-grow space-y-4 scrollbar-thin scrollbar-thumb-zinc-800">
          {errorMsg && (
            <div className="text-sm font-semibold text-red-400 bg-red-950/30 border border-red-900/50 rounded-xl p-4 flex items-center justify-between">
              <span>{errorMsg}</span>
              <button
                onClick={() => setErrorMsg("")}
                className="text-xs text-red-400 hover:text-red-200 underline ml-2 cursor-pointer"
              >
                닫기
              </button>
            </div>
          )}

          {loading ? (
            <div className="py-20 text-center space-y-3">
              <div className="w-8 h-8 border-2 border-zinc-700 border-t-[#FAEA4C] rounded-full animate-spin mx-auto" />
              <p className="text-sm text-zinc-400">버전 대장 데이터를 불러오는 중...</p>
            </div>
          ) : versions.length === 0 ? (
            <div className="py-20 text-center space-y-3 border border-zinc-800 border-dashed rounded-xl bg-zinc-950/50">
              <span className="text-4xl">📜</span>
              <p className="text-sm font-bold text-zinc-300">등록된 버전이 없습니다.</p>
              <p className="text-xs text-zinc-500">
                &apos;새 설문 시작&apos;을 실행하면 새 버전이 대장에 자동 등록됩니다.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-zinc-400 font-semibold mb-1">
                <span>
                  버전 목록 (총 {totalCount}개 버전 중 {(currentPage - 1) * PAGE_SIZE + 1}-
                  {Math.min(currentPage * PAGE_SIZE, totalCount)})
                </span>
                <button
                  onClick={() => fetchVersions(currentPage)}
                  disabled={loading}
                  className="text-zinc-400 hover:text-zinc-200 flex items-center space-x-1 cursor-pointer"
                >
                  <span>↻</span>
                  <span>새로고침</span>
                </button>
              </div>

              {/* Version Rows */}
              {versions.map((ver) => {
                const isSelected = selectedVersionNum === ver.version;
                const isExpanded = expandedVersionNum === ver.version;
                const rawItems = Array.isArray(ver.questionnaires) ? ver.questionnaires : [];
                const itemCount = rawItems.length;

                // Format timestamp
                const dateVal = ver.activated_at || ver.created_at;
                const dateObj = new Date(dateVal);
                const formattedDate = !isNaN(dateObj.getTime())
                  ? `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, "0")}-${String(
                      dateObj.getDate()
                    ).padStart(2, "0")} ${String(dateObj.getHours()).padStart(2, "0")}:${String(
                      dateObj.getMinutes()
                    ).padStart(2, "0")}`
                  : dateVal;

                // Status Badge Color
                const statusBadge =
                  ver.status === "active" ? (
                    <span className="bg-emerald-950/70 text-emerald-400 border border-emerald-900/60 text-[10px] font-black uppercase px-2 py-0.5 rounded">
                      ● ACTIVE (활성)
                    </span>
                  ) : ver.status === "draft" ? (
                    <span className="bg-amber-950/70 text-amber-400 border border-amber-900/60 text-[10px] font-black uppercase px-2 py-0.5 rounded">
                      DRAFT
                    </span>
                  ) : (
                    <span className="bg-zinc-800 text-zinc-400 border border-zinc-700 text-[10px] font-bold uppercase px-2 py-0.5 rounded">
                      ARCHIVED (보관)
                    </span>
                  );

                // Filtered items for preview
                const filteredPreviewItems = rawItems.filter((it) =>
                  previewFilter === "all" ? true : it.type === previewFilter
                );
                const textCount = rawItems.filter((i) => i.type === "text").length;
                const imageCount = rawItems.filter((i) => i.type === "image").length;

                return (
                  <div
                    key={ver.version}
                    className={`border rounded-xl transition-all overflow-hidden ${
                      isSelected
                        ? "bg-zinc-950/95 border-[#FAEA4C]/90 shadow-lg shadow-[#FAEA4C]/5"
                        : "bg-zinc-950/40 border-zinc-800 hover:border-zinc-700"
                    }`}
                  >
                    {/* Version Card Header Row */}
                    <div
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
                      onClick={() => setSelectedVersionNum(ver.version)}
                    >
                      {/* Left: Version Info */}
                      <div className="space-y-1.5 flex-grow">
                        <div className="flex items-center space-x-2.5 flex-wrap gap-y-1">
                          <span className="text-base font-black text-[#FAEA4C] font-mono">
                            v{ver.version}
                          </span>
                          {statusBadge}
                          <span className="text-xs font-semibold px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                            문항 {itemCount}개
                          </span>
                          {ver.label && (
                            <span className="text-xs font-bold text-zinc-200">
                              {ver.label}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center space-x-3 text-xs text-zinc-400 flex-wrap gap-y-1">
                          <span>📅 생성: {formattedDate}</span>
                          {ver.axis_bounds && (
                            <span className="text-zinc-500 font-mono text-[11px]">
                              경계: {JSON.stringify(ver.axis_bounds)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Right: Toggle Preview Button & Radio Button */}
                      <div className="flex items-center space-x-3 shrink-0 self-end sm:self-auto">
                        {/* Accordion Toggle Preview Button */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleExpand(ver.version);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors flex items-center space-x-1.5 cursor-pointer ${
                            isExpanded
                              ? "bg-zinc-800 text-[#FAEA4C] border-[#FAEA4C]/40"
                              : "bg-zinc-900 text-zinc-300 hover:text-white border-zinc-700 hover:bg-zinc-800"
                          }`}
                        >
                          <span>{isExpanded ? "문항 접기" : "문항 펼치기"}</span>
                          <span className="text-xs">{isExpanded ? "▲" : "▼"}</span>
                        </button>

                        {/* Radio button at the end */}
                        <label
                          className="flex items-center cursor-pointer pl-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="radio"
                            name="selectedVersionRadio"
                            checked={isSelected}
                            onChange={() => setSelectedVersionNum(ver.version)}
                            className="w-5 h-5 text-[#FAEA4C] bg-zinc-900 border-zinc-700 focus:ring-[#FAEA4C] focus:ring-offset-zinc-950 cursor-pointer"
                          />
                        </label>
                      </div>
                    </div>

                    {/* Accordion Preview Section */}
                    {isExpanded && (
                      <div className="border-t border-zinc-800/80 bg-zinc-900/60 p-4 space-y-3">
                        {rawItems.length > 0 ? (
                          <div className="space-y-3">
                            {/* Filter and Count Summary */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-zinc-800/60">
                              <div className="flex items-center space-x-2 text-xs font-semibold text-zinc-300">
                                <span>총 {rawItems.length}개 문항</span>
                                <span className="text-zinc-600">|</span>
                                <span className="text-indigo-400">텍스트 {textCount}개</span>
                                <span className="text-zinc-600">|</span>
                                <span className="text-emerald-400">이미지 {imageCount}개</span>
                              </div>

                              {/* Filter Tabs */}
                              <div className="flex items-center space-x-1">
                                {(
                                  [
                                    ["all", "전체"],
                                    ["text", "텍스트"],
                                    ["image", "이미지"],
                                  ] as const
                                ).map(([val, label]) => (
                                  <button
                                    key={val}
                                    type="button"
                                    onClick={() => setPreviewFilter(val)}
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                                      previewFilter === val
                                        ? "bg-[#FAEA4C] text-zinc-950 shadow"
                                        : "bg-zinc-800 text-zinc-400 hover:text-white"
                                    }`}
                                  >
                                    {label}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Items List */}
                            <div className="max-h-72 overflow-y-auto space-y-2 pr-1 scrollbar-thin scrollbar-thumb-zinc-700">
                              {filteredPreviewItems.map((item: any, idx: number) => (
                                <div
                                  key={item.id || idx}
                                  className="bg-zinc-950/70 border border-zinc-800/80 rounded-xl p-3 space-y-2 text-xs"
                                >
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center space-x-2">
                                      <span className="text-xs font-black text-[#FAEA4C]">
                                        Q{String(item.question_number).padStart(2, "0")}
                                      </span>
                                      <span
                                        className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded ${
                                          item.type === "text"
                                            ? "bg-indigo-950/70 text-indigo-300 border border-indigo-900/50"
                                            : "bg-emerald-950/70 text-emerald-300 border border-emerald-900/50"
                                        }`}
                                      >
                                        {item.type === "text" ? "Sentence" : "Outfit Image"}
                                      </span>
                                      {item.category && (
                                        <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300">
                                          {item.category}
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[10px] text-zinc-500">
                                      선택지 {item.options?.length || 0}개
                                    </span>
                                  </div>

                                  <p className="text-zinc-200 font-medium whitespace-pre-line">
                                    {item.title}
                                  </p>

                                  {item.options && Array.isArray(item.options) && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                                      {item.options.slice(0, 4).map((opt: any, optIdx: number) => (
                                        <div
                                          key={optIdx}
                                          className="bg-zinc-900/90 rounded-lg px-2 py-1 flex items-center justify-between text-[11px] text-zinc-400 border border-zinc-800/40"
                                        >
                                          <span className="truncate max-w-[80%]">
                                            #{optIdx + 1} {opt.text || (opt.image_url ? "이미지 선택지" : "-")}
                                          </span>
                                          <span className="text-emerald-400 font-mono text-[10px]">
                                            {opt.score !== undefined ? `${opt.score}점` : ""}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="py-4 text-center text-xs text-zinc-500">
                            문항 스냅샷 데이터가 비어 있습니다.
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Pagination Bar */}
              {totalPages > 1 && (
                <div className="flex items-center justify-center space-x-2 pt-4 border-t border-zinc-800">
                  <button
                    onClick={() => handlePageChange(currentPage - 1)}
                    disabled={currentPage <= 1 || loading}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    이전
                  </button>

                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                    <button
                      key={p}
                      onClick={() => handlePageChange(p)}
                      disabled={loading}
                      className={`w-8 h-8 rounded-lg text-xs font-bold transition-all ${
                        currentPage === p
                          ? "bg-[#FAEA4C] text-zinc-950 shadow"
                          : "bg-zinc-800/80 text-zinc-400 hover:text-white hover:bg-zinc-700"
                      }`}
                    >
                      {p}
                    </button>
                  ))}

                  <button
                    onClick={() => handlePageChange(currentPage + 1)}
                    disabled={currentPage >= totalPages || loading}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    다음
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-6 border-t border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 bg-zinc-900/90">
          <div className="text-xs text-zinc-400">
            {selectedVersionObj ? (
              <span>
                선택된 버전: <strong className="text-[#FAEA4C]">v{selectedVersionObj.version}</strong>
                {selectedVersionObj.label ? ` (${selectedVersionObj.label})` : ""} -{" "}
                <span className="text-zinc-300">
                  문항 {Array.isArray(selectedVersionObj.questionnaires) ? selectedVersionObj.questionnaires.length : 0}개
                </span>
              </span>
            ) : (
              <span className="text-zinc-500">복구할 버전을 선택해 주세요.</span>
            )}
          </div>

          <div className="flex items-center space-x-3">
            <button
              type="button"
              onClick={onClose}
              disabled={restoring}
              className="px-5 h-11 rounded-xl text-sm font-semibold border border-zinc-700 text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              취소
            </button>

            <button
              type="button"
              onClick={handleRestore}
              disabled={selectedVersionNum === null || restoring}
              className="px-6 h-11 rounded-xl text-sm font-bold bg-[#FAEA4C] text-[#121318] hover:bg-[#FAEA4C]/90 active:scale-95 transition-all flex items-center justify-center space-x-2 cursor-pointer shadow-lg disabled:bg-zinc-800 disabled:text-zinc-500 disabled:cursor-not-allowed"
            >
              {restoring ? (
                <>
                  <div className="w-4 h-4 border-2 border-zinc-950 border-t-zinc-400 rounded-full animate-spin mr-1" />
                  <span>복구 진행 중...</span>
                </>
              ) : (
                <span>복구</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
