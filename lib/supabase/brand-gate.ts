/**
 * 브랜드 계정 게이트 — 브랜드 담당자는 `/trend-track` 만 쓴다.
 *
 * 브랜드 계정 = 관리자(`profiles.is_admin`)가 아니면서 이메일이 어떤 `brands.contact_email` 과
 * 같은(대소문자 · 앞뒤 공백 무시) Supabase Auth 사용자. 별도 회원 표는 없다.
 *
 * 로그인 화면(클라이언트)도 상수를 가져다 쓰므로 서버 전용 모듈은 함수 안에서 늦게 불러온다(`admin-gate.ts` 와 같은 패턴).
 */

export const BRAND_HOME = "/trend-track";
export const NOT_BRAND_MESSAGE = "브랜드 계정만 사용할 수 있습니다.";

export interface BrandAccount {
  brandId: string;
  displayName: string;
  naverBrandName: string | null;
  slug: string | null;
  websiteUrl: string | null;
  contactName: string | null;
  contactEmail: string | null;
}

const norm = (v: string | null | undefined) => (v ?? "").trim().toLowerCase();

export const sameEmail = (a: string | null | undefined, b: string | null | undefined) =>
  norm(a) !== "" && norm(a) === norm(b);

export const BRAND_COLUMNS =
  "id, display_name, naver_brand_name, slug, website_url, contact_name, contact_email, created_at";

export interface BrandRow {
  id: string;
  display_name: string;
  naver_brand_name: string | null;
  slug: string | null;
  website_url: string | null;
  contact_name: string | null;
  contact_email: string | null;
}

export const toBrandAccount = (r: BrandRow): BrandAccount => ({
  brandId: r.id,
  displayName: r.display_name,
  naverBrandName: r.naver_brand_name ?? null,
  slug: r.slug ?? null,
  websiteUrl: r.website_url ?? null,
  contactName: r.contact_name ?? null,
  contactEmail: r.contact_email ?? null,
});

/** 이메일로 브랜드를 찾는다. 여러 행이면 created_at 이 가장 이른 것. 없거나 읽기 실패면 null(fail closed). */
export async function resolveBrandAccount(email: string | null | undefined): Promise<BrandAccount | null> {
  const target = norm(email);
  if (!target) return null;
  try {
    const { getAdminSupabase } = await import("./server");
    const escaped = target.replace(/[\\%_]/g, (c) => `\\${c}`);
    const { data, error } = await getAdminSupabase()
      .from("brands")
      .select(BRAND_COLUMNS)
      .ilike("contact_email", `%${escaped}%`)
      .order("created_at", { ascending: true });
    if (error) {
      console.error("[brand-gate] brands read failed:", error.message);
      return null;
    }
    const row = ((data ?? []) as unknown as BrandRow[]).find((r) => sameEmail(r.contact_email, target));
    return row ? toBrandAccount(row) : null;
  } catch (e) {
    console.error("[brand-gate] resolve failed:", e instanceof Error ? e.message : e);
    return null;
  }
}
