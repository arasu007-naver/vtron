/**
 * 관리자 화면(/manager/*)이 브라우저에서 직접 부르던 Supabase 호출을 서버에서 다시 실행한다.
 *
 * 브라우저(`lib/manager/browser-supabase.ts`)는 Supabase SDK 의 쿼리 체인(`.from().select().eq()…`)을
 * 연산 목록으로 기록해 `/api/manager/db` 로 보내고, 여기서 서비스 롤 클라이언트로 그대로 재생한다.
 * 라우트가 `authenticate()` 로 관리자만 통과시키고, 아래 허용 목록의 표 · RPC · 버킷 · 메서드만 받는다.
 */

/** 화면이 읽고 쓰는 표. 목록에 없으면 거부한다. */
export const MANAGER_TABLES = new Set([
  "profiles",
  "style_codes",
  "style_templates",
  "style_card_logs",
  "style_card_shares",
  "profile_style_code_history",
  "user_questionnaire_logs",
  "anonymous_questionnaire_logs",
  "questionnaire_items",
  "questionnaire_versions",
  "questionaires",
  "resources",
  "docs_log",
  "support_notices",
  "support_inquiries",
  "support_faqs",
  "style_id_decision_images",
  "terms_policies",
  "privacy_policies",
  "consent_policies",
  "marketing_policies",
  "third_party_policies",
  "user_consents",
  "app_releases",
  "push_subscriptions",
  "app_tester_allowlist",
  "profile_instagram_links",
  "instagram_post_imports",
  "instagram_import_jobs",
]);

export const MANAGER_RPCS = new Set(["get_recent_logs", "get_recent_logs_count"]);

export const MANAGER_BUCKETS = new Set(["style-images", "stmx-docs", "questionaires"]);

/** 쿼리 체인에서 부를 수 있는 메서드. */
export const ALLOWED_QUERY_METHODS = new Set([
  "select",
  "insert",
  "update",
  "upsert",
  "delete",
  "eq",
  "neq",
  "gt",
  "gte",
  "lt",
  "lte",
  "like",
  "ilike",
  "is",
  "in",
  "contains",
  "containedBy",
  "or",
  "not",
  "filter",
  "match",
  "order",
  "limit",
  "range",
  "single",
  "maybeSingle",
]);

export interface QueryOp {
  m: string;
  a: unknown[];
}

export const isQueryOps = (v: unknown): v is QueryOp[] =>
  Array.isArray(v) &&
  v.every(
    (op) =>
      op &&
      typeof op === "object" &&
      typeof (op as QueryOp).m === "string" &&
      ALLOWED_QUERY_METHODS.has((op as QueryOp).m) &&
      Array.isArray((op as QueryOp).a)
  );

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyOps(builder: any, ops: QueryOp[]) {
  let q = builder;
  for (const op of ops) q = q[op.m](...op.a);
  return q;
}
