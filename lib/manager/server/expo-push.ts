/**
 * 서버에서 Expo 푸시를 보낸다. 토큰은 `push_subscriptions`(platform = 'expo')의 endpoint 칸에 있다.
 *
 * 이 함수들은 **절대 던지지 않는다** — 푸시는 부가 기능이라, 실패가 웹훅 같은 본 처리를 막으면 안 된다.
 * node --test 로 돌므로 상대 경로 · `.ts` import 만 쓰고 env 를 최상단에서 읽지 않는다.
 */

import type { SupabaseClient } from "@supabase/supabase-js";

export type ExpoMessage = { to: string; title: string; body: string; data?: Record<string, string> };

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const BATCH_SIZE = 100;
const TIMEOUT_MS = 5000;
const TOKEN_SHAPE = /^Expo(nent)?PushToken\[[^\]\s]+\]$/;

export function isExpoPushToken(value: string): boolean {
  return TOKEN_SHAPE.test(value);
}

/** `ExponentPushToken[…]` 모양만 남기고 중복을 없앤 메시지 목록. */
export function buildExpoMessages(tokens: string[], m: Omit<ExpoMessage, "to">): ExpoMessage[] {
  return [...new Set(tokens.filter((t) => TOKEN_SHAPE.test(t)))].map((to) => ({ to, ...m }));
}

type Ticket = { status?: string; details?: { error?: string } };

/** 100개씩 Expo 에 보낸다. 받았다고 답한 수와 `DeviceNotRegistered` 로 돌아온 토큰을 돌려준다. */
async function deliverExpoMessages(
  messages: ExpoMessage[],
  fetchImpl: typeof fetch,
): Promise<{ sent: number; dead: string[] }> {
  let sent = 0;
  const dead: string[] = [];

  for (let i = 0; i < messages.length; i += BATCH_SIZE) {
    const batch = messages.slice(i, i + BATCH_SIZE);
    try {
      const res = await fetchImpl(EXPO_PUSH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(batch),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) {
        console.error("[expo-push] http", res.status);
        continue;
      }
      const body = (await res.json()) as { data?: Ticket[] };
      (body.data ?? []).forEach((t, idx) => {
        if (t.status === "ok") sent += 1;
        else if (t.details?.error === "DeviceNotRegistered" && batch[idx]) dead.push(batch[idx].to);
      });
    } catch (err) {
      console.error("[expo-push] batch failed", err);
    }
  }
  return { sent, dead };
}

/** 한 사용자의 기기 전부에 보낸다. */
export async function sendExpoPush(
  admin: SupabaseClient,
  userId: string,
  m: Omit<ExpoMessage, "to">,
  fetchImpl: typeof fetch = fetch,
): Promise<{ sent: number }> {
  let sent = 0;
  try {
    const { data, error } = await admin
      .from("push_subscriptions")
      .select("endpoint")
      .eq("user_id", userId)
      .eq("platform", "expo");
    if (error) throw error;

    const messages = buildExpoMessages((data ?? []).map((r: { endpoint: string }) => r.endpoint), m);
    const result = await deliverExpoMessages(messages, fetchImpl);
    sent = result.sent;

    if (result.dead.length) {
      const { error: delErr } = await admin
        .from("push_subscriptions")
        .delete()
        .eq("user_id", userId)
        .eq("platform", "expo")
        .in("endpoint", result.dead);
      if (delErr) console.error("[expo-push] token cleanup failed", delErr);
    }
  } catch (err) {
    console.error("[expo-push] failed", err);
  }
  return { sent };
}

/** 받은 토큰 목록 전부에 보낸다(여러 사용자). 죽은 토큰은 지운다. */
export async function sendExpoPushToTokens(
  admin: SupabaseClient,
  tokens: string[],
  m: Omit<ExpoMessage, "to">,
  fetchImpl: typeof fetch = fetch,
): Promise<{ targeted: number; sent: number }> {
  const messages = buildExpoMessages(tokens, m);
  let sent = 0;
  try {
    const result = await deliverExpoMessages(messages, fetchImpl);
    sent = result.sent;
    for (let i = 0; i < result.dead.length; i += BATCH_SIZE) {
      const { error } = await admin
        .from("push_subscriptions")
        .delete()
        .eq("platform", "expo")
        .in("endpoint", result.dead.slice(i, i + BATCH_SIZE));
      if (error) console.error("[expo-push] token cleanup failed", error);
    }
  } catch (err) {
    console.error("[expo-push] broadcast failed", err);
  }
  return { targeted: messages.length, sent };
}
