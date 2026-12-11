"use client";

import React, { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/manager/browser-supabase";
import type { QuestionnaireItem } from "@/lib/manager/questionnaires-api";

interface BackupRecord {
  id: string;
  source: "storage" | "version";
  fileName?: string;
  versionNumber?: number;
  label: string;
  createdAt: string;
  itemCount?: number;
  items?: QuestionnaireItem[];
}

interface QuestionnaireRestoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function QuestionnaireRestoreModal({
  isOpen,
  onClose,
  onSuccess,
}: QuestionnaireRestoreModalProps) {
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Selected backup to restore
  const [selectedBackupId, setSelectedBackupId] = useState<string | null>(null);

  // Accordion expanded backup ID (toggle preview)
  const [expandedBackupId, setExpandedBackupId] = useState<string | null>(null);

  // Cache of loaded items for backups
  const [itemsCache, setItemsCache] = useState<Record<string, QuestionnaireItem[]>>({});
  const [loadingItemsId, setLoadingItemsId] = useState<string | null>(null);

  // Filter inside the preview accordion
  const [previewFilter, setPreviewFilter] = useState<"all" | "text" | "image">("all");

  // Restore execution state
  const [restoring, setRestoring] = useState(false);

  // Load backups list from Storage and questionnaire_versions table
  const fetchBackups = useCallback(async () => {
    setLoadingBackups(true);
    setErrorMsg("");
    try {
      const records: BackupRecord[] = [];

      // 1. Fetch JSON files from 'questionaires' storage bucket
      try {
        const { data: storageFiles, error: storageError } = await supabase.storage
          .from("questionaires")
          .list("", {
            sortBy: { column: "created_at", order: "desc" },
          });

        if (!storageError && storageFiles) {
          for (const file of storageFiles) {
            if (file.name.endsWith(".json")) {
              records.push({
                id: `storage:${file.name}`,
                source: "storage",
                fileName: file.name,
                label: file.name,
                createdAt: file.created_at || file.updated_at || new Date().toISOString(),
              });
            }
          }
        }
      } catch (err) {
        console.warn("Storage list failed or bucket empty:", err);
      }

      // 2. Fetch versions from 'questionnaire_versions' table
      try {
        const { data: dbVersions, error: dbError } = await supabase
          .from("questionnaire_versions")
          .select("version, label, questionnaires, status, created_at, activated_at")
          .order("version", { ascending: false });

        if (!dbError && dbVersions) {
          for (const ver of dbVersions) {
            const rawItems = Array.isArray(ver.questionnaires) ? ver.questionnaires : [];
            const id = `version:${ver.version}`;
            records.push({
              id,
              source: "version",
              versionNumber: ver.version,
              label: ver.label ? `v${ver.version} (${ver.label})` : `v${ver.version}`,
              createdAt: ver.activated_at || ver.created_at || new Date().toISOString(),
              itemCount: rawItems.length,
              items: rawItems as QuestionnaireItem[],
            });

            // Pre-populate items cache for version records
            if (rawItems.length > 0) {
              setItemsCache((prev) => ({
                ...prev,
                [id]: rawItems as QuestionnaireItem[],
              }));
            }
          }
        }
      } catch (err) {
        console.warn("DB questionnaire_versions fetch failed:", err);
      }

      // Sort combined records by date descending
      records.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      setBackups(records);

      // Auto-select first item if none selected
      if (records.length > 0) {
        setSelectedBackupId((prev) => (prev !== null ? prev : records[0].id));
      }
    } catch (err: any) {
      console.error("Failed to load backup list:", err);
      setErrorMsg(err.message || "백업 목록을 불러오는 중 오류가 발생했습니다.");
    } finally {
      setLoadingBackups(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchBackups();
    } else {
      // Reset state on close
      setSelectedBackupId(null);
      setExpandedBackupId(null);
      setErrorMsg("");
      setRestoring(false);
    }
  }, [isOpen, fetchBackups]);

  // Load / download questionnaire items for a specific backup
  const loadBackupItems = async (backup: BackupRecord): Promise<QuestionnaireItem[]> => {
    if (itemsCache[backup.id]) {
      return itemsCache[backup.id];
    }

    if (backup.source === "version" && backup.items) {
      setItemsCache((prev) => ({ ...prev, [backup.id]: backup.items! }));
      return backup.items;
    }

    if (backup.source === "storage" && backup.fileName) {
      setLoadingItemsId(backup.id);
      try {
        const { data, error } = await supabase.storage
          .from("questionaires")
          .download(backup.fileName);

        if (error) throw error;
        const text = await data.text();
        const parsed = JSON.parse(text);
        const items = Array.isArray(parsed) ? parsed : [];
        setItemsCache((prev) => ({ ...prev, [backup.id]: items }));
        return items;
      } catch (err: any) {
        console.error("Failed to download JSON backup file:", err);
        throw new Error(`파일 내용 로드 실패: ${err.message}`);
      } finally {
        setLoadingItemsId(null);
      }
    }

    return [];
  };

  // Toggle accordion expand / collapse for preview
  const handleToggleExpand = async (backup: BackupRecord) => {
    if (expandedBackupId === backup.id) {
      // Collapse
      setExpandedBackupId(null);
      return;
    }

    // Expand
    setExpandedBackupId(backup.id);
    if (!itemsCache[backup.id]) {
      try {
        await loadBackupItems(backup);
      } catch (err: any) {
        setErrorMsg(err.message || "문항 목록 로드 중 오류가 발생했습니다.");
      }
    }
  };

  // Handle Restore Action (Confirm)
  const handleConfirmRestore = async () => {
    if (!selectedBackupId || restoring) return;

    const backup = backups.find((b) => b.id === selectedBackupId);
    if (!backup) {
      setErrorMsg("복구할 백업 항목을 선택해 주세요.");
      return;
    }

    setRestoring(true);
    setErrorMsg("");

    try {
      // 1. Get items to restore
      const itemsToRestore = await loadBackupItems(backup);

      if (itemsToRestore.length === 0) {
        throw new Error("선택한 백업 파일에 복구할 문항 데이터가 없습니다.");
      }

      // 2. Prepare cleaned payload for questionnaire_items table
      const cleanedRows = itemsToRestore.map((item) => ({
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

      // 3. Delete current questionnaire_items
      const { error: deleteError } = await supabase
        .from("questionnaire_items")
        .delete()
        .eq("site", "stmx");

      if (deleteError) {
        throw new Error(`기존 문항 삭제 실패: ${deleteError.message}`);
      }

      // 4. Insert restored questionnaire_items
      const { error: insertError } = await supabase
        .from("questionnaire_items")
        .insert(cleanedRows);

      if (insertError) {
        throw new Error(`문항 복구 저장 실패: ${insertError.message}`);
      }

      alert(
        `성공적으로 복구되었습니다!\n\n` +
          `• 복구 대상: ${backup.label}\n` +
          `• 복구된 문항 수: 총 ${cleanedRows.length}개`
      );

      onSuccess();
      onClose();
    } catch (err: any) {
      console.error("Failed to restore questionnaire items:", err);
      setErrorMsg(err.message || "복구 중 오류가 발생했습니다.");
    } finally {
      setRestoring(false);
    }
  };

  if (!isOpen) return null;

  const selectedBackup = backups.find((b) => b.id === selectedBackupId);

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b border-zinc-800 flex items-center justify-between shrink-0 bg-zinc-900/90">
          <div>
            <div className="flex items-center space-x-2">
              <span className="text-xl">🔄</span>
              <h3 className="text-lg font-bold text-white">설문 문항 복구</h3>
            </div>
            <p className="text-xs text-zinc-400 mt-1">
              이전에 백업된 JSON 파일 또는 버전 스냅샷에서 설문 문항 목록을 확인하고 복구합니다.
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

        {/* Warning Notice Banner */}
        <div className="px-6 py-3 bg-amber-950/30 border-b border-amber-900/40 flex items-center space-x-2 text-xs text-amber-300 shrink-0">
          <span className="text-sm">⚠️</span>
          <span>
            <strong>주의:</strong> 복구를 진행하면 현재 등록된 모든 설문 문항이 삭제되고, 선택한 백업본의 문항들로 즉시 교체됩니다.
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

          {loadingBackups ? (
            <div className="py-20 text-center space-y-3">
              <div className="w-8 h-8 border-2 border-zinc-700 border-t-[#FAEA4C] rounded-full animate-spin mx-auto" />
              <p className="text-sm text-zinc-400">저장된 백업 파일 목록을 불러오는 중...</p>
            </div>
          ) : backups.length === 0 ? (
            <div className="py-20 text-center space-y-3 border border-zinc-800 border-dashed rounded-xl bg-zinc-950/50">
              <span className="text-4xl">📂</span>
              <p className="text-sm font-bold text-zinc-300">저장된 백업이 없습니다.</p>
              <p className="text-xs text-zinc-500">
                &apos;새 설문 시작&apos;을 실행하면 현재 문항들이 JSON 백업 파일로 자동 저장됩니다.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-zinc-400 font-semibold mb-1">
                <span>백업 선택 (총 {backups.length}개)</span>
                <button
                  onClick={fetchBackups}
                  disabled={loadingBackups}
                  className="text-zinc-400 hover:text-zinc-200 flex items-center space-x-1 cursor-pointer"
                >
                  <span>↻</span>
                  <span>새로고침</span>
                </button>
              </div>

              {backups.map((backup) => {
                const isSelected = selectedBackupId === backup.id;
                const isExpanded = expandedBackupId === backup.id;
                const items = itemsCache[backup.id];
                const isLoadingThis = loadingItemsId === backup.id;

                // Format date
                const dateObj = new Date(backup.createdAt);
                const formattedDate = !isNaN(dateObj.getTime())
                  ? `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, "0")}-${String(
                      dateObj.getDate()
                    ).padStart(2, "0")} ${String(dateObj.getHours()).padStart(2, "0")}:${String(
                      dateObj.getMinutes()
                    ).padStart(2, "0")}`
                  : backup.createdAt;

                // Filter items if expanded
                const filteredPreviewItems = items
                  ? items.filter((it) => (previewFilter === "all" ? true : it.type === previewFilter))
                  : [];

                const textCount = items ? items.filter((i) => i.type === "text").length : 0;
                const imageCount = items ? items.filter((i) => i.type === "image").length : 0;

                return (
                  <div
                    key={backup.id}
                    className={`border rounded-xl transition-all overflow-hidden ${
                      isSelected
                        ? "bg-zinc-950/90 border-[#FAEA4C]/80 shadow-lg shadow-[#FAEA4C]/5"
                        : "bg-zinc-950/40 border-zinc-800 hover:border-zinc-700"
                    }`}
                  >
                    {/* Backup Card Header / Radio Row */}
                    <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      {/* Left: Radio & Backup Info */}
                      <label
                        className="flex items-start sm:items-center space-x-3 cursor-pointer flex-grow"
                        onClick={() => setSelectedBackupId(backup.id)}
                      >
                        <input
                          type="radio"
                          name="selectedBackup"
                          checked={isSelected}
                          onChange={() => setSelectedBackupId(backup.id)}
                          className="mt-1 sm:mt-0 w-4 h-4 text-[#FAEA4C] bg-zinc-900 border-zinc-700 focus:ring-[#FAEA4C] focus:ring-offset-zinc-950"
                        />

                        <div className="space-y-1 flex-grow">
                          <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                            <span
                              className={`text-[10px] font-black uppercase px-2 py-0.5 rounded ${
                                backup.source === "storage"
                                  ? "bg-blue-950/60 text-blue-400 border border-blue-900/40"
                                  : "bg-purple-950/60 text-purple-400 border border-purple-900/40"
                              }`}
                            >
                              {backup.source === "storage" ? "JSON 백업 파일" : "버전 스냅샷"}
                            </span>

                            <span className="text-sm font-bold text-zinc-100 break-all">
                              {backup.label}
                            </span>

                            {backup.itemCount !== undefined && (
                              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                                {backup.itemCount}개 문항
                              </span>
                            )}
                          </div>

                          <div className="text-xs text-zinc-400 flex items-center space-x-2">
                            <span>📅 저장 일시: {formattedDate}</span>
                          </div>
                        </div>
                      </label>

                      {/* Right: Toggle Button for 문항 목록 미리보기 */}
                      <div className="flex items-center space-x-2 shrink-0 self-end sm:self-auto">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleExpand(backup);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors flex items-center space-x-1.5 cursor-pointer ${
                            isExpanded
                              ? "bg-zinc-800 text-[#FAEA4C] border-[#FAEA4C]/40"
                              : "bg-zinc-900 text-zinc-300 hover:text-white border-zinc-700 hover:bg-zinc-800"
                          }`}
                        >
                          <span>{isExpanded ? "문항 목록 접기" : "문항 목록 펼치기"}</span>
                          <span className="text-xs">{isExpanded ? "▲" : "▼"}</span>
                        </button>
                      </div>
                    </div>

                    {/* Accordion Expandable Section: Questionnaire Items Preview */}
                    {isExpanded && (
                      <div className="border-t border-zinc-800/80 bg-zinc-900/60 p-4 space-y-4">
                        {isLoadingThis ? (
                          <div className="py-6 text-center space-y-2">
                            <div className="w-5 h-5 border-2 border-zinc-600 border-t-[#FAEA4C] rounded-full animate-spin mx-auto" />
                            <p className="text-xs text-zinc-400">문항 데이터를 로드하는 중...</p>
                          </div>
                        ) : items && items.length > 0 ? (
                          <div className="space-y-3">
                            {/* Summary & Filter Bar */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-zinc-800/60">
                              <div className="flex items-center space-x-2 text-xs font-semibold text-zinc-300">
                                <span>총 {items.length}개 문항</span>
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

                            {/* Items Card List */}
                            <div className="max-h-72 overflow-y-auto space-y-2 pr-1 scrollbar-thin scrollbar-thumb-zinc-700">
                              {filteredPreviewItems.map((item, idx) => (
                                <div
                                  key={item.id || idx}
                                  className="bg-zinc-950/70 border border-zinc-800/80 rounded-xl p-3 space-y-2 text-xs"
                                >
                                  {/* Item Header */}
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
                                      옵션 {item.options?.length || 0}개
                                    </span>
                                  </div>

                                  {/* Item Title */}
                                  <p className="text-zinc-200 font-medium whitespace-pre-line">
                                    {item.title}
                                  </p>

                                  {/* Options Snippet */}
                                  {item.options && Array.isArray(item.options) && item.options.length > 0 && (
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
                            문항 데이터가 비어 있습니다.
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-6 border-t border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 bg-zinc-900/90">
          <div className="text-xs text-zinc-400">
            {selectedBackup ? (
              <span>
                선택됨: <strong className="text-white">{selectedBackup.label}</strong>
              </span>
            ) : (
              <span className="text-zinc-500">복구할 백업 항목을 선택해 주세요.</span>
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
              onClick={handleConfirmRestore}
              disabled={!selectedBackupId || restoring}
              className="px-6 h-11 rounded-xl text-sm font-bold bg-[#FAEA4C] text-[#121318] hover:bg-[#FAEA4C]/90 active:scale-95 transition-all flex items-center justify-center space-x-2 cursor-pointer shadow-lg disabled:bg-zinc-800 disabled:text-zinc-500 disabled:cursor-not-allowed"
            >
              {restoring ? (
                <>
                  <div className="w-4 h-4 border-2 border-zinc-950 border-t-zinc-400 rounded-full animate-spin mr-1" />
                  <span>복구 진행 중...</span>
                </>
              ) : (
                <span>확인</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
