/**
 * TestFlight 외부 테스터 관리 — App Store Connect API.
 *
 * 이메일 하나로 테스터를 만들고 베타 그룹에 넣는다. 외부 그룹에 들어가면 Apple 이 초대 메일을
 * 보내고, 받은 사람은 TestFlight 앱에서 STMX 를 설치해 쓸 수 있다.
 *
 * 전제
 *  - 그룹은 **외부(external) 그룹**이어야 한다. 내부 그룹은 App Store Connect 사용자만 넣을 수 있다.
 *  - 그룹에 빌드가 붙어 있고 그 빌드가 **베타 앱 심사**를 통과해야 초대 메일이 실제로 나간다.
 *    빌드가 없으면 테스터는 그룹에 들어가지만 설치할 것이 없다.
 *
 * 서버 전용 env (이미지에 굽지 않는다 — 드롭릿 `.env` 로 넣는다)
 *  - `ASC_KEY_ID`, `ASC_ISSUER_ID` — App Store Connect → 사용자 및 액세스 → 통합 → API 키
 *  - `ASC_PRIVATE_KEY` — 내려받은 `.p8` 파일 내용. 한 줄로 넣을 때는 줄바꿈을 `\n` 으로 적는다
 *  - `ASC_APP_ID` — 앱의 Apple ID(기본 6824379177)
 *  - `TESTFLIGHT_GROUP_NAME` — 테스터를 넣을 외부 그룹 이름(기본 "STMX testers"). 없으면 만든다
 *
 * 클라이언트 번들에서 import 하면 안 된다.
 */

import { createPrivateKey, sign } from "node:crypto";

const API = "https://api.appstoreconnect.apple.com/v1";
const DEFAULT_APP_ID = "6824379177";
const DEFAULT_GROUP_NAME = "STMX testers";

export interface TestFlightTester {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  /** NOT_INVITED · INVITED · ACCEPTED · INSTALLED 등 */
  state: string | null;
}

export interface InviteTesterInput {
  email: string;
  firstName?: string | null;
  lastName?: string | null;
}

export interface InviteTesterResult {
  tester: TestFlightTester;
  groupId: string;
  /** 새로 만든 테스터면 true. 이미 있던 사람을 그룹에 넣었으면 false */
  created: boolean;
}

/** App Store Connect 가 4xx·5xx 로 답했을 때. `status` 를 그대로 라우트 응답에 쓴다. */
export class AppStoreConnectError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function config() {
  const keyId = process.env.ASC_KEY_ID;
  const issuerId = process.env.ASC_ISSUER_ID;
  const privateKey = process.env.ASC_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!keyId || !issuerId || !privateKey) {
    throw new AppStoreConnectError(
      "App Store Connect API is not configured: ASC_KEY_ID, ASC_ISSUER_ID and ASC_PRIVATE_KEY are required.",
      500,
    );
  }
  return {
    keyId,
    issuerId,
    privateKey,
    appId: process.env.ASC_APP_ID || DEFAULT_APP_ID,
    groupName: process.env.TESTFLIGHT_GROUP_NAME || DEFAULT_GROUP_NAME,
  };
}

const base64url = (input: Buffer | string) => Buffer.from(input).toString("base64url");

/** ES256 JWT. Apple 은 수명 20분까지 받는다. 요청마다 새로 만들어도 충분히 싸다. */
function createToken(keyId: string, issuerId: string, privateKey: string): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "ES256", kid: keyId, typ: "JWT" }));
  const payload = base64url(
    JSON.stringify({ iss: issuerId, iat: now, exp: now + 15 * 60, aud: "appstoreconnect-v1" }),
  );
  const signature = sign("sha256", Buffer.from(`${header}.${payload}`), {
    key: createPrivateKey(privateKey),
    // JWT 는 DER 이 아니라 r||s 64바이트 서명을 쓴다.
    dsaEncoding: "ieee-p1363",
  });
  return `${header}.${payload}.${base64url(signature)}`;
}

type Json = Record<string, unknown>;
type Resource = { id: string; attributes?: Json };

async function request<T = Json>(method: string, path: string, body?: Json): Promise<T> {
  const { keyId, issuerId, privateKey } = config();
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${createToken(keyId, issuerId, privateKey)}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });

  if (response.status === 204) return {} as T;
  const json = (await response.json().catch(() => ({}))) as Json;
  if (!response.ok) {
    const errors = (json.errors as { detail?: string; title?: string }[] | undefined) ?? [];
    const detail = errors.map((e) => e.detail || e.title).filter(Boolean).join(" / ");
    throw new AppStoreConnectError(detail || `App Store Connect ${response.status}`, response.status);
  }
  return json as T;
}

