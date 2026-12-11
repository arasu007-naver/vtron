import * as XLSX from "xlsx";
import { mergeTranslations, type Translations } from "@/lib/stmx-core/i18n/localize";
import { supabase } from "./browser-supabase";

export type DocType = "설문지" | "Style ID 설명서";

export interface DocsLogItem {
  id: number;
  created_at: string;
  created_by: string | null;
  doc_name: string;
  doc_type: string;
  content: string | null;
  storage_path: string;
  profile?: {
    id: string;
    nickname?: string;
    is_admin?: boolean;
  } | null;
}

export interface CreateDocsLogInput {
  doc_name: string;
  doc_type: string;
  content: string | null;
  storage_path: string;
  created_by?: string | null;
}

/**
 * Parses uploaded file (CSV, Excel, JSON, text) into a formatted JSON string.
 */
export async function parseFileToJsonString(file: File): Promise<{
  jsonString: string;
  summary: string;
  rowCount?: number;
}> {
  const fileName = file.name.toLowerCase();
  const fileExt = fileName.split(".").pop() || "";

  // 1. CSV or Excel (.xlsx, .xls, .tsv, .csv)
  if (["xlsx", "xls", "csv", "tsv"].includes(fileExt)) {
    const arrayBuffer = await file.arrayBuffer();
    const workbook = XLSX.read(arrayBuffer, { type: "array" });
    const sheetNames = workbook.SheetNames;

    if (sheetNames.length === 0) {
      return {
        jsonString: JSON.stringify({ message: "빈 파일입니다." }, null, 2),
        summary: "0개 시트 (내용 없음)",
        rowCount: 0,
      };
    }

    if (sheetNames.length === 1) {
      const sheetName = sheetNames[0];
      const sheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });
      return {
        jsonString: JSON.stringify(rows, null, 2),
        summary: `${rows.length}개 행 (Sheet: ${sheetName})`,
        rowCount: rows.length,
      };
    }

    // Multiple sheets
    const allSheetsData: Record<string, any[]> = {};
    let totalRows = 0;
    for (const sheetName of sheetNames) {
      const sheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });
      allSheetsData[sheetName] = rows;
      totalRows += rows.length;
    }

    return {
      jsonString: JSON.stringify(allSheetsData, null, 2),
      summary: `${sheetNames.length}개 시트 (총 ${totalRows}개 행)`,
      rowCount: totalRows,
    };
  }

  // 2. JSON (.json)
  if (fileExt === "json") {
    const text = await file.text();
    try {
      const parsed = JSON.parse(text);
      const isArray = Array.isArray(parsed);
      return {
        jsonString: JSON.stringify(parsed, null, 2),
        summary: isArray ? `${parsed.length}개 항목 JSON 배열` : "JSON 객체",
        rowCount: isArray ? parsed.length : 1,
      };
    } catch {
      return {
        jsonString: JSON.stringify({ raw_text: text }, null, 2),
        summary: "일반 텍스트 JSON",
      };
    }
  }

  // 3. Text or Markdown (.txt, .md, .html, .xml)
  if (["txt", "md", "html", "xml", "log"].includes(fileExt) || file.type.startsWith("text/")) {
    const text = await file.text();
    const lines = text.split("\n").filter((l) => l.trim().length > 0);
    return {
      jsonString: JSON.stringify(
        {
          fileName: file.name,
          totalLines: lines.length,
          lines: lines,
          rawText: text,
        },
        null,
        2
      ),
      summary: `${lines.length}줄 텍스트`,
      rowCount: lines.length,
    };
  }

  // 4. Other files (PDF, DOCX, Images, etc.) -> Metadata structure
  return {
    jsonString: JSON.stringify(
      {
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type || "application/octet-stream",
        lastModified: new Date(file.lastModified).toISOString(),
        uploadedAt: new Date().toISOString(),
      },
      null,
      2
    ),
    summary: `${(file.size / 1024).toFixed(1)} KB 바이너리 문서`,
  };
}

/**
 * Uploads a document file to Supabase Storage 'stmx-docs' bucket.
 */
