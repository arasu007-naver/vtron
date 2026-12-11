"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/manager/browser-supabase";
import type { Session } from "@/lib/manager/browser-supabase";
import NavBar from "@/components/manager/ManagerNav";
import StyleIDUpdateNoticeModal, {
  NoticeModalType,
  MappingField,
} from "@/components/manager/StyleIDUpdateNoticeModal";
import {
  DocType,
  DocsLogItem,
  getDocsLogs,
  createDocsLog,
  deleteDocsLog,
  parseFileToJsonString,
  uploadDocFileToStorage,
  extractStyleCodesFromJson,
  applyStyleCodesUpdate,
} from "@/lib/manager/docs-log-api";

// Inline Icons
function SparklesIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M12 2l2.4 7.2L21.6 12l-7.2 2.4L12 21.6l-2.4-7.2L2.4 12l7.2-2.4L12 2z" />
    </svg>
  );
}

function UploadIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

function FileIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
      <polyline points="10 9 9 9 8 9" />
    </svg>
  );
}

function SearchIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function RefreshIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M23 4v6h-6" />
      <path d="M1 20v-6h6" />
      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
    </svg>
  );
}

function TrashIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </svg>
  );
}

function ExternalLinkIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
  );
}

function CodeIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <polyline points="16 18 22 12 16 6" />
      <polyline points="8 6 2 12 8 18" />
    </svg>
  );
}

function CopyIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function CheckIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function CloseIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function DownloadIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

