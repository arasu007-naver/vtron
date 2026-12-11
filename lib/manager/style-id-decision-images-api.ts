import {
  isStyleIdTrait,
  type StyleIdDecisionImage,
  type StyleIdTrait,
} from "@/lib/stmx-core/style-id-decision";

import { supabase } from "./browser-supabase";

const BUCKET = "style-images";
const TABLE = "style_id_decision_images";

export async function listStyleIdDecisionImages(
  page: number,
  pageSize: number,
): Promise<{ items: StyleIdDecisionImage[]; total: number }> {
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const { data, count, error } = await supabase
    .from(TABLE)
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);
  if (error) throw error;
  return { items: (data || []) as StyleIdDecisionImage[], total: count || 0 };
}

export async function createStyleIdDecisionImage(
  file: File,
  trait: StyleIdTrait,
): Promise<StyleIdDecisionImage> {
  if (!isStyleIdTrait(trait)) {
    throw new Error("성향 값이 올바르지 않습니다.");
  }
  if (!file.type.startsWith("image/")) {
    throw new Error("이미지 파일만 등록할 수 있습니다.");
  }

  const ext = file.name.includes(".") ? file.name.split(".").pop() : file.type.split("/")[1];
  const storagePath = `style-id-decision/${crypto.randomUUID()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(storagePath, file, { cacheControl: "3600", upsert: false });
  if (uploadError) throw uploadError;

  const { data: publicUrlData } = supabase.storage.from(BUCKET).getPublicUrl(storagePath);

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { data, error } = await supabase
      .from(TABLE)
      .insert({
        image_url: publicUrlData.publicUrl,
        storage_path: storagePath,
        trait,
        created_by: user?.id ?? null,
      })
      .select("*")
      .single();
    if (error) throw error;
    return data as StyleIdDecisionImage;
  } catch (err) {
    await supabase.storage.from(BUCKET).remove([storagePath]);
    throw err;
  }
}
