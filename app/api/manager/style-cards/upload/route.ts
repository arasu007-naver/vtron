import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/manager/server/auth";
import { getAdminSupabase } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  try {
    const supabaseAdmin = getAdminSupabase();
    const admin = await requireAdmin(req);
    if (admin instanceof NextResponse) return admin;

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const id = formData.get("id") as string | null;
    const style_code = formData.get("style_code") as string | null;
    const ages = formData.get("ages") as string | null;
    const gender = formData.get("gender") as string | null;

    if (!file || !id) {
      return NextResponse.json(
        { error: "파일(file)과 템플릿 ID(id)는 필수입니다." },
        { status: 400 }
      );
    }

    const fileBuffer = Buffer.from(await file.arrayBuffer());
    const fileExt = file.name.split(".").pop() || "png";
    const timestamp = Date.now();
    const storagePath = `templates/${ages || "unknown"}_${style_code || "unknown"}_${gender || "unknown"}_${timestamp}.${fileExt}`;

    // 1. Supabase Storage 업로드
    const { data: uploadData, error: uploadError } = await supabaseAdmin.storage
      .from("style-images")
      .upload(storagePath, fileBuffer, {
        contentType: file.type || "image/png",
        upsert: true,
      });

    if (uploadError) {
      console.error("[Upload API] Storage error:", uploadError);
      return NextResponse.json(
        { error: `스토리지 업로드 실패: ${uploadError.message}` },
        { status: 500 }
      );
    }

    // 2. Public URL 획득
    const { data: publicUrlData } = supabaseAdmin.storage
      .from("style-images")
      .getPublicUrl(storagePath);

    const imageUrl = publicUrlData.publicUrl;

    // 3. style_templates 테이블 업데이트
    const { error: dbError } = await supabaseAdmin
      .from("style_templates")
      .update({ imageUrl })
      .eq("id", id);

    if (dbError) {
      console.error("[Upload API] DB error:", dbError);
      // "imageUrl" vs "imageurl" fallback 시도
      const { error: fallbackError } = await supabaseAdmin
        .from("style_templates")
        .update({ imageurl: imageUrl })
        .eq("id", id);

      if (fallbackError) {
        return NextResponse.json(
          { error: `데이터베이스 업데이트 실패: ${dbError.message}` },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({
      success: true,
      imageUrl,
      storagePath,
      message: "이미지가 성공적으로 교체되었습니다.",
    });
  } catch (err: any) {
    console.error("[Upload API] Unexpected error:", err);
    return NextResponse.json(
      { error: err.message || "서버 내부 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
