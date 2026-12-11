import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/manager/server/auth";
import { getSupabaseAdmin } from "@/lib/manager/server/auth";
import { DEFAULT_LOCALE } from "@/lib/stmx-core/i18n/config";
import { rowLocaleOf } from "@/lib/stmx-core/i18n/localize";

interface StyleTemplateRow {
  id: number | string;
  style_code: string;
  ages: string;
  gender: string;
  imageUrl?: string | null;
  locale?: string | null;
}

interface ProfileRow {
  id: string;
  username?: string | null;
  style_code?: string | null;
  gender?: string | null;
  ages?: string | null;
  style_photo_url?: string | null;
}

async function handleUpdateStyleCards() {
  const supabaseAdmin = getSupabaseAdmin();

  // 1. style_templates 마스터 목록 조회
  const { data: templates, error: tErr } = await supabaseAdmin
    .from("style_templates")
    .select("*");

  if (tErr || !templates) {
    console.error("[UpdateStyleCard API] Error loading style_templates:", tErr);
    return NextResponse.json(
      { error: `스타일 템플릿 조회 실패: ${tErr?.message || "데이터 없음"}` },
      { status: 500 }
    );
  }

  // 2. style_code가 있는 profiles 목록 조회
  const { data: profiles, error: pErr } = await supabaseAdmin
    .from("profiles")
    .select("id, username, style_code, gender, ages, style_photo_url")
    .not("style_code", "is", null);

  if (pErr || !profiles) {
    console.error("[UpdateStyleCard API] Error loading profiles:", pErr);
    return NextResponse.json(
      { error: `사용자 프로필 조회 실패: ${pErr?.message || "데이터 없음"}` },
      { status: 500 }
    );
  }

  // 프로필에 굳는 스냅샷은 언제나 한국어 카드다. 다른 언어 카드는 화면이 볼 때 고른다.
  const templateRows = (templates as StyleTemplateRow[]).filter(
    (t) => rowLocaleOf(t) === DEFAULT_LOCALE
  );
  const profileRows = profiles as ProfileRow[];

  const getUrl = (t?: StyleTemplateRow | null) => t?.imageUrl || null;

  // 템플릿 매칭 헬퍼:
  // - ages: '10s', '20s', '25_below', '25_29' -> 10대 카드 ('25_below' or '10s')
  // - 나머지 ages ('30s', '40s', '50s_above', null 등) -> 30대 카드 ('30s')
  const findMatchingTemplateUrl = (
    styleCode: string,
    gender?: string | null,
    ages?: string | null
  ): string | null => {
    if (!styleCode) return null;
    const code = styleCode.toUpperCase();
    const isTeen =
      ages === "10s" || ages === "20s" || ages === "25_below" || ages === "25_29";
    const targetAges = isTeen ? ["25_below", "10s"] : ["30s"];
    const g = gender || "female";

    // 1. 타깃 연령대 + 성별 일치
    for (const a of targetAges) {
      const hit = templateRows.find(
        (t) =>
          t.style_code?.toUpperCase() === code &&
          t.ages === a &&
          t.gender === g &&
          getUrl(t)
      );
      if (hit) return getUrl(hit);
    }

    // 2. 성별 유지 + 30s 폴백
    const hit30 = templateRows.find(
      (t) =>
        t.style_code?.toUpperCase() === code &&
        t.ages === "30s" &&
        t.gender === g &&
        getUrl(t)
    );
    if (hit30) return getUrl(hit30);

    // 3. 여성 30s 폴백
    const hitFemale30 = templateRows.find(
      (t) =>
        t.style_code?.toUpperCase() === code &&
        t.ages === "30s" &&
        t.gender === "female" &&
        getUrl(t)
    );
    if (hitFemale30) return getUrl(hitFemale30);

    // 4. 해당 스타일 코드의 아무 카드
    const hitAny = templateRows.find(
      (t) => t.style_code?.toUpperCase() === code && getUrl(t)
    );
    return hitAny ? getUrl(hitAny) : null;
  };

  const updates: {
    id: string;
    payload: {
      style_photo_url?: string;
      ages?: string;
      updated_at: string;
    };
    oldStylePhotoUrl?: string | null;
  }[] = [];

  for (const p of profileRows) {
    if (!p.style_code) continue;
    const targetUrl = findMatchingTemplateUrl(p.style_code, p.gender, p.ages);
    const needUrlUpdate = !!targetUrl && targetUrl !== p.style_photo_url;
    const needAgeUpdate = p.ages === "20s";

    if (needUrlUpdate || needAgeUpdate) {
      const payload: { style_photo_url?: string; ages?: string; updated_at: string } = {
        updated_at: new Date().toISOString(),
      };
      if (needUrlUpdate && targetUrl) {
        payload.style_photo_url = targetUrl;
      }
      if (needAgeUpdate) {
        payload.ages = "25s_below";
      }

      updates.push({
        id: p.id,
        payload,
        oldStylePhotoUrl: p.style_photo_url || null,
      });
    }
  }

  // 3. 청크 단위로 병렬 업데이트 수행
  const CHUNK_SIZE = 50;
  for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
    const chunk = updates.slice(i, i + CHUNK_SIZE);
    await Promise.all(
      chunk.map((item) =>
        supabaseAdmin
          .from("profiles")
          .update(item.payload)
          .eq("id", item.id)
      )
    );
  }

  // 4. style_card_logs 테이블에 변경 이력 로그 기록 (style_photo_url이 갱신된 대상)
  const logEntries = updates
    .filter((item) => item.payload.style_photo_url !== undefined)
    .map((item) => ({
      user_id: item.id,
      style_photo_url: item.oldStylePhotoUrl,
      reason: "기사용자 카드 일괄 업데이트",
      created_at: new Date().toISOString(),
    }));

  if (logEntries.length > 0) {
    for (let i = 0; i < logEntries.length; i += CHUNK_SIZE) {
      const logChunk = logEntries.slice(i, i + CHUNK_SIZE);
      const { error: logErr } = await supabaseAdmin
        .from("style_card_logs")
        .insert(logChunk);
      if (logErr) {
        console.warn("[UpdateStyleCard API] Warning inserting style_card_logs:", logErr);
      }
    }
  }

  return NextResponse.json({
    success: true,
    totalProfiles: profileRows.length,
    updatedCount: updates.length,
    loggedCount: logEntries.length,
    unchangedCount: profileRows.length - updates.length,
    message: `기존 사용자 총 ${profileRows.length}명 중 ${updates.length}명의 스타일 카드 이미지 및 연령대('20s' → '25s_below')가 최신 정보로 갱신되었습니다. (로그 ${logEntries.length}건 기록)`,
  });
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin(req);
    if (admin instanceof NextResponse) return admin;

    return await handleUpdateStyleCards();
  } catch (err: any) {
    console.error("[UpdateStyleCard API] Unexpected error:", err);
    return NextResponse.json(
      { error: err.message || "서버 내부 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

/** 갱신 대상 인원만 센다. 관리자 화면이 확인 창을 열 때 부르므로 데이터를 바꾸면 안 된다. */
export async function GET(req: NextRequest) {
  try {
    const admin = await requireAdmin(req);
    if (admin instanceof NextResponse) return admin;

    const { count, error } = await getSupabaseAdmin()
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .not("style_code", "is", null);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ success: true, totalProfiles: count ?? 0 });
  } catch (err: any) {
    console.error("[UpdateStyleCard API] Unexpected error:", err);
    return NextResponse.json(
      { error: err.message || "서버 내부 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
