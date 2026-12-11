import { NextResponse } from "next/server";
import { authenticate, unauthorized } from "@/lib/supabase/route";
import { getAdminSupabase } from "@/lib/supabase/server";
import { MANAGER_BUCKETS } from "@/lib/manager/server/db-proxy";

export const dynamic = "force-dynamic";

/**
 * 관리자 화면의 Storage 호출을 서버에서 대신 실행한다.
 * multipart 본문: `op`(upload | createBucket | list | download | remove), `bucket`, `path`, `options`(JSON), `file`.
 * 버킷은 허용 목록(style-images, stmx-docs, questionaires)만 받는다.
 * `createBucket` 은 이미 있으면 실패 없이 넘어간다.
 */
export async function POST(req: Request) {
  const auth = await authenticate(req);
  if (!auth) return unauthorized();

  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "요청 본문이 올바르지 않습니다." }, { status: 400 });

  const op = String(form.get("op") ?? "");
  const bucket = String(form.get("bucket") ?? "");
  const path = String(form.get("path") ?? "");
  let options: Record<string, unknown> = {};
  try {
    options = JSON.parse(String(form.get("options") ?? "{}")) ?? {};
  } catch {
    return NextResponse.json({ error: "options 가 올바르지 않습니다." }, { status: 400 });
  }
  if (!MANAGER_BUCKETS.has(bucket)) {
    return NextResponse.json({ error: "허용되지 않은 버킷입니다." }, { status: 403 });
  }

  try {
    const storage = getAdminSupabase().storage;
    switch (op) {
      case "createBucket": {
        const { error } = await storage.createBucket(bucket, { public: options.public !== false });
        // 이미 있는 버킷이면 그대로 진행한다.
        if (error && !/already exists|duplicate/i.test(error.message)) {
          return NextResponse.json({ error: { message: error.message } });
        }
        return NextResponse.json({ error: null });
      }
      case "upload": {
        const file = form.get("file");
        if (!(file instanceof Blob)) {
          return NextResponse.json({ error: "file 이 필요합니다." }, { status: 400 });
        }
        const { error } = await storage
          .from(bucket)
          .upload(path, Buffer.from(await file.arrayBuffer()), {
            contentType: (options.contentType as string) || file.type || undefined,
            cacheControl: options.cacheControl as string | undefined,
            upsert: Boolean(options.upsert),
          });
        return NextResponse.json({ error: error ? { message: error.message } : null });
      }
      case "list": {
        const { data, error } = await storage.from(bucket).list(path, options);
        return NextResponse.json({ data, error: error ? { message: error.message } : null });
      }
      case "remove": {
        const paths = Array.isArray(options.paths) ? (options.paths as string[]) : [path];
        const { data, error } = await storage.from(bucket).remove(paths);
        return NextResponse.json({ data, error: error ? { message: error.message } : null });
      }
      case "download": {
        const { data, error } = await storage.from(bucket).download(path);
        if (error || !data) {
          return NextResponse.json({ error: { message: error?.message ?? "download failed" } }, { status: 404 });
        }
        return new NextResponse(data, { headers: { "Content-Type": data.type || "application/octet-stream" } });
      }
      default:
        return NextResponse.json({ error: "지원하지 않는 작업입니다." }, { status: 400 });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Storage 작업에 실패했습니다.";
    return NextResponse.json({ error: { message } }, { status: 500 });
  }
}
