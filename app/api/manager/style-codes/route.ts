import { NextResponse } from "next/server";

import { jsonError } from "@/lib/manager/server/auth";
import { authenticate, unauthorized } from "@/lib/supabase/route";
import { getAdminSupabase } from "@/lib/supabase/server";

/**
 * Style ID 마스터(`style_codes`) 쓰기 — 관리자 전용.
 *
 *  - `POST  /api/manager/style-codes`   새 Style ID 한 행 넣기
 *  - `PATCH /api/manager/style-codes`   기존 Style ID 의 글·번역 고치기 (`style_code` 로 고른다)
 *
 * 관리자 화면(`/manager/style-code`)의 등록·수정 모달이 부른다. 예전에는 브라우저가 표에 직접 썼고,
 * 표의 RLS 가 로그인한 사용자 모두에게 쓰기를 허용해 관리자 확인이 없었다.
 * 쓰기는 요청자의 권한(RLS)으로 한다 — `requireAdmin` 을 통과한 관리자다.
 */
export const dynamic = "force-dynamic";

const TEXT_FIELDS = ["name", "sub_title", "definition", "description", "analysis"] as const;
type TextField = (typeof TEXT_FIELDS)[number];

/** 4자리 영문 대문자. 화면은 소문자로 받아도 대문자로 바꿔 보낸다. */
const STYLE_CODE_PATTERN = /^[A-Z]{4}$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type ParsedBody = {
  styleCode: string;
  texts: Partial<Record<TextField, string>>;
  etc?: Record<string, unknown>;
  translations?: Record<string, unknown>;
};

/** 본문을 검사해 쓸 값만 골라낸다. 잘못됐으면 그대로 돌려줄 400 응답을 준다. */
async function parseBody(req: Request): Promise<ParsedBody | NextResponse> {
  const body: unknown = await req.json().catch(() => null);
  if (!isPlainObject(body)) return jsonError("요청 본문이 올바르지 않습니다.", 400);

  const styleCode = typeof body.style_code === "string" ? body.style_code.trim().toUpperCase() : "";
  if (!STYLE_CODE_PATTERN.test(styleCode)) {
    return jsonError("스타일 코드는 영문 4자리여야 합니다. (예: ECSM)", 400);
  }

  const texts: Partial<Record<TextField, string>> = {};
  for (const field of TEXT_FIELDS) {
    const value = body[field];
    if (value === undefined) continue;
    if (typeof value !== "string") return jsonError(`${field} 는 문자열이어야 합니다.`, 400);
    texts[field] = value.trim();
  }

  if (body.etc !== undefined && !isPlainObject(body.etc)) {
    return jsonError("기타(ETC)는 JSON 객체여야 합니다.", 400);
  }
  if (body.translations !== undefined && !isPlainObject(body.translations)) {
    return jsonError("translations 는 JSON 객체여야 합니다.", 400);
  }

  return {
    styleCode,
    texts,
    etc: body.etc as Record<string, unknown> | undefined,
    translations: body.translations as Record<string, unknown> | undefined,
  };
}

export async function POST(req: Request) {
  const auth = await authenticate(req);
  if (!auth) return unauthorized();

  const parsed = await parseBody(req);
  if (parsed instanceof NextResponse) return parsed;

  const { data, error } = await getAdminSupabase()
    .from("style_codes")
    .insert({
      style_code: parsed.styleCode,
      name: parsed.texts.name ?? "",
      sub_title: parsed.texts.sub_title ?? "",
      definition: parsed.texts.definition ?? "",
      description: parsed.texts.description ?? "",
      analysis: parsed.texts.analysis ?? "",
      etc: parsed.etc ?? {},
      // 번역 칸이 없는 DB(마이그레이션 전)에서도 저장되도록, 번역이 있을 때만 싣는다.
      ...(parsed.translations ? { translations: parsed.translations } : {}),
      written_by: auth.user.id,
    })
    .select()
    .single();

  if (error) {
    if (error.code === "23505") return jsonError(`이미 등록된 스타일 코드입니다: ${parsed.styleCode}`, 409);
    console.error("[manager/style-codes] create failed", error);
    return jsonError(error.message || "스타일 코드 등록에 실패했습니다.", 500);
  }
  return NextResponse.json({ styleCode: data }, { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = await authenticate(req);
  if (!auth) return unauthorized();

  const parsed = await parseBody(req);
  if (parsed instanceof NextResponse) return parsed;

  const { data, error } = await getAdminSupabase()
    .from("style_codes")
    .update({
      ...parsed.texts,
      ...(parsed.etc ? { etc: parsed.etc } : {}),
      ...(parsed.translations ? { translations: parsed.translations } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("style_code", parsed.styleCode)
    .select()
    .maybeSingle();

  if (error) {
    console.error("[manager/style-codes] update failed", error);
    return jsonError(error.message || "스타일 코드 수정에 실패했습니다.", 500);
  }
  if (!data) return jsonError(`스타일 코드를 찾을 수 없습니다: ${parsed.styleCode}`, 404);
  return NextResponse.json({ styleCode: data });
}
