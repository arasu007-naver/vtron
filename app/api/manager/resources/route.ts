import { NextResponse } from "next/server";
import { authenticate, unauthorized } from "@/lib/supabase/route";
import { getAdminSupabase } from "@/lib/supabase/server";

async function verifyAdmin(request: Request) {
  const auth = await authenticate(request);
  if (!auth) return { error: "인증이 필요합니다.", status: 401 };
  return { user: auth.user, adminClient: getAdminSupabase() };
}

// POST - 신규 리소스 생성
export async function POST(request: Request) {
  try {
    const auth = await verifyAdmin(request);
    if ("error" in auth) {
      return unauthorized();
    }

    const body = await request.json();
    const { resource_type, name, value, description } = body;

    if (!resource_type || !name || !value) {
      return NextResponse.json(
        { error: "리소스 타입, 이름, 값은 필수 항목입니다." },
        { status: 400 }
      );
    }

    const { data, error } = await auth.adminClient
      .from("resources")
      .insert({
        resource_type: resource_type.trim(),
        name: name.trim(),
        value: value.trim(),
        description: description?.trim() || null,
        written_by: auth.user.id,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "이미 동일한 이름의 리소스가 존재합니다." },
          { status: 400 }
        );
      }
      throw error;
    }

    return NextResponse.json({ resource: data });
  } catch (err: any) {
    console.error("Failed to insert resource:", err);
    return NextResponse.json(
      { error: err.message || "리소스 생성에 실패했습니다." },
      { status: 500 }
    );
  }
}

// PUT - 기존 리소스 수정
export async function PUT(request: Request) {
  try {
    const auth = await verifyAdmin(request);
    if ("error" in auth) {
      return unauthorized();
    }

    const body = await request.json();
    const { id, resource_type, name, value, description } = body;

    if (!id || !resource_type || !name || !value) {
      return NextResponse.json(
        { error: "ID, 리소스 타입, 이름, 값은 필수 항목입니다." },
        { status: 400 }
      );
    }

    const { data, error } = await auth.adminClient
      .from("resources")
      .update({
        resource_type: resource_type.trim(),
        name: name.trim(),
        value: value.trim(),
        description: description?.trim() || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "이미 동일한 이름의 리소스가 존재합니다." },
          { status: 400 }
        );
      }
      throw error;
    }

    return NextResponse.json({ resource: data });
  } catch (err: any) {
    console.error("Failed to update resource:", err);
    return NextResponse.json(
      { error: err.message || "리소스 수정에 실패했습니다." },
      { status: 500 }
    );
  }
}

// DELETE - 리소스 삭제
export async function DELETE(request: Request) {
  try {
    const auth = await verifyAdmin(request);
    if ("error" in auth) {
      return unauthorized();
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { error: "삭제할 리소스 ID가 필요합니다." },
        { status: 400 }
      );
    }

    const { error } = await auth.adminClient
      .from("resources")
      .delete()
      .eq("id", id);

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("Failed to delete resource:", err);
    return NextResponse.json(
      { error: err.message || "리소스 삭제에 실패했습니다." },
      { status: 500 }
    );
  }
}
