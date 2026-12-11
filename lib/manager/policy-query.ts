import type { ManagerClient as SupabaseClient } from "./browser-supabase";

import { DEFAULT_LOCALE, type Locale } from "@/lib/stmx-core/i18n/config";

/**
 * 약관 한 종류를 시행일 최신순으로 읽는다. 웹 브라우저([[fetchAllPolicies]])와 앱 라우트
 * ([[fetchAllPoliciesWith]])가 함께 쓴다 — 언어를 고르는 규칙이 둘에서 갈리지 않게 한 곳에 둔다.
 *
 * 약관은 번역이 아니라 **언어별 문서(행)** 다(docs/db-i18n-design.md 1.4). 요청 언어의 행을 읽고,
 * 그 언어 행이 하나도 없으면 한국어 행을 읽는다(`fallback: false` 면 대신 읽지 않는다 — 관리 화면).
 *
 * `locale` 컬럼은 마이그레이션(supabase/migrations/20261106000000_db_i18n.sql)으로 생긴다. 그 전의
 * DB 에서는 모든 행을 한국어판으로 본다 — 코드를 먼저 배포해도 약관 화면이 깨지지 않게 한다.
 */
/** Postgres 42703(undefined_column) — `locale` 컬럼이 아직 없는 DB. */
function isMissingLocaleColumn(error: { code?: string; message?: string }) {
  return error.code === "42703" || /column .*locale.* does not exist/i.test(error.message ?? "");
}

/**
 * PostgREST PGRST205 · Postgres 42P01 — 표가 아직 없는 DB. 새 약관 종류(marketing_policies 등)의
 * 마이그레이션 전에 코드를 배포해도 다른 종류까지 함께 읽기에 실패하지 않게, 빈 목록으로 본다.
 */
function isMissingTable(error: { code?: string }) {
  return error.code === "PGRST205" || error.code === "42P01";
}

export async function fetchPolicyRows<Row>(
  client: Pick<SupabaseClient, "from">,
  table: string,
  locale: Locale = DEFAULT_LOCALE,
  { fallback = true }: { fallback?: boolean } = {}
): Promise<Row[]> {
  const read = async (lang: Locale) => {
    const { data, error } = await client
      .from(table)
      .select("*")
      .eq("locale", lang)
      .order("effective_date", { ascending: false });
    if (error && isMissingLocaleColumn(error)) return readWithoutLocale(lang);
    if (error && isMissingTable(error)) return [] as Row[];
    if (error) throw error;
    return (data ?? []) as Row[];
  };

  // 마이그레이션 전 DB: 모든 행이 한국어판이다. 다른 언어로는 한 행도 없다.
  const readWithoutLocale = async (lang: Locale) => {
    if (lang !== DEFAULT_LOCALE) return [] as Row[];
    const { data, error } = await client.from(table).select("*").order("effective_date", { ascending: false });
    if (error) throw error;
    return (data ?? []) as Row[];
  };

  const rows = await read(locale);
  if (rows.length > 0 || !fallback || locale === DEFAULT_LOCALE) return rows;
  return read(DEFAULT_LOCALE);
}
