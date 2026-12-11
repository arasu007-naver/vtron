import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/manager/server/auth";
import { getSupabaseAdmin } from "@/lib/manager/server/auth";

// GET - style_card_logs 목록 및 검색/필터/페이지네이션 조회
export async function GET(req: NextRequest) {
  try {
    const admin = await requireAdmin(req);
    if (admin instanceof NextResponse) return admin;

    const supabaseAdmin = getSupabaseAdmin();
    const { searchParams } = new URL(req.url);

    const page = parseInt(searchParams.get("page") || "1", 10);
    const pageSize = parseInt(searchParams.get("pageSize") || "20", 10);
    const reason = searchParams.get("reason") || "all";
    const sortOrder = searchParams.get("sortOrder") === "asc" ? "asc" : "desc";
    const search = searchParams.get("search")?.trim() || "";

    let query = supabaseAdmin
      .from("style_card_logs")
      .select(
        "id, user_id, style_photo_url, reason, created_at, profiles(id, nickname, username, gender, ages, style_code, style_photo_url)",
        { count: "exact" }
      );

    if (reason && reason !== "all") {
      query = query.eq("reason", reason);
    }

    query = query.order("created_at", { ascending: sortOrder === "asc" });

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    query = query.range(from, to);

    const { data, count, error } = await query;

    if (error) {
      console.error("[StyleCardLogs API] Fetch error:", error);
      return NextResponse.json(
        { error: `로그 조회 실패: ${error.message}` },
        { status: 500 }
      );
    }

    let logs = data || [];

    // 검색어가 전달된 경우 필터링 (닉네임, 유저ID, 스타일코드 등)
    if (search) {
      const q = search.toLowerCase();
      logs = logs.filter((log: any) => {
        const p = log.profiles;
        const nickname = p?.nickname?.toLowerCase() || "";
        const username = p?.username?.toLowerCase() || "";
        const userId = log.user_id?.toLowerCase() || "";
        const styleCode = p?.style_code?.toLowerCase() || "";
        const r = log.reason?.toLowerCase() || "";
        const oldUrl = log.style_photo_url?.toLowerCase() || "";
        const newUrl = p?.style_photo_url?.toLowerCase() || "";

        return (
          nickname.includes(q) ||
          username.includes(q) ||
          userId.includes(q) ||
          styleCode.includes(q) ||
          r.includes(q) ||
          oldUrl.includes(q) ||
          newUrl.includes(q)
        );
      });
    }

    return NextResponse.json({
      success: true,
      logs,
      totalCount: count || 0,
      page,
      pageSize,
    });
  } catch (err: any) {
    console.error("[StyleCardLogs API] Unexpected error:", err);
    return NextResponse.json(
      { error: err.message || "서버 내부 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

// DELETE - style_card_logs 항목 삭제 (단건 또는 일괄)
export async function DELETE(req: NextRequest) {
  try {
    const admin = await requireAdmin(req);
    if (admin instanceof NextResponse) return admin;

    const supabaseAdmin = getSupabaseAdmin();
    const body = await req.json().catch(() => ({}));
    const { searchParams } = new URL(req.url);

    let idsToDelete: number[] = [];
    if (Array.isArray(body.ids) && body.ids.length > 0) {
      idsToDelete = body.ids.map(Number).filter((n: number) => !isNaN(n));
    } else if (searchParams.get("id")) {
      const singleId = Number(searchParams.get("id"));
      if (!isNaN(singleId)) idsToDelete = [singleId];
    }

    if (idsToDelete.length === 0) {
      return NextResponse.json(
        { error: "삭제할 로그 ID가 지정되지 않았습니다." },
        { status: 400 }
      );
    }

    const { error } = await supabaseAdmin
      .from("style_card_logs")
      .delete()
      .in("id", idsToDelete);

    if (error) {
      console.error("[StyleCardLogs API] Delete error:", error);
      return NextResponse.json(
        { error: `로그 삭제 실패: ${error.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      deletedCount: idsToDelete.length,
      deletedIds: idsToDelete,
    });
  } catch (err: any) {
    console.error("[StyleCardLogs API] Unexpected delete error:", err);
    return NextResponse.json(
      { error: err.message || "서버 내부 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
