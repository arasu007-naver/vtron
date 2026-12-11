import { NextResponse } from "next/server";
import { authenticate, unauthorized } from "@/lib/supabase/route";
import { getAdminSupabase } from "@/lib/supabase/server";

async function verifyAuth(request: Request) {
  const auth = await authenticate(request);
  if (!auth) return { error: "인증이 필요합니다.", status: 401 };
  return { user: auth.user, adminClient: getAdminSupabase() };
}

// DELETE - 설문 문항 삭제
export async function DELETE(request: Request) {
  try {
    const auth = await verifyAuth(request);
    if ("error" in auth) {
      return unauthorized();
    }

    const { searchParams } = new URL(request.url);
    let id = searchParams.get("id");

    if (!id) {
      try {
        const body = await request.json();
        id = body?.id;
      } catch {
        // ignore
      }
    }

    if (!id) {
      return NextResponse.json(
        { error: "삭제할 문항의 ID가 필요합니다." },
        { status: 400 }
      );
    }

    const { data, error } = await auth.adminClient
      .from("questionnaire_items")
      .delete()
      .eq("site", "stmx")
      .eq("id", id)
      .select();

    if (error) {
      console.error("Database delete error:", error);
      return NextResponse.json(
        { error: `문항 삭제 실패: ${error.message}` },
        { status: 500 }
      );
    }

    if (!data || data.length === 0) {
      return NextResponse.json(
        { error: "삭제할 문항을 찾을 수 없거나 이미 삭제되었습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      deleted: data,
    });
  } catch (err: any) {
    console.error("Failed to delete questionnaire item:", err);
    return NextResponse.json(
      { error: err.message || "문항 삭제 중 서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
