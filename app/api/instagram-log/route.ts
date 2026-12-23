import { NextRequest, NextResponse } from "next/server";

import { authenticate, unauthorized } from "@/lib/supabase/route";
import { getAdminSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ImportRow {
  id: string;
  profile_id: string;
  archive_post_id: string;
  instagram_media_id: string | null;
  post_id: string | null;
  imported_at: string;
}

interface LinkRow {
  profile_id: string;
  archive_account_id: string;
  instagram_user_id: string;
  username: string;
  linked_at: string;
}

interface JobRow {
  id: string;
  profile_id: string;
  archive_account_id: string;
  trigger: "manual" | "auto";
  status: "running" | "completed" | "failed";
  total_count: number;
  processed_count: number;
  imported_count: number;
  skipped_count: number;
  items: unknown;
  error_message: string | null;
  started_at: string;
  finished_at: string | null;
}

interface ProfileRow {
  id: string;
  nickname: string | null;
  avatar_url: string | null;
  style_code: string | null;
}

interface PostRow {
  id: string;
  author_id: string;
  style_note: string | null;
  style_code: string | null;
  created_at: string;
}

interface PostImageRow {
  post_id: string;
  position: number;
  storage_path: string;
  thumbnail_path: string | null;
}

interface PostVideoRow {
  post_id: string;
  provider_asset_id: string;
  source_duration_sec: number | null;
}

/**
 * GET /api/instagram-log?page=1&pageSize=30&profileId=&status=
 * 인스타그램 게시물 LOOX 이식 로그(게시물 / 작업 / 연결 계정) 통합 조회 API.
 */
export async function GET(req: NextRequest) {
  const auth = await authenticate(req);
  if (!auth) return unauthorized();

  const params = req.nextUrl.searchParams;
  const page = Math.max(Math.trunc(Number(params.get("page") ?? "1")) || 1, 1);
  const rawSize = Math.trunc(Number(params.get("pageSize") ?? "30")) || 30;
  const pageSize = Math.min(Math.max(rawSize, 1), 100);
  const profileId = params.get("profileId")?.trim() || "";
  const jobStatus = params.get("status")?.trim() || "";

  try {
    const admin = getAdminSupabase();

    // 1. 연결 계정 + 작업 목록 + 이식 게시물 페이지 병렬 조회
    let importsQuery = admin
      .from("instagram_post_imports")
      .select("id, profile_id, archive_post_id, instagram_media_id, post_id, imported_at", {
        count: "exact",
      })
      .order("imported_at", { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (profileId) {
      importsQuery = importsQuery.eq("profile_id", profileId);
    }

    let jobsQuery = admin
      .from("instagram_import_jobs")
      .select(
        "id, profile_id, archive_account_id, trigger, status, total_count, processed_count, imported_count, skipped_count, items, error_message, started_at, finished_at"
      )
      .order("started_at", { ascending: false })
      .limit(100);

    if (profileId) {
      jobsQuery = jobsQuery.eq("profile_id", profileId);
    }
    if (jobStatus === "running" || jobStatus === "completed" || jobStatus === "failed") {
      jobsQuery = jobsQuery.eq("status", jobStatus);
    }

    const [linksRes, importsRes, jobsRes] = await Promise.all([
      admin
        .from("profile_instagram_links")
        .select("profile_id, archive_account_id, instagram_user_id, username, linked_at")
        .order("linked_at", { ascending: false }),
      importsQuery,
      jobsQuery,
    ]);

    if (linksRes.error) throw new Error(`links 조회 실패: ${linksRes.error.message}`);
    if (importsRes.error) throw new Error(`imports 조회 실패: ${importsRes.error.message}`);
    if (jobsRes.error) throw new Error(`jobs 조회 실패: ${jobsRes.error.message}`);

    const links = (linksRes.data ?? []) as LinkRow[];
    const imports = (importsRes.data ?? []) as ImportRow[];
    const jobs = (jobsRes.data ?? []) as JobRow[];
    const importsTotal = importsRes.count ?? imports.length;

    // 2. 관련 profiles / posts / post_images / post_videos 일괄 조회
    const profileIds = Array.from(
      new Set([
        ...links.map((l) => l.profile_id),
        ...imports.map((i) => i.profile_id),
        ...jobs.map((j) => j.profile_id),
      ])
    );
    const postIds = Array.from(
      new Set(imports.map((i) => i.post_id).filter((id): id is string => Boolean(id)))
    );

    const [profilesRes, postsRes, imagesRes, videosRes] = await Promise.all([
      profileIds.length > 0
        ? admin
            .from("profiles")
            .select("id, nickname, avatar_url, style_code")
            .in("id", profileIds)
        : Promise.resolve({ data: [], error: null }),
      postIds.length > 0
        ? admin
            .from("posts")
            .select("id, author_id, style_note, style_code, created_at")
            .in("id", postIds)
        : Promise.resolve({ data: [], error: null }),
      postIds.length > 0
        ? admin
            .from("post_images")
            .select("post_id, position, storage_path, thumbnail_path")
            .in("post_id", postIds)
            .order("position", { ascending: true })
        : Promise.resolve({ data: [], error: null }),
      postIds.length > 0
        ? admin
            .from("post_videos")
            .select("post_id, provider_asset_id, source_duration_sec")
            .in("post_id", postIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    const profileMap = new Map<string, ProfileRow>();
    for (const p of (profilesRes.data ?? []) as ProfileRow[]) {
      profileMap.set(p.id, p);
    }

    const linkByProfile = new Map<string, LinkRow>();
    for (const l of links) {
      linkByProfile.set(l.profile_id, l);
    }

    const postMap = new Map<string, PostRow>();
    for (const p of (postsRes.data ?? []) as PostRow[]) {
      postMap.set(p.id, p);
    }

    const imagesByPost = new Map<string, PostImageRow[]>();
    for (const img of (imagesRes.data ?? []) as PostImageRow[]) {
      const list = imagesByPost.get(img.post_id) ?? [];
      list.push(img);
      imagesByPost.set(img.post_id, list);
    }

    const videoByPost = new Map<string, PostVideoRow>();
    for (const vid of (videosRes.data ?? []) as PostVideoRow[]) {
      videoByPost.set(vid.post_id, vid);
    }

    const enrichedImports = imports.map((row) => {
      const profile = profileMap.get(row.profile_id) ?? null;
      const link = linkByProfile.get(row.profile_id) ?? null;
      const post = row.post_id ? (postMap.get(row.post_id) ?? null) : null;
      const imgs = row.post_id ? (imagesByPost.get(row.post_id) ?? []) : [];
      const lead = imgs[0] ?? null;
      const video = row.post_id ? (videoByPost.get(row.post_id) ?? null) : null;

      return {
        id: row.id,
        profileId: row.profile_id,
        nickname: profile?.nickname ?? null,
        styleCode: post?.style_code ?? profile?.style_code ?? null,
        instagramUsername: link?.username ?? null,
        archivePostId: row.archive_post_id,
        instagramMediaId: row.instagram_media_id,
        postId: row.post_id,
        importedAt: row.imported_at,
        publishedAt: post?.created_at ?? null,
        styleNote: post?.style_note ?? null,
        thumbnailUrl: lead?.thumbnail_path || lead?.storage_path || null,
        imageCount: imgs.length,
        hasVideo: Boolean(video),
        videoDurationSec: video?.source_duration_sec ?? null,
      };
    });

    const enrichedJobs = jobs.map((job) => {
      const profile = profileMap.get(job.profile_id) ?? null;
      const link = linkByProfile.get(job.profile_id) ?? null;
      return {
        ...job,
        nickname: profile?.nickname ?? null,
        instagramUsername: link?.username ?? null,
      };
    });

    const enrichedLinks = links.map((link) => {
      const profile = profileMap.get(link.profile_id) ?? null;
      return {
        ...link,
        nickname: profile?.nickname ?? null,
        styleCode: profile?.style_code ?? null,
      };
    });

    const runningJobs = jobs.filter((j) => j.status === "running").length;
    const failedJobs = jobs.filter((j) => j.status === "failed").length;

    return NextResponse.json({
      summary: {
        linkedAccounts: links.length,
        importedPostsTotal: importsTotal,
        jobsTotal: jobs.length,
        runningJobs,
        failedJobs,
      },
      imports: enrichedImports,
      importsTotal,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(importsTotal / pageSize)),
      jobs: enrichedJobs,
      links: enrichedLinks,
    });
  } catch (err) {
    console.error("[api/instagram-log] GET failed", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "인스타그램 로그 조회 실패" },
      { status: 500 }
    );
  }
}