function toTester(resource: Resource): TestFlightTester {
  const a = resource.attributes ?? {};
  return {
    id: resource.id,
    email: (a.email as string) ?? null,
    firstName: (a.firstName as string) ?? null,
    lastName: (a.lastName as string) ?? null,
    state: (a.state as string) ?? null,
  };
}

/** 설정한 이름의 외부 베타 그룹 id. 없으면 만든다. */
export async function ensureBetaGroup(): Promise<string> {
  const { appId, groupName } = config();
  const { data } = await request<{ data: Resource[] }>(
    "GET",
    `/apps/${appId}/betaGroups?limit=200&fields[betaGroups]=name,isInternalGroup`,
  );
  const existing = data.find((g) => g.attributes?.name === groupName);
  if (existing) {
    if (existing.attributes?.isInternalGroup) {
      throw new AppStoreConnectError(
        `TestFlight group "${groupName}" is internal. Use an external group for invited testers.`,
        409,
      );
    }
    return existing.id;
  }

  const created = await request<{ data: Resource }>("POST", "/betaGroups", {
    data: {
      type: "betaGroups",
      attributes: { name: groupName },
      relationships: { app: { data: { type: "apps", id: appId } } },
    },
  });
  return created.data.id;
}

async function findTesterByEmail(email: string): Promise<Resource | null> {
  const { appId } = config();
  const { data } = await request<{ data: Resource[] }>(
    "GET",
    `/betaTesters?filter[email]=${encodeURIComponent(email)}&filter[apps]=${appId}&limit=1`,
  );
  return data[0] ?? null;
}

/**
 * 테스터를 초대한다.
 *  - 처음 보는 이메일 → 테스터를 만들며 그룹에 넣는다. Apple 이 초대 메일을 보낸다.
 *  - 이미 있는 테스터 → 그룹에 넣고 초대 메일을 다시 보낸다.
 */
export async function inviteTester(input: InviteTesterInput): Promise<InviteTesterResult> {
  const { appId } = config();
  const email = input.email.trim().toLowerCase();
  const groupId = await ensureBetaGroup();

  try {
    const { data } = await request<{ data: Resource }>("POST", "/betaTesters", {
      data: {
        type: "betaTesters",
        attributes: {
          email,
          firstName: input.firstName?.trim() || undefined,
          lastName: input.lastName?.trim() || undefined,
        },
        relationships: { betaGroups: { data: [{ type: "betaGroups", id: groupId }] } },
      },
    });
    return { tester: toTester(data), groupId, created: true };
  } catch (error) {
    // 409 = 이 계정에 이미 있는 테스터. 그룹에 넣고 초대를 다시 보낸다.
    if (!(error instanceof AppStoreConnectError) || error.status !== 409) throw error;
  }

  const existing = await findTesterByEmail(email);
  if (!existing) throw new AppStoreConnectError(`Tester ${email} exists but could not be found.`, 409);

  await request("POST", `/betaGroups/${groupId}/relationships/betaTesters`, {
    data: [{ type: "betaTesters", id: existing.id }],
  }).catch((error) => {
    // 이미 그룹에 들어가 있는 사람은 409 가 난다. 초대장 발송으로 넘어간다.
    if (!(error instanceof AppStoreConnectError) || error.status !== 409) throw error;
  });
  await request("POST", "/betaTesterInvitations", {
    data: {
      type: "betaTesterInvitations",
      relationships: {
        app: { data: { type: "apps", id: appId } },
        betaTester: { data: { type: "betaTesters", id: existing.id } },
      },
    },
  }).catch((error) => {
    // 이미 수락한 사람에게는 초대를 다시 보낼 수 없다. 그룹에는 들어갔으니 그대로 둔다.
    if (!(error instanceof AppStoreConnectError) || error.status !== 409) throw error;
  });

  return { tester: toTester(existing), groupId, created: false };
}

/** 그룹의 테스터 목록(최대 200명). */
export async function listTesters(): Promise<{ groupId: string; testers: TestFlightTester[] }> {
  const groupId = await ensureBetaGroup();
  const { data } = await request<{ data: Resource[] }>(
    "GET",
    `/betaGroups/${groupId}/betaTesters?limit=200&fields[betaTesters]=email,firstName,lastName,state`,
  );
  return { groupId, testers: data.map(toTester) };
}

/** 그룹에서 뺀다. 테스터 계정 자체는 남는다 — 다시 초대하면 그룹에 돌아온다. */
export async function removeTester(email: string): Promise<boolean> {
  const groupId = await ensureBetaGroup();
  const existing = await findTesterByEmail(email.trim().toLowerCase());
  if (!existing) return false;
  await request("DELETE", `/betaGroups/${groupId}/relationships/betaTesters`, {
    data: [{ type: "betaTesters", id: existing.id }],
  });
  return true;
}
