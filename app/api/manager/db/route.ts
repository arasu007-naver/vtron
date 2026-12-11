import { NextResponse } from "next/server";
import { authenticate, unauthorized } from "@/lib/supabase/route";
import { getAdminSupabase } from "@/lib/supabase/server";
import {
  MANAGER_RPCS,
  MANAGER_TABLES,
  applyOps,
  isQueryOps,
} from "@/lib/manager/server/db-proxy";

export const dynamic = "force-dynamic";

/**
 * 관리자 화면의 표 · RPC 호출을 서버에서 대신 실행한다(브라우저는 Supabase SDK 를 직접 부르지 않는다).
 * 본문: `{ table, ops }` 또는 `{ rpc, args, ops }`. 응답은 Supabase 결과 모양 `{ data, error, count }` 그대로.
 */
export async function POST(req: Request) {
  const auth = await authenticate(req);
  if (!auth) return unauthorized();

  let body: { table?: unknown; rpc?: unknown; args?: unknown; ops?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "요청 본문이 올바르지 않습니다." }, { status: 400 });
  }

  const ops = body.ops ?? [];
  if (!isQueryOps(ops)) {
    return NextResponse.json({ error: "허용되지 않은 쿼리입니다." }, { status: 400 });
  }

  try {
    const admin = getAdminSupabase();
    let builder;
    if (typeof body.rpc === "string") {
      if (!MANAGER_RPCS.has(body.rpc)) {
        return NextResponse.json({ error: "허용되지 않은 RPC 입니다." }, { status: 403 });
      }
      builder = admin.rpc(body.rpc, (body.args as Record<string, unknown>) ?? {});
    } else if (typeof body.table === "string") {
      if (!MANAGER_TABLES.has(body.table)) {
        return NextResponse.json({ error: "허용되지 않은 표입니다." }, { status: 403 });
      }
      builder = admin.from(body.table);
    } else {
      return NextResponse.json({ error: "table 또는 rpc 가 필요합니다." }, { status: 400 });
    }

    const { data, error, count } = await applyOps(builder, ops);
    return NextResponse.json({ data: data ?? null, error: error ?? null, count: count ?? null });
  } catch (err) {
    const message = err instanceof Error ? err.message : "쿼리 실행에 실패했습니다.";
    return NextResponse.json({ error: { message } }, { status: 500 });
  }
}
