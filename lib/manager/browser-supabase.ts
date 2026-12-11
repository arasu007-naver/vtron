"use client";

/**
 * 관리자 화면(/manager/*)이 쓰는 데이터 접근 창구.
 *
 * stmx-web 에서는 페이지가 Supabase 브라우저 SDK 를 직접 불렀지만, vtron 의 브라우저는 SDK 를
 * 부르지 않는다([[auth-client]]). 그래서 이 모듈은 SDK 와 같은 모양(`from().select().eq()…`, `rpc`,
 * `storage`, `auth.getSession`)의 얇은 클라이언트를 내놓고, 호출을 연산 목록으로 기록해
 * `/api/manager/db` · `/api/manager/storage` 로 보낸다. 서버가 관리자 인증(`authenticate`)을 하고
 * 서비스 롤 클라이언트로 실행한다. 화면 코드는 import 경로만 바꿔 그대로 쓴다.
 */

import { authFetch, getAccessToken, setAccessToken } from "@/lib/auth-client";
import { SUPABASE_URL } from "@/lib/supabase/env";

export interface ManagerUser {
  id: string;
  email?: string | null;
}

/** 화면이 세션에서 쓰는 값. 로그인 여부 검사는 proxy.ts 가 하므로 토큰과 사용자만 담는다. */
export interface Session {
  access_token: string;
  user: ManagerUser;
}

export interface DbError {
  message: string;
  code?: string;
  details?: string | null;
  hint?: string | null;
}

export interface DbResult<T = any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  data: T;
  error: DbError | null;
  count: number | null;
}

const toError = (e: unknown): DbError | null => {
  if (!e) return null;
  if (typeof e === "string") return { message: e };
  return e as DbError;
};

async function callDb(payload: Record<string, unknown>): Promise<DbResult> {
  try {
    const res = await authFetch("/api/manager/db", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok && !("error" in json && json.error && typeof json.error === "object")) {
      return { data: null, error: { message: json.error || `요청 실패 (${res.status})` }, count: null };
    }
    return { data: json.data ?? null, error: toError(json.error), count: json.count ?? null };
  } catch (err) {
    return { data: null, error: { message: err instanceof Error ? err.message : String(err) }, count: null };
  }
}

/**
 * 쿼리 체인 기록기. `.select()` 부터 `.eq()` · `.order()` · `.single()` 까지 어떤 메서드든 연산으로 쌓고,
 * `await`(thenable) 하는 순간 서버로 보낸다.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function createBuilder(base: Record<string, unknown>): any {
  const ops: { m: string; a: unknown[] }[] = [];
  const run = () => callDb({ ...base, ops });
  const target = {} as Record<string, unknown>;
  const proxy = new Proxy(target, {
    get(_t, prop: string) {
      if (prop === "then") {
        return (resolve: (v: DbResult) => unknown, reject: (e: unknown) => unknown) =>
          run().then(resolve, reject);
      }
      if (typeof prop === "symbol") return undefined;
      return (...a: unknown[]) => {
        ops.push({ m: prop, a });
        return proxy;
      };
    },
  });
  return proxy;
}

async function callStorage(form: FormData) {
  const res = await authFetch("/api/manager/storage", { method: "POST", body: form });
  return res;
}

const storageForm = (op: string, bucket: string, path = "", options: unknown = {}, file?: Blob) => {
  const form = new FormData();
  form.set("op", op);
  form.set("bucket", bucket);
  form.set("path", path);
  form.set("options", JSON.stringify(options ?? {}));
  if (file) form.set("file", file, (file as File).name || "file");
  return form;
};

async function storageJson(form: FormData) {
  try {
    const res = await callStorage(form);
    const json = await res.json().catch(() => ({}));
    return { data: json.data ?? null, error: toError(json.error) ?? (res.ok ? null : { message: `요청 실패 (${res.status})` }) };
  } catch (err) {
    return { data: null, error: { message: err instanceof Error ? err.message : String(err) } };
  }
}

const storage = {
  /** 서버에서 만든다. 이미 있는 버킷이면 실패 없이 넘어간다. */
  createBucket: (bucket: string, options: { public?: boolean } = {}) =>
    storageJson(storageForm("createBucket", bucket, "", options)),
  from: (bucket: string) => ({
    upload: (path: string, file: Blob, options: Record<string, unknown> = {}) =>
      storageJson(storageForm("upload", bucket, path, options, file)),
    list: (path = "", options: Record<string, unknown> = {}) =>
      storageJson(storageForm("list", bucket, path, options)),
    remove: (paths: string[]) => storageJson(storageForm("remove", bucket, "", { paths })),
    download: async (path: string) => {
      try {
        const res = await callStorage(storageForm("download", bucket, path));
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          return { data: null as unknown as Blob, error: toError(json.error) ?? { message: "download failed" } };
        }
        return { data: await res.blob(), error: null };
      } catch (err) {
        return { data: null as unknown as Blob, error: { message: err instanceof Error ? err.message : String(err) } };
      }
    },
    /** 공개 버킷의 URL 은 규칙대로 만들 수 있어 서버에 묻지 않는다. */
    getPublicUrl: (path: string) => ({
      data: { publicUrl: `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${path}` },
    }),
  }),
};

let cachedUser: ManagerUser | null = null;

/** 쿠키 세션에서 access token 과 사용자 정보를 읽는다. 로그인 가드는 proxy.ts 가 이미 했다. */
async function getSession(): Promise<{ data: { session: Session | null } }> {
  try {
    if (getAccessToken() && cachedUser) {
      return { data: { session: { access_token: getAccessToken()!, user: cachedUser } } };
    }
    const res = await fetch("/api/auth/session", { cache: "no-store" });
    if (!res.ok) return { data: { session: null } };
    const json = await res.json();
    setAccessToken(typeof json.accessToken === "string" ? json.accessToken : null);
    cachedUser = json.user ?? null;
    if (!json.accessToken || !cachedUser) return { data: { session: null } };
    return { data: { session: { access_token: json.accessToken, user: cachedUser } } };
  } catch {
    return { data: { session: null } };
  }
}

export const supabase = {
  from: (table: string) => createBuilder({ table }),
  rpc: (fn: string, args: Record<string, unknown> = {}) => createBuilder({ rpc: fn, args }),
  storage,
  auth: {
    getSession,
    getUser: async () => {
      const { data } = await getSession();
      return { data: { user: data.session?.user ?? null } };
    },
    /** 세션 변화는 proxy.ts 가 페이지 단위로 처리하므로 구독할 것이 없다. */
    onAuthStateChange: (_cb?: (event: string, session: Session | null) => void) => ({ data: { subscription: { unsubscribe: () => {} } } }),
  },
};

/** 화면이 `Authorization` 헤더에 실을 토큰. */
export async function getManagerToken(): Promise<string | null> {
  const { data } = await getSession();
  return data.session?.access_token ?? null;
}

/** SDK 의 `SupabaseClient` 대신 쓰는 형식 — 이 모듈의 `supabase` 와 같은 모양. */
export type ManagerClient = typeof supabase;
