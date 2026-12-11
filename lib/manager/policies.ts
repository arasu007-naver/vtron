import { POLICY_TABLES, POLICY_TYPES, type PolicyType } from "@/lib/stmx-core/api/policy";
import { DEFAULT_LOCALE, type Locale } from "@/lib/stmx-core/i18n/config";

import { fetchPolicyRows } from "./policy-query";
import { supabase } from "./browser-supabase";

export interface PolicyRow {
  id: number;
  title: string;
  content: string;
  effective_date: string;
  /** 문서 언어. 마이그레이션 전 행에는 없다(= ko). */
  locale?: string;
  updated_at?: string;
  written_by?: string | null;
}

/** 한 종류의 약관을 시행일 최신순으로 읽는다. */
export async function fetchPolicies(
  type: PolicyType,
  locale: Locale = DEFAULT_LOCALE,
  options?: { fallback?: boolean }
): Promise<PolicyRow[]> {
  return fetchPolicyRows<PolicyRow>(supabase, POLICY_TABLES[type], locale, options);
}

/**
 * 모든 종류([[POLICY_TYPES]])를 함께 읽는다. 하나라도 실패하면 던진다.
 * 각 종류는 `locale` 의 행, 없으면 한국어 행이다([[fetchPolicyRows]]).
 */
export async function fetchAllPolicies(
  locale: Locale = DEFAULT_LOCALE,
  options?: { fallback?: boolean }
): Promise<Record<PolicyType, PolicyRow[]>> {
  const rows = await Promise.all(POLICY_TYPES.map((type) => fetchPolicies(type, locale, options)));
  return Object.fromEntries(POLICY_TYPES.map((type, i) => [type, rows[i]])) as Record<PolicyType, PolicyRow[]>;
}

export interface UserConsent {
  user_id: string;
  consent_type: string; // 'terms', 'age_14', 'privacy', 'marketing', etc.
  is_agreed: boolean;
  agreed_version?: string | null;
  agreed_at?: string;
}

/**
 * Fetches all agreement/consent rows recorded for a specific user ID.
 */
export async function getUserConsents(userId: string): Promise<UserConsent[]> {
  const { data, error } = await supabase
    .from("user_consents")
    .select("*")
    .eq("user_id", userId);

  if (error) {
    throw error;
  }
  return data || [];
}

/**
 * Saves (inserts or updates) multiple user agreement consents in a single upsert query.
 */
export async function saveUserConsents(
  userId: string,
  consents: { consent_type: string; is_agreed: boolean; agreed_version?: string | null }[]
): Promise<UserConsent[]> {
  if (consents.length === 0) {
    return [];
  }

  const payload = consents.map((c) => ({
    user_id: userId,
    consent_type: c.consent_type,
    is_agreed: c.is_agreed,
    agreed_version: c.agreed_version || null,
    agreed_at: new Date().toISOString(),
  }));

  const { data, error } = await supabase
    .from("user_consents")
    .upsert(payload, { onConflict: "user_id,consent_type" })
    .select();

  if (error) {
    throw error;
  }
  return data || [];
}