export async function uploadDocFileToStorage(
  file: File,
  docType: string
): Promise<{ storagePath: string; publicUrl: string }> {
  // Ensure bucket exists on client side if needed
  try {
    await supabase.storage.createBucket("stmx-docs", { public: true });
  } catch {
    // Ignore error if bucket already exists
  }

  const fileExt = file.name.split(".").pop() || "dat";
  const rawBaseName = file.name.replace(/\.[^/.]+$/, "");
  const sanitizedBaseName = rawBaseName
    .toLowerCase()
    .replace(/[^a-z0-9가-힣_-]/g, "_")
    .slice(0, 50);

  const folderName = docType === "설문지" ? "questionnaires" : "style-id";
  const uniqueId = Date.now();
  const filePath = `${folderName}/${uniqueId}_${sanitizedBaseName}.${fileExt}`;

  const { error: uploadError } = await supabase.storage
    .from("stmx-docs")
    .upload(filePath, file, {
      contentType: file.type || "application/octet-stream",
      cacheControl: "3600",
      upsert: true,
    });

  if (uploadError) {
    throw new Error(`스토리지 업로드 실패: ${uploadError.message}`);
  }

  const { data: publicUrlData } = supabase.storage
    .from("stmx-docs")
    .getPublicUrl(filePath);

  const publicUrl = publicUrlData?.publicUrl || "";
  if (!publicUrl) {
    throw new Error("업로드된 문서의 공개 URL을 가져올 수 없습니다.");
  }

  return {
    storagePath: publicUrl,
    publicUrl,
  };
}

/**
 * Fetches all docs log entries with user profile information.
 */
export async function getDocsLogs(filter?: { docType?: string; search?: string }): Promise<DocsLogItem[]> {
  let query = supabase
    .from("docs_log")
    .select(`
      id,
      created_at,
      created_by,
      doc_name,
      doc_type,
      content,
      storage_path,
      profile:profiles(id, nickname, is_admin)
    `)
    .order("created_at", { ascending: false });

  if (filter?.docType && filter.docType !== "전체") {
    query = query.eq("doc_type", filter.docType);
  }

  if (filter?.search && filter.search.trim()) {
    query = query.ilike("doc_name", `%${filter.search.trim()}%`);
  }

  const { data, error } = await query;
  if (error) {
    throw error;
  }

  return (data || []) as unknown as DocsLogItem[];
}

/**
 * Creates a new docs_log record in the database.
 */
export async function createDocsLog(input: CreateDocsLogInput): Promise<DocsLogItem> {
  const { data, error } = await supabase
    .from("docs_log")
    .insert({
      doc_name: input.doc_name.trim(),
      doc_type: input.doc_type.trim(),
      content: input.content || null,
      storage_path: input.storage_path.trim(),
      created_by: input.created_by || null,
    })
    .select()
    .single();

  if (error) {
    throw error;
  }

  return data as unknown as DocsLogItem;
}

/**
 * Deletes a docs_log record and cleans up storage file if feasible.
 */
export async function deleteDocsLog(id: number, storagePath?: string): Promise<void> {
  // 1. Delete from database
  const { error } = await supabase
    .from("docs_log")
    .delete()
    .eq("id", id);

  if (error) {
    throw error;
  }

  // 2. Try removing from storage
  if (storagePath) {
    try {
      const match = storagePath.match(/stmx-docs\/(.+)$/);
      if (match && match[1]) {
        const objectPath = decodeURIComponent(match[1]);
        await supabase.storage.from("stmx-docs").remove([objectPath]);
      }
    } catch (e) {
      console.warn("Failed to delete storage file:", e);
    }
  }
}

export interface ExtractedStyleCode {
  style_code: string;
  name: string;
  sub_title: string;
  definition: string;
  description: string;
  analysis: string;
  /**
   * 문서의 영문 칸(en_hook · en_definition · en_description · en_analysis). 하나도 없으면 undefined —
   * 그때는 DB 의 영문 번역을 건드리지 않는다.
   */
  en?: Partial<Record<"sub_title" | "definition" | "description" | "analysis", string>>;
}

/**
 * Parses Style ID document JSON string and extracts matching style code records.
 * Mappings:
 * - style_code -> style_code (4-letter code, e.g. ECSM)
 * - style_name -> name
 * - ko_hook -> sub_title
 * - ko_definition -> definition
 * - ko_description -> description
 * - ko_analysis -> analysis
 * - en_hook / en_definition / en_description / en_analysis -> translations.en (있을 때만)
 */