export default function DocsLogPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Auth States
  const [session, setSession] = useState<Session | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Data States
  const [logs, setLogs] = useState<DocsLogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState("");

  // Top Bar Upload Control States
  const [selectedDocType, setSelectedDocType] = useState<DocType>("설문지");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileParsingSummary, setFileParsingSummary] = useState<string>("");
  const [uploading, setUploading] = useState(false);
  const [uploadProgressMsg, setUploadProgressMsg] = useState("");
  const [actionSuccessMsg, setActionSuccessMsg] = useState("");
  const [actionErrorMsg, setActionErrorMsg] = useState("");

  // Filter & Search States
  const [typeFilter, setTypeFilter] = useState<string>("전체");
  const [searchKeyword, setSearchKeyword] = useState<string>("");

  // JSON View Modal State
  const [activeJsonItem, setActiveJsonItem] = useState<DocsLogItem | null>(null);
  const [copied, setCopied] = useState(false);
  const [applyingStyleCodes, setApplyingStyleCodes] = useState(false);
  const [applyFeedback, setApplyFeedback] = useState<{ success?: string; error?: string } | null>(null);

  // Custom Notice / Confirm Modal State (Replaces window.alert / confirm)
  const [noticeModal, setNoticeModal] = useState<{
    isOpen: boolean;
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
  }>({
    isOpen: false,
    message: "",
  });

  // Auth session check
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setCheckingAuth(false);
      if (session) {
        loadData();
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session) {
        loadData();
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // Fetch Docs Logs
  const loadData = async () => {
    setLoading(true);
    setFetchError("");
    try {
      const data = await getDocsLogs({
        docType: typeFilter !== "전체" ? typeFilter : undefined,
        search: searchKeyword,
      });
      setLogs(data);
    } catch (err: any) {
      console.error("Failed to load docs logs:", err);
      setFetchError("문서 로그 목록을 불러오는 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (session) {
      loadData();
    }
  }, [typeFilter]);

  // Handle File Selection
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    setSelectedFile(file);
    setActionErrorMsg("");
    setActionSuccessMsg("");

    try {
      const { summary } = await parseFileToJsonString(file);
      setFileParsingSummary(summary);
    } catch {
      setFileParsingSummary(`${(file.size / 1024).toFixed(1)} KB`);
    }
  };

  // Clear Selected File
  const handleClearFile = () => {
    setSelectedFile(null);
    setFileParsingSummary("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Upload and Record Log
  const handleUpload = async () => {
    if (!selectedFile) {
      setActionErrorMsg("업로드할 파일을 먼저 선택해 주세요.");
      return;
    }

    setUploading(true);
    setActionErrorMsg("");
    setActionSuccessMsg("");
    setUploadProgressMsg("1/3 파일 내용 분석 및 JSON 변환 중...");

    try {
      // 1. Parse File to JSON string
      const { jsonString } = await parseFileToJsonString(selectedFile);

      // 2. Upload to Supabase Storage 'stmx-docs' bucket
      setUploadProgressMsg("2/3 'stmx-docs' 스토리지에 파일 업로드 중...");
      const { storagePath } = await uploadDocFileToStorage(selectedFile, selectedDocType);

      // 3. Insert record to docs_log table
      setUploadProgressMsg("3/3 문서 로그 데이터베이스 기록 중...");
      await createDocsLog({
        doc_name: selectedFile.name,
        doc_type: selectedDocType,
        content: jsonString,
        storage_path: storagePath,
        created_by: session?.user?.id || null,
      });

      setActionSuccessMsg(`'${selectedFile.name}' 문서가 성공적으로 업로드 및 기록되었습니다.`);
      handleClearFile();
      await loadData();
    } catch (err: any) {
      console.error("Upload error:", err);
      setActionErrorMsg(err.message || "문서 업로드 및 로그 기록 중 오류가 발생했습니다.");
    } finally {
      setUploading(false);
      setUploadProgressMsg("");
    }
  };

  // Handle Delete (Using StyleIDUpdateNoticeModal)
  const handleDelete = (item: DocsLogItem) => {
    setNoticeModal({
      isOpen: true,
      type: "confirm",
      title: "문서 로그 삭제",
      message: `'${item.doc_name}' 문서 로그를 정말 삭제하시겠습니까?`,
      subMessage: "삭제 시 데이터베이스 레코드 및 stmx-docs 스토리지 원본 파일이 영구 삭제됩니다.",
      confirmLabel: "삭제하기",
      cancelLabel: "취소",
      onConfirm: async () => {
        setNoticeModal((prev) => ({ ...prev, loading: true }));
        try {
          await deleteDocsLog(item.id, item.storage_path);
          setNoticeModal({
            isOpen: true,
            type: "success",
            title: "삭제 완료",
            message: `'${item.doc_name}' 로그가 성공적으로 삭제되었습니다.`,
            confirmLabel: "확인",
          });
          setActionSuccessMsg(`'${item.doc_name}' 로그가 삭제되었습니다.`);
          await loadData();
        } catch (err: any) {
          setNoticeModal({
            isOpen: true,
            type: "error",
            title: "삭제 실패",
            message: err.message || "삭제 중 오류가 발생했습니다.",
            confirmLabel: "확인",
          });
        }
      },
    });
  };

  // Apply Style ID document to style_codes table (Using StyleIDUpdateNoticeModal)
  const handleApplyStyleCodes = () => {
    if (!activeJsonItem?.content) return;

    const extracted = extractStyleCodesFromJson(activeJsonItem.content);
    if (extracted.length === 0) {
      setNoticeModal({
        isOpen: true,
        type: "warning",
        title: "스타일 아이디 정보 없음",
        message: "문서 내용에서 유효한 4자리 스타일 아이디(style_code) 정보를 찾을 수 없습니다.",
        subMessage: "필드명(style_code, style_name, ko_hook, ko_definition, ko_description, ko_analysis, 영문은 en_hook 등)을 확인해 주세요.",
        confirmLabel: "확인",
      });
      return;
    }

    const codeList = extracted.map((x) => x.style_code);

    setNoticeModal({
      isOpen: true,
      type: "confirm",
      title: "Style ID 마스터 정보 갱신",
      message: `총 ${extracted.length}개의 스타일 아이디 정보를 실제 style_codes 테이블에 덮어쓰시겠습니까?`,
      subMessage: "기존 DB에 저장된 설명 및 분석 데이터가 본 문서의 내용으로 즉시 갱신됩니다.",
      styleCodes: codeList,
      confirmLabel: "갱신 적용하기",
      cancelLabel: "취소",
      onConfirm: async () => {
        setNoticeModal((prev) => ({ ...prev, loading: true }));
        setApplyingStyleCodes(true);
        setApplyFeedback(null);

        try {
          const { updatedCount, errors } = await applyStyleCodesUpdate(extracted);

          if (errors.length > 0) {
            setNoticeModal({
              isOpen: true,
              type: "error",
              title: "Style ID 갱신 일부 실패",
              message: `총 ${extracted.length}개 중 ${updatedCount}개 갱신 성공, ${errors.length}개 실패하였습니다.`,
              details: errors.join("\n"),
              confirmLabel: "확인",
            });
            setApplyFeedback({
              error: `총 ${updatedCount}개 성공, ${errors.length}개 실패:\n${errors.join("\n")}`,
            });
          } else {
            setNoticeModal({
              isOpen: true,
              type: "success",
              title: "Style ID 갱신 완료",
              message: `총 ${updatedCount}개의 스타일 아이디 마스터 정보가 성공적으로 갱신되었습니다.`,
              styleCodes: codeList,
              confirmLabel: "확인",
            });
            setApplyFeedback({
              success: `총 ${updatedCount}개의 스타일 아이디(${codeList.join(", ")}) 정보가 style_codes 테이블에 성공적으로 갱신되었습니다.`,
            });
          }
        } catch (err: any) {
          console.error("Failed to apply style codes:", err);
          setNoticeModal({
            isOpen: true,
            type: "error",
            title: "Style ID 갱신 오류",
            message: err.message || "style_codes 갱신 중 오류가 발생했습니다.",
            confirmLabel: "확인",
          });
          setApplyFeedback({
            error: err.message || "style_codes 갱신 중 오류가 발생했습니다.",
          });
        } finally {
          setApplyingStyleCodes(false);
        }
      },
    });
  };

  // Copy JSON to clipboard
  const handleCopyJson = () => {
    if (!activeJsonItem?.content) return;
    navigator.clipboard.writeText(activeJsonItem.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Download JSON file
  const handleDownloadJson = () => {
    if (!activeJsonItem?.content) return;
    const blob = new Blob([activeJsonItem.content], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const baseName = activeJsonItem.doc_name.replace(/\.[^/.]+$/, "");
    a.href = url;
    a.download = `${baseName}_parsed.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Format date helper (KST)
  const formatDate = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleString("ko-KR", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      });
    } catch {
      return isoString;
    }
  };

  // Format file size
  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  // Filtered list
  const filteredLogs = useMemo(() => {
    if (!searchKeyword.trim()) return logs;
    const kw = searchKeyword.trim().toLowerCase();
    return logs.filter(
      (l) =>
        l.doc_name.toLowerCase().includes(kw) ||
        l.doc_type.toLowerCase().includes(kw) ||
        (l.profile?.nickname && l.profile.nickname.toLowerCase().includes(kw))
    );
  }, [logs, searchKeyword]);

  if (checkingAuth) {
    return (
      <div className="flex-grow flex items-center justify-center bg-zinc-950 text-white min-h-[calc(100vh-64px)]">
        <p className="text-zinc-400 text-sm font-medium animate-pulse">인증 세션 확인 중...</p>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex-grow flex flex-col items-center justify-center bg-zinc-950 text-white min-h-[calc(100vh-64px)] px-6">
        <div className="max-w-md w-full text-center space-y-4">
          <h2 className="text-xl font-bold text-red-400">접근 권한이 없습니다.</h2>
          <p className="text-zinc-400 text-sm">문서 로그를 확인하려면 로그인이 필요합니다.</p>
          <button
            onClick={() => router.push("/login")}
            className="w-full h-11 rounded-lg font-bold text-xs bg-[#FAEA4C] text-[#121318] hover:bg-[#FAEA4C]/90 active:scale-95 transition-all cursor-pointer flex items-center justify-center"
          >
            로그인 화면으로 이동
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-grow bg-zinc-950 text-white p-6 min-h-[calc(100vh-64px)] flex flex-col">
      <NavBar />

      {/* Main Container */}
      <div className="w-full max-w-7xl mx-auto flex-grow flex flex-col">
        {/* Top Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-zinc-800 gap-4 mb-6">
          <div>
            <div className="flex items-center space-x-3">
              <h2 className="text-xl font-bold">문서 로그 관리 (Docs Log)</h2>
              <span className="bg-zinc-800 text-zinc-300 text-xs font-semibold px-2.5 py-0.5 rounded-full border border-zinc-700">
                stmx-docs
              </span>
            </div>
            <p className="text-xs text-zinc-400 mt-1">
              설문지 및 Style ID 설명서 문서 업로드, JSON 파싱 결과 및 스토리지 변경 이력 관리
            </p>
          </div>

          <div className="flex items-center space-x-3 shrink-0">
            <div className="text-zinc-500 text-xs">총 {logs.length}개 문서 로그</div>
            <button
              onClick={loadData}
              disabled={loading}
              className="h-9 px-3 rounded-lg font-medium text-xs bg-zinc-900 text-zinc-300 hover:text-white border border-zinc-800 hover:bg-zinc-800 transition-all flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
              title="새로고침"
            >
              <RefreshIcon className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[#FAEA4C]" : ""}`} />
              <span>새로고침</span>
            </button>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 바디 상단 한 줄 버튼 그룹 (요구사항)                                         */}
        {/* 왼쪽: 'Upload' 버튼                                                        */}
        {/* 오른쪽: (설문지, Style ID) 토글 버튼 + file 선택 버튼                           */}
        {/* ========================================================================= */}
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4 md:p-5 mb-8 shadow-xl">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
            {/* 왼쪽: Upload 버튼 및 선택 파일 상태 */}
            <div className="flex items-center space-x-3 flex-wrap gap-y-2">
              <button
                onClick={handleUpload}
                disabled={uploading || !selectedFile}
                className={`h-11 px-6 rounded-xl font-bold text-xs transition-all flex items-center space-x-2 shadow-lg cursor-pointer ${
                  selectedFile && !uploading
                    ? "bg-[#FAEA4C] text-[#121318] hover:bg-[#FAEA4C]/90 active:scale-95 shadow-[#FAEA4C]/20"
                    : "bg-zinc-800 text-zinc-500 cursor-not-allowed border border-zinc-700/50"
                }`}
              >
                {uploading ? (
                  <>
                    <RefreshIcon className="w-4 h-4 animate-spin text-current" />
                    <span>업로드 중...</span>
                  </>
                ) : (
                  <>
                    <UploadIcon className="w-4 h-4" />
                    <span>Upload</span>
                  </>
                )}
              </button>

              {/* 선택된 파일 뱃지 & 해제 버튼 */}
              {selectedFile ? (
                <div className="flex items-center space-x-2 bg-zinc-800/90 border border-zinc-700 px-3 py-2 rounded-xl text-xs text-zinc-200 animate-fadeIn">
                  <FileIcon className="w-4 h-4 text-[#FAEA4C] shrink-0" />
                  <span className="font-semibold max-w-[200px] truncate" title={selectedFile.name}>
                    {selectedFile.name}
                  </span>
                  <span className="text-[11px] text-zinc-400 bg-zinc-900 px-2 py-0.5 rounded-md border border-zinc-800">
                    {fileParsingSummary || formatBytes(selectedFile.size)}
                  </span>
                  <button
                    onClick={handleClearFile}
                    className="text-zinc-400 hover:text-red-400 p-0.5 rounded hover:bg-zinc-700 transition-colors"
                    title="선택 취소"
                  >
                    <CloseIcon className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <span className="text-xs text-zinc-500 hidden sm:inline pl-1">
                  오른쪽에서 문서 종류를 고르고 파일을 선택해 주세요.
                </span>
              )}
            </div>

            {/* 오른쪽: 문서종류(설문지, Style ID) 토글 버튼 + 파일 선택 버튼 */}
            <div className="flex items-center space-x-3 justify-end flex-wrap gap-y-2">
              {/* (설문지, Style ID) 토글 버튼 */}
              <div className="bg-zinc-950 p-1 rounded-xl border border-zinc-800 flex items-center">
                <button
                  type="button"
                  onClick={() => setSelectedDocType("설문지")}
                  className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    selectedDocType === "설문지"
                      ? "bg-emerald-500 text-black shadow-md"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  설문지
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDocType("Style ID 설명서")}
                  className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    selectedDocType === "Style ID 설명서"
                      ? "bg-purple-500 text-white shadow-md"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Style ID 설명서
                </button>
              </div>

              {/* 숨겨진 파일 인풋 */}
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                accept=".xlsx,.xls,.csv,.tsv,.json,.txt,.md,.pdf,.docx,.doc"
                onChange={handleFileChange}
              />

              {/* 파일 선택 버튼 */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-11 px-5 rounded-xl font-bold text-xs bg-zinc-800 text-zinc-200 hover:text-white hover:bg-zinc-700 border border-zinc-700 active:scale-95 transition-all flex items-center space-x-2 cursor-pointer shadow-md"
              >
                <FileIcon className="w-4 h-4 text-zinc-400" />
                <span>파일 선택 ({selectedDocType})</span>
              </button>
            </div>
          </div>

          {/* 진행 상태 및 피드백 메시지 */}
          {uploading && uploadProgressMsg && (
            <div className="mt-3 pt-3 border-t border-zinc-800 text-xs text-amber-400 flex items-center space-x-2 animate-pulse">
              <RefreshIcon className="w-3.5 h-3.5 animate-spin" />
              <span>{uploadProgressMsg}</span>
            </div>
          )}

          {actionSuccessMsg && (
            <div className="mt-3 pt-3 border-t border-zinc-800/80 text-xs text-emerald-400 flex items-center justify-between">
              <span className="flex items-center space-x-1.5">
                <CheckIcon className="w-4 h-4" />
                <span>{actionSuccessMsg}</span>
              </span>
              <button onClick={() => setActionSuccessMsg("")} className="text-zinc-500 hover:text-zinc-300">
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {actionErrorMsg && (
            <div className="mt-3 pt-3 border-t border-zinc-800/80 text-xs text-red-400 flex items-center justify-between">
              <span>⚠️ {actionErrorMsg}</span>
              <button onClick={() => setActionErrorMsg("")} className="text-zinc-500 hover:text-zinc-300">
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-4">
          {/* Filter Tabs */}
          <div className="flex items-center space-x-1.5 bg-zinc-900/60 p-1 rounded-xl border border-zinc-800/80 self-start">
            {["전체", "설문지", "Style ID 설명서"].map((type) => (
              <button
                key={type}
                onClick={() => setTypeFilter(type)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  typeFilter === type
                    ? "bg-zinc-800 text-[#FAEA4C] shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {type}
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div className="relative w-full sm:w-72">
            <SearchIcon className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              placeholder="문서명 또는 작성자 검색..."
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              className="w-full h-9 pl-9 pr-4 rounded-xl bg-zinc-900/60 border border-zinc-800 text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-zinc-600 transition-colors"
            />
          </div>
        </div>

        {/* Data Table */}
        <div className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl overflow-hidden shadow-xl flex-grow flex flex-col">
          {loading ? (
            <div className="py-24 text-center space-y-3">
              <RefreshIcon className="w-6 h-6 animate-spin text-[#FAEA4C] mx-auto" />
              <p className="text-xs text-zinc-400">문서 로그 목록을 불러오는 중...</p>
            </div>
          ) : fetchError ? (
            <div className="py-20 text-center space-y-2">
              <p className="text-sm text-red-400">{fetchError}</p>
              <button
                onClick={loadData}
                className="text-xs text-zinc-400 underline hover:text-white cursor-pointer"
              >
                다시 시도
              </button>
            </div>
          ) : filteredLogs.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-zinc-800 bg-zinc-900/80 text-zinc-400 font-semibold uppercase tracking-wider">
                    <th className="py-3.5 px-4">기록일자</th>
                    <th className="py-3.5 px-4">문서종류</th>
                    <th className="py-3.5 px-4">문서명</th>
                    <th className="py-3.5 px-4">기록자</th>
                    <th className="py-3.5 px-4">문서 내용 (JSON)</th>
                    <th className="py-3.5 px-4">저장소 파일</th>
                    <th className="py-3.5 px-4 text-right">관리</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60">
                  {filteredLogs.map((item) => {
                    const isQuestionnaire = item.doc_type === "설문지";
                    return (
                      <tr key={item.id} className="hover:bg-zinc-800/30 transition-colors">
                        {/* 기록일자 */}
                        <td className="py-3.5 px-4 whitespace-nowrap text-zinc-400 font-mono">
                          {formatDate(item.created_at)}
                        </td>

                        {/* 문서종류 */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-bold ${
                              isQuestionnaire
                                ? "bg-emerald-950/80 text-emerald-400 border border-emerald-800/60"
                                : "bg-purple-950/80 text-purple-400 border border-purple-800/60"
                            }`}
                          >
                            {item.doc_type}
                          </span>
                        </td>

                        {/* 문서명 */}
                        <td className="py-3.5 px-4 font-medium text-zinc-200">
                          <div className="flex items-center space-x-2">
                            <FileIcon className="w-4 h-4 text-zinc-500 shrink-0" />
                            <span className="truncate max-w-[220px]" title={item.doc_name}>
                              {item.doc_name}
                            </span>
                          </div>
                        </td>

                        {/* 기록한 사용자 */}
                        <td className="py-3.5 px-4 whitespace-nowrap text-zinc-300">
                          {item.profile?.nickname ? (
                            <span className="flex items-center space-x-1.5">
                              <span className="font-semibold">{item.profile.nickname}</span>
                              {item.profile.is_admin && (
                                <span className="text-[9px] bg-amber-500/20 text-amber-300 px-1.5 py-0.2 rounded border border-amber-500/30">
                                  ADMIN
                                </span>
                              )}
                            </span>
                          ) : (
                            <span className="text-zinc-500 font-mono text-[11px]">
                              {item.created_by ? item.created_by.slice(0, 8) + "..." : "시스템"}
                            </span>
                          )}
                        </td>

                        {/* 문서 내용 (JSON) */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {item.content ? (
                            <button
                              onClick={() => setActiveJsonItem(item)}
                              className="h-7 px-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white border border-zinc-700/60 flex items-center space-x-1.5 transition-all cursor-pointer font-medium"
                            >
                              <CodeIcon className="w-3.5 h-3.5 text-[#FAEA4C]" />
                              <span>JSON 보기</span>
                              <span className="text-[10px] text-zinc-400 font-mono">
                                ({item.content.length > 1024 ? `${(item.content.length / 1024).toFixed(1)}KB` : `${item.content.length}B`})
                              </span>
                            </button>
                          ) : (
                            <span className="text-zinc-600 italic">내용 없음</span>
                          )}
                        </td>

                        {/* 저장소 파일 */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {item.storage_path ? (
                            <a
                              href={item.storage_path}
                              target="_blank"
                              rel="noreferrer"
                              className="h-7 px-2.5 rounded-lg bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 hover:text-white border border-zinc-700/60 inline-flex items-center space-x-1.5 transition-all"
                            >
                              <ExternalLinkIcon className="w-3.5 h-3.5 text-blue-400" />
                              <span>파일 열기</span>
                            </a>
                          ) : (
                            <span className="text-zinc-600">-</span>
                          )}
                        </td>

                        {/* 삭제 관리 */}
                        <td className="py-3.5 px-4 whitespace-nowrap text-right">
                          <button
                            onClick={() => handleDelete(item)}
                            className="h-7 w-7 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-950/40 inline-flex items-center justify-center transition-colors cursor-pointer"
                            title="로그 삭제"
                          >
                            <TrashIcon className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-24 text-center space-y-4 flex flex-col items-center justify-center">
              <span className="text-4xl">📄</span>
              <h4 className="text-sm font-bold text-zinc-400">등록된 문서 로그가 없습니다.</h4>
              <p className="text-xs text-zinc-500 max-w-sm leading-relaxed">
                상단의 파일 선택 및 Upload 버튼을 통해 설문지 또는 Style ID 설명서 문서를 업로드해 보세요.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* JSON Viewer Modal                                                         */}
      {/* ========================================================================= */}
      {activeJsonItem && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-3xl w-full max-h-[85vh] shadow-2xl flex flex-col overflow-hidden animate-fadeIn">
            {/* Modal Header */}
            <div className="p-5 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/90">
              <div>
                <div className="flex items-center space-x-2">
                  <h3 className="text-base font-bold text-white">문서 내용 (JSON)</h3>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                      activeJsonItem.doc_type === "설문지"
                        ? "bg-emerald-950 text-emerald-400 border border-emerald-800"
                        : "bg-purple-950 text-purple-400 border border-purple-800"
                    }`}
                  >
                    {activeJsonItem.doc_type}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mt-1 font-mono truncate max-w-md">
                  {activeJsonItem.doc_name}
                </p>
              </div>

              {/* Actions */}
              <div className="flex items-center space-x-2">
                {/* '적용' 버튼 (Style ID 설명서일 경우 '복사' 버튼 왼쪽에 배치) */}
                {activeJsonItem.doc_type === "Style ID 설명서" && (
                  <button
                    onClick={handleApplyStyleCodes}
                    disabled={applyingStyleCodes}
                    className="h-8 px-3.5 rounded-lg bg-[#FAEA4C] hover:bg-[#FAEA4C]/90 text-[#121318] text-xs font-bold border border-[#FAEA4C] flex items-center space-x-1.5 transition-all cursor-pointer disabled:opacity-50 active:scale-95 shadow-md"
                    title="해당 내용을 실제 style_codes 테이블에 갱신 (style_name→name, ko_hook→sub_title, ko_definition→definition, ko_description→description, ko_analysis→analysis)"
                  >
                    {applyingStyleCodes ? (
                      <>
                        <RefreshIcon className="w-3.5 h-3.5 animate-spin text-[#121318]" />
                        <span>적용 중...</span>
                      </>
                    ) : (
                      <>
                        <SparklesIcon className="w-3.5 h-3.5 text-[#121318]" />
                        <span>적용</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  onClick={handleCopyJson}
                  className="h-8 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white text-xs font-medium border border-zinc-700 flex items-center space-x-1.5 transition-all cursor-pointer"
                >
                  {copied ? (
                    <>
                      <CheckIcon className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">복사됨</span>
                    </>
                  ) : (
                    <>
                      <CopyIcon className="w-3.5 h-3.5" />
                      <span>복사</span>
                    </>
                  )}
                </button>
                <button
                  onClick={handleDownloadJson}
                  className="h-8 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white text-xs font-medium border border-zinc-700 flex items-center space-x-1.5 transition-all cursor-pointer"
                  title="JSON 파일로 다운로드"
                >
                  <DownloadIcon className="w-3.5 h-3.5" />
                  <span>다운로드</span>
                </button>
                <button
                  onClick={() => {
                    setActiveJsonItem(null);
                    setApplyFeedback(null);
                  }}
                  className="w-8 h-8 rounded-lg bg-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Apply Feedback Alert */}
            {applyFeedback?.success && (
              <div className="px-5 py-2.5 bg-emerald-950/80 border-b border-emerald-800/80 text-emerald-300 text-xs flex items-center justify-between animate-fadeIn">
                <span className="flex items-center space-x-2">
                  <CheckIcon className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{applyFeedback.success}</span>
                </span>
                <button
                  onClick={() => setApplyFeedback(null)}
                  className="text-emerald-400 hover:text-emerald-200"
                >
                  <CloseIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {applyFeedback?.error && (
              <div className="px-5 py-2.5 bg-red-950/80 border-b border-red-800/80 text-red-300 text-xs flex items-center justify-between whitespace-pre-line animate-fadeIn">
                <span>⚠️ {applyFeedback.error}</span>
                <button
                  onClick={() => setApplyFeedback(null)}
                  className="text-red-400 hover:text-red-200"
                >
                  <CloseIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Modal Body: JSON Content */}
            <div className="p-5 overflow-auto flex-grow bg-zinc-950 font-mono text-xs text-emerald-300 leading-relaxed">
              <pre className="whitespace-pre-wrap word-break-all select-text">
                {activeJsonItem.content}
              </pre>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-zinc-800 bg-zinc-900/60 flex items-center justify-between text-xs text-zinc-400">
              <span>기록일자: {formatDate(activeJsonItem.created_at)}</span>
              {activeJsonItem.storage_path && (
                <a
                  href={activeJsonItem.storage_path}
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-400 hover:underline flex items-center space-x-1"
                >
                  <span>원본 스토리지 파일 열기</span>
                  <ExternalLinkIcon className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Notice / Confirm Modal (Replaces window.alert / confirm) */}
      <StyleIDUpdateNoticeModal
        {...noticeModal}
        onClose={() => setNoticeModal((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
