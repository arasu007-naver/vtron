"use client";

import React, { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/manager/browser-supabase";

export interface ResourceItem {
  id?: string;
  resource_type: string;
  name: string;
  value: string;
  description?: string | null;
  created_at?: string;
  updated_at?: string;
  written_by?: string | null;
}

interface ResourceFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  resourceToEdit?: ResourceItem | null;
}

const RESOURCE_TYPES = [
  { value: "image", label: "이미지 (image)" },
  { value: "text", label: "텍스트 (text)" },
  { value: "link", label: "링크 URL (link)" },
  { value: "json", label: "JSON 데이터 (json)" },
  { value: "html", label: "HTML 코드 (html)" },
  { value: "custom", label: "직접 입력 (custom)" },
];

export default function ResourceFormModal({
  isOpen,
  onClose,
  onSuccess,
  resourceToEdit,
}: ResourceFormModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedTypeOption, setSelectedTypeOption] = useState("image");
  const [customType, setCustomType] = useState("");
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [description, setDescription] = useState("");

  const [loading, setLoading] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [previewError, setPreviewError] = useState(false);

  useEffect(() => {
    if (isOpen) {
      if (resourceToEdit) {
        const matchingType = RESOURCE_TYPES.find(
          (t) => t.value === resourceToEdit.resource_type
        );
        if (matchingType) {
          setSelectedTypeOption(matchingType.value);
          setCustomType("");
        } else {
          setSelectedTypeOption("custom");
          setCustomType(resourceToEdit.resource_type || "");
        }
        setName(resourceToEdit.name || "");
        setValue(resourceToEdit.value || "");
        setDescription(resourceToEdit.description || "");
      } else {
        setSelectedTypeOption("image");
        setCustomType("");
        setName("");
        setValue("");
        setDescription("");
      }
      setErrorMsg("");
      setSuccessMsg("");
      setPreviewError(false);
    }
  }, [isOpen, resourceToEdit]);

  useEffect(() => {
    setPreviewError(false);
  }, [value]);

  if (!isOpen) return null;

  const currentResourceType =
    selectedTypeOption === "custom"
      ? customType.trim().toLowerCase()
      : selectedTypeOption;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setErrorMsg("이미지 파일만 업로드할 수 있습니다.");
      return;
    }

    setUploadingImage(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        throw new Error("로그인 세션이 만료되었습니다. 다시 로그인해 주세요.");
      }

      const formData = new FormData();
      formData.append("file", file);
      if (name.trim()) {
        formData.append("name", name.trim());
      }

      const response = await fetch("/api/manager/resources/upload", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "이미지 업로드에 실패했습니다.");
      }

      const publicUrl = data.publicUrl;
      if (!publicUrl) {
        throw new Error("업로드된 이미지의 공개 URL을 생성하지 못했습니다.");
      }

      // Automatically fill value field
      setValue(publicUrl);

      // Auto-set resource type to 'image'
      setSelectedTypeOption("image");

      // Auto-fill name if currently empty
      if (!name.trim()) {
        const generatedName = file.name
          .replace(/\.[^/.]+$/, "")
          .replace(/[^a-zA-Z0-9_-]/g, "_");
        setName(generatedName);
      }

      setSuccessMsg("이미지가 Storage에 성공적으로 업로드되어 URL이 적용되었습니다.");
    } catch (err: any) {
      console.error("Storage image upload failed:", err);
      setErrorMsg(err.message || "이미지 업로드 중 오류가 발생했습니다.");
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || deleting || uploadingImage) return;

    if (!currentResourceType) {
      setErrorMsg("리소스 타입을 지정해 주세요.");
      return;
    }

    if (!name.trim()) {
      setErrorMsg("리소스 이름(식별자)을 입력해 주세요.");
      return;
    }

    if (!value.trim()) {
      setErrorMsg("리소스 값을 입력해 주세요.");
      return;
    }

    // JSON format check
    if (currentResourceType === "json") {
      try {
        JSON.parse(value.trim());
      } catch {
        setErrorMsg("올바른 JSON 형식인지 확인해 주세요.");
        return;
      }
    }

    setLoading(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        throw new Error("로그인 세션이 만료되었습니다. 다시 로그인해 주세요.");
      }

      if (resourceToEdit?.id) {
        const res = await fetch("/api/manager/resources", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            id: resourceToEdit.id,
            resource_type: currentResourceType,
            name: name.trim(),
            value: value.trim(),
            description: description.trim() || null,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "리소스 수정에 실패했습니다.");
        }
      } else {
        const res = await fetch("/api/manager/resources", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            resource_type: currentResourceType,
            name: name.trim(),
            value: value.trim(),
            description: description.trim() || null,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "리소스 등록에 실패했습니다.");
        }
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      console.error("Failed to save resource:", err);
      setErrorMsg(err.message || "리소스 저장에 실패했습니다.");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!resourceToEdit?.id || deleting || loading || uploadingImage) return;

    if (!confirm(`'${resourceToEdit.name}' 리소스를 정말 삭제하시겠습니까?`)) {
      return;
    }

    setDeleting(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        throw new Error("로그인 세션이 만료되었습니다. 다시 로그인해 주세요.");
      }

      const res = await fetch(`/api/manager/resources?id=${resourceToEdit.id}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "리소스 삭제에 실패했습니다.");
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      console.error("Failed to delete resource:", err);
      setErrorMsg(err.message || "리소스 삭제에 실패했습니다.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div
        className="w-full max-w-2xl bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl p-6 relative my-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-zinc-800">
          <div>
            <h3 className="text-lg font-bold text-white">
              {resourceToEdit ? "리소스 수정" : "신규 리소스 등록"}
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              서비스 전반에서 사용되는 문자열, 이미지 링크, 데이터 리소스를 관리합니다.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="mt-4 p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-xs font-medium">
            {errorMsg}
          </div>
        )}

        {/* Success Alert */}
        {successMsg && (
          <div className="mt-4 p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400 text-xs font-medium">
            {successMsg}
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="space-y-4 mt-5">
          {/* Resource Type Selection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-400 mb-2">
                리소스 타입 (Type) <span className="text-red-400">*</span>
              </label>
              <select
                value={selectedTypeOption}
                onChange={(e) => setSelectedTypeOption(e.target.value)}
                disabled={loading || deleting || uploadingImage}
                className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-xl px-3 text-sm text-white focus:outline-none focus:border-[#FAEA4C] transition-colors cursor-pointer"
              >
                {RESOURCE_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
            </div>

            {selectedTypeOption === "custom" && (
              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-2">
                  직접 입력 타입명 <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  placeholder="예: audio, video, svg"
                  value={customType}
                  onChange={(e) => setCustomType(e.target.value)}
                  disabled={loading || deleting || uploadingImage}
                  className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-xl px-4 text-sm text-white focus:outline-none focus:border-[#FAEA4C] transition-colors"
                />
              </div>
            )}
          </div>

          {/* Name (Identifier Key) */}
          <div>
            <label className="block text-xs font-semibold text-zinc-400 mb-2">
              리소스 이름 (Name / Key) <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              placeholder="예: landing_hero_image, invite_share_title, terms_url"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={loading || deleting || uploadingImage}
              className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-xl px-4 text-sm text-white font-mono focus:outline-none focus:border-[#FAEA4C] transition-colors"
            />
            <p className="text-[11px] text-zinc-500 mt-1">
              영문, 숫자, 밑줄(_) 또는 하이픈(-)을 권장합니다. (고유 식별자)
            </p>
          </div>

          {/* Value Field & File Upload Option */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-semibold text-zinc-400">
                값 / 내용 (Value) <span className="text-red-400">*</span>
              </label>

              {/* Image File Upload Button */}
              <div className="flex items-center space-x-2">
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingImage || loading || deleting}
                  className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-cyan-400 hover:text-cyan-300 border border-zinc-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                  title="Supabase Storage에 이미지 파일을 업로드하고 생성된 공개 URL을 값에 자동 입력합니다."
                >
                  <span>{uploadingImage ? "⏳" : "📁"}</span>
                  <span>{uploadingImage ? "업로드 중..." : "이미지 파일 업로드"}</span>
                </button>
              </div>
            </div>

            <textarea
              rows={currentResourceType === "image" || currentResourceType === "link" ? 3 : 5}
              placeholder={
                currentResourceType === "image"
                  ? "https://... 이미지 URL을 직접 입력하거나 우측 상단의 '이미지 파일 업로드' 버튼을 클릭하세요."
                  : currentResourceType === "json"
                  ? '{\n  "key": "value"\n}'
                  : "리소스에 담길 텍스트나 URL 값을 입력하세요."
              }
              value={value}
              onChange={(e) => setValue(e.target.value)}
              disabled={loading || deleting || uploadingImage}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-4 text-sm text-white font-mono focus:outline-none focus:border-[#FAEA4C] transition-colors resize-y"
            />
          </div>

          {/* Live Image Preview (if image type and has value) */}
          {currentResourceType === "image" && value.trim() && (
            <div className="p-3 bg-zinc-950 border border-zinc-800 rounded-xl">
              <span className="block text-[11px] font-semibold text-zinc-400 mb-2">
                이미지 실시간 미리보기
              </span>
              <div className="flex items-center justify-center bg-zinc-900/50 rounded-lg p-2 min-h-[120px] max-h-[220px] overflow-hidden">
                {!previewError ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={value.trim()}
                    alt="Resource Preview"
                    onError={() => setPreviewError(true)}
                    className="max-h-[200px] max-w-full object-contain rounded-md shadow-md"
                  />
                ) : (
                  <div className="text-center text-xs text-red-400 py-4">
                    ⚠️ 유효한 이미지 URL이 아니거나 이미지를 불러올 수 없습니다.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-zinc-400 mb-2">
              설명 (Description / 용도 메모)
            </label>
            <input
              type="text"
              placeholder="예: 랜딩 페이지 상단 메인 배너 이미지"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={loading || deleting || uploadingImage}
              className="w-full h-11 bg-zinc-950 border border-zinc-800 rounded-xl px-4 text-sm text-white focus:outline-none focus:border-[#FAEA4C] transition-colors"
            />
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-between pt-4 border-t border-zinc-800 mt-6">
            {resourceToEdit ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting || loading || uploadingImage}
                className="px-4 h-11 rounded-xl text-xs font-bold bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
              >
                {deleting ? "삭제 중..." : "리소스 삭제"}
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center space-x-3">
              <button
                type="button"
                onClick={onClose}
                disabled={loading || deleting || uploadingImage}
                className="px-5 h-11 rounded-xl text-sm font-semibold border border-zinc-700 text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-50"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={loading || deleting || uploadingImage}
                className="px-6 h-11 rounded-xl text-sm font-bold bg-[#FAEA4C] text-[#121318] hover:bg-[#FAEA4C]/90 active:scale-95 transition-all flex items-center justify-center cursor-pointer disabled:bg-zinc-800 disabled:text-zinc-500"
              >
                {loading
                  ? "저장 중..."
                  : resourceToEdit
                  ? "수정 완료"
                  : "등록하기"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