export function extractStyleCodesFromJson(jsonString: string): ExtractedStyleCode[] {
  if (!jsonString || !jsonString.trim()) return [];

  let data: any;
  try {
    data = JSON.parse(jsonString);
  } catch {
    return [];
  }

  const toExtracted = (row: any, fallbackCode?: string): ExtractedStyleCode | null => {
    if (!row || typeof row !== "object") return null;

    const rawCode =
      row.style_code ||
      row.styleCode ||
      row["style code"] ||
      row["Style Code"] ||
      row["스타일코드"] ||
      row.code ||
      fallbackCode;

    if (!rawCode || typeof rawCode !== "string") return null;
    const cleanCode = rawCode.trim().toUpperCase();
    if (cleanCode.length !== 4) return null;

    const name = String(
      row.style_name ??
      row.styleName ??
      row["style name"] ??
      row["Style Name"] ??
      row["스타일명"] ??
      row.name ??
      ""
    ).trim();

    const sub_title = String(
      row.ko_hook ??
      row.hook ??
      row.sub_title ??
      row.subTitle ??
      row.subtitle ??
      row["한글 훅"] ??
      row["훅"] ??
      ""
    ).trim();

    const definition = String(
      row.ko_definition ??
      row.definition ??
      row["한글 정의"] ??
      row["정의"] ??
      ""
    ).trim();

    const description = String(
      row.ko_description ??
      row.description ??
      row["한글 특성"] ??
      row["특성"] ??
      row["설명"] ??
      ""
    ).trim();

    const analysis = String(
      row.ko_analysis ??
      row.analysis ??
      row["한글 분석"] ??
      row["분석"] ??
      ""
    ).trim();

    const pick = (...keys: string[]) => {
      for (const key of keys) {
        const value = row[key];
        if (value !== undefined && value !== null && String(value).trim() !== "") return String(value).trim();
      }
      return undefined;
    };
    const en = {
      sub_title: pick("en_hook", "hook_en", "English Hook"),
      definition: pick("en_definition", "definition_en", "English Definition"),
      description: pick("en_description", "description_en", "English Description"),
      analysis: pick("en_analysis", "analysis_en", "English Analysis"),
    };
    const hasEnglish = Object.values(en).some((value) => value !== undefined);

    return {
      style_code: cleanCode,
      name,
      sub_title,
      definition,
      description,
      analysis,
      ...(hasEnglish ? { en } : {}),
    };
  };

  const results: ExtractedStyleCode[] = [];

  if (Array.isArray(data)) {
    for (const item of data) {
      const extracted = toExtracted(item);
      if (extracted) results.push(extracted);
    }
  } else if (data && typeof data === "object") {
    for (const [key, val] of Object.entries(data)) {
      if (Array.isArray(val)) {
        for (const item of val) {
          const extracted = toExtracted(item);
          if (extracted) results.push(extracted);
        }
      } else if (val && typeof val === "object") {
        const extracted = toExtracted(val, key);
        if (extracted) results.push(extracted);
      }
    }

    if (results.length === 0) {
      const extracted = toExtracted(data);
      if (extracted) results.push(extracted);
    }
  }

  // Deduplicate by style_code
  const map = new Map<string, ExtractedStyleCode>();
  for (const item of results) {
    map.set(item.style_code, item);
  }
  return Array.from(map.values());
}

/**
 * Updates style_codes table with the extracted records.
 */
export async function applyStyleCodesUpdate(
  items: ExtractedStyleCode[]
): Promise<{ updatedCount: number; errors: string[] }> {
  let updatedCount = 0;
  const errors: string[] = [];

  for (const item of items) {
    try {
      // 문서에 영문 칸이 있을 때만 번역을 바꾼다. 다른 언어(ja·zh)의 번역은 이어받는다.
      let translations: Translations | undefined;
      if (item.en) {
        const { data: current, error: currentError } = await supabase
          .from("style_codes")
          .select("translations")
          .eq("style_code", item.style_code)
          .maybeSingle();
        if (currentError) throw currentError;
        translations = mergeTranslations(current?.translations, "en", item.en);
      }

      const { data, error } = await supabase
        .from("style_codes")
        .update({
          name: item.name,
          sub_title: item.sub_title,
          definition: item.definition,
          description: item.description,
          analysis: item.analysis,
          ...(translations ? { translations } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq("style_code", item.style_code)
        .select();

      if (error) {
        errors.push(`${item.style_code}: ${error.message}`);
      } else if (!data || data.length === 0) {
        // If not found, try insert
        const { error: insertError } = await supabase
          .from("style_codes")
          .insert({
            style_code: item.style_code,
            name: item.name,
            sub_title: item.sub_title,
            definition: item.definition,
            description: item.description,
            analysis: item.analysis,
            ...(translations ? { translations } : {}),
            etc: {},
          });

        if (insertError) {
          errors.push(`${item.style_code}: ${insertError.message}`);
        } else {
          updatedCount++;
        }
      } else {
        updatedCount++;
      }
    } catch (e: any) {
      errors.push(`${item.style_code}: ${e.message}`);
    }
  }

  return { updatedCount, errors };
}

