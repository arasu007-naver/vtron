"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { STYLE_ID_TRAITS, type StyleIdDecisionImage } from "@/lib/stmx-core/style-id-decision";
import { listStyleIdDecisionImages } from "@/lib/manager/style-id-decision-images-api";
import ManagerNav from "@/components/manager/ManagerNav";
import StyleIDDecisionImageModal from "@/components/manager/StyleIDDecisionImageModal";

const PAGE_SIZE = 20;

export default function StyleIdDecisionImagesPage() {

  const [items, setItems] = useState<StyleIdDecisionImage[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async (pageNumber: number) => {
    setLoading(true);
    setLoadError(null);
    try {
      const { items: rows, total } = await listStyleIdDecisionImages(pageNumber, PAGE_SIZE);
      setItems(rows);
      setTotalCount(total);
      setTotalPages(Math.ceil(total / PAGE_SIZE) || 1);
    } catch (err) {
      console.error("Failed to load style id decision images:", err);
      setLoadError((err as { message?: string })?.message || "목록을 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(1);
  }, [load]);

  const handlePageChange = (newPage: number) => {
    if (newPage < 1 || newPage > totalPages) return;
    setPage(newPage);
    load(newPage);
  };

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return; // 취소하면 모달을 열지 않는다.
    setPickedFile(f);
    setIsModalOpen(true);
  };

  const handleSuccess = () => {
    setIsModalOpen(false);
    setPickedFile(null);
    setPage(1);
    load(1);
  };

  const pageBtn =
    "w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-bold hover:bg-zinc-800 disabled:opacity-30 disabled:hover:bg-zinc-900 cursor-pointer transition-colors";

  return (
    <div className="flex-grow bg-zinc-950 text-white p-6 min-h-[calc(100vh-64px)] flex flex-col">
      <ManagerNav />

      {/* Pagination 영역: 왼쪽 총 개수, 오른쪽 끝 [+] + pagination 버튼 그룹 */}
      <div
        data-testid="pagination-area"
        className="w-full max-w-7xl mx-auto flex items-center justify-between gap-4 pb-4 mb-6 border-b border-zinc-800/60"
      >
        <div className="text-xs text-zinc-400">
          총 <span className="text-[#FAEA4C] font-bold">{totalCount}</span>개
        </div>

        <div className="flex items-center space-x-3">
          <button
            type="button"
            aria-label="이미지 추가"
            title="이미지 추가"
            onClick={() => fileInputRef.current?.click()}
            className="w-8 h-8 rounded-lg bg-[#FAEA4C] text-[#121318] text-base font-black hover:bg-[#FAEA4C]/90 active:scale-95 transition-all cursor-pointer flex items-center justify-center"
          >
            +
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFilePicked}
          />

          <div className="flex items-center space-x-1">
            <button disabled={page === 1} onClick={() => handlePageChange(1)} title="첫 페이지" className={pageBtn}>
              &lt;&lt;
            </button>
            <button disabled={page === 1} onClick={() => handlePageChange(page - 1)} title="이전 페이지" className={pageBtn}>
              &lt;
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((p) => Math.abs(p - page) <= 2 || p === 1 || p === totalPages)
              .map((p, idx, arr) => {
                const isGap = idx > 0 && p - arr[idx - 1] > 1;
                return (
                  <React.Fragment key={p}>
                    {isGap && <span className="text-zinc-600 px-1 text-xs">...</span>}
                    <button
                      onClick={() => handlePageChange(p)}
                      className={`w-8 h-8 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        p === page
                          ? "bg-[#FAEA4C] text-[#121318]"
                          : "bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-800"
                      }`}
                    >
                      {p}
                    </button>
                  </React.Fragment>
                );
              })}
            <button disabled={page === totalPages} onClick={() => handlePageChange(page + 1)} title="다음 페이지" className={pageBtn}>
              &gt;
            </button>
            <button disabled={page === totalPages} onClick={() => handlePageChange(totalPages)} title="마지막 페이지" className={pageBtn}>
              &gt;&gt;
            </button>
          </div>
        </div>
      </div>

      {/* 목록 영역 */}
      <div className="w-full max-w-7xl mx-auto flex-grow flex flex-col">
        {loading ? (
          <div className="flex-grow flex items-center justify-center py-20">
            <p className="text-sm text-zinc-400 animate-pulse">목록을 불러오는 중...</p>
          </div>
        ) : loadError ? (
          <p className="py-20 text-center text-sm text-red-400">{loadError}</p>
        ) : items.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {items.map((item) => {
              const label = STYLE_ID_TRAITS.find((t) => t.value === item.trait)?.label ?? "";
              return (
                <div
                  key={item.id}
                  className="bg-zinc-900/40 border border-zinc-800/80 rounded-2xl overflow-hidden shadow-md"
                >
                  <div className="aspect-square bg-zinc-950">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.image_url}
                      alt={`${item.trait} · ${label}`}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-3 space-y-1">
                    <span className="inline-block bg-[#FAEA4C]/15 text-[#FAEA4C] border border-[#FAEA4C]/30 text-[10px] font-bold px-2 py-0.5 rounded-md">
                      {item.trait} · {label}
                    </span>
                    <p className="text-[11px] text-zinc-500">
                      {new Date(item.created_at).toLocaleString("ko-KR")}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex-grow flex items-center justify-center py-20 text-center">
            <h3 className="text-lg font-bold text-zinc-400">등록된 이미지가 없습니다.</h3>
          </div>
        )}
      </div>

      <StyleIDDecisionImageModal
        isOpen={isModalOpen}
        initialFile={pickedFile}
        onClose={() => {
          setIsModalOpen(false);
          setPickedFile(null);
        }}
        onSuccess={handleSuccess}
      />
    </div>
  );
}
