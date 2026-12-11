import { NextResponse } from "next/server";
import { authenticate, unauthorized } from "@/lib/supabase/route";
import { getAdminSupabase } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const auth = await authenticate(request);
    if (!auth) return unauthorized();

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const customName = (formData.get("name") as string | null) || "";

    if (!file) {
      return NextResponse.json(
        { error: "업로드할 파일이 전달되지 않았습니다." },
        { status: 400 }
      );
    }

    if (!file.type.startsWith("image/")) {
      return NextResponse.json(
        { error: "이미지 파일만 업로드할 수 있습니다." },
        { status: 400 }
      );
    }

    const fileExt = file.name.split(".").pop() || "png";
    const baseName = (customName.trim() || file.name.replace(/\.[^/.]+$/, ""))
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "_");
    const filePath = `resources/${baseName}_${Date.now()}.${fileExt}`;

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const supabaseAdmin = getAdminSupabase();

    const { error: uploadError } = await supabaseAdmin.storage
      .from("style-images")
      .upload(filePath, buffer, {
        contentType: file.type,
        cacheControl: "31536000",
        upsert: true,
      });

    if (uploadError) {
      throw uploadError;
    }

    const { data: publicUrlData } = supabaseAdmin.storage
      .from("style-images")
      .getPublicUrl(filePath);

    const publicUrl = publicUrlData?.publicUrl || "";
    if (!publicUrl) {
      throw new Error("업로드된 이미지의 공개 URL을 생성하지 못했습니다.");
    }

    return NextResponse.json({
      publicUrl,
      filePath,
      name: baseName,
    });
  } catch (err: any) {
    console.error("Resource image upload API error:", err);
    return NextResponse.json(
      { error: err.message || "이미지 업로드 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
