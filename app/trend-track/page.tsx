"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, X } from "lucide-react";
import { authFetch } from "@/lib/auth-client";
import { normalizeSearch } from "@/lib/hangul";

/**
 * Trend Tracking — 브랜드 계정이 자기 트렌드 상품(단기간에 많이 팔린 상품)의 Style ID 를 조회한다.
 * 1개를 고르면 그 상품의 스타일을, 여러 개를 고르면 축별 다수결 공통 스타일을 본다.
 * 관리자는 `?brandId=` 로 브랜드를 지정해 같은 화면을 본다.
 */

interface StyleInfo {
  name: string;
  subTitle: string;
  definition: string;
}
interface Candidate {
  style_id: string;
  style: StyleInfo | null;
}
interface Me {
  account: { email: string | null; isAdmin: boolean };
  brand: {
    id: string;
    displayName: string;
    naverBrandName: string | null;
    websiteUrl: string | null;
    contactName: string | null;
  };
}
interface Product {
  id: string;
  name: string;
  imageUrl: string | null;
  styleId: (Candidate & { candidates: Candidate[] }) | null;
}
interface Common {
  style_id: string;
  style: StyleInfo | null;
  candidates: Candidate[];
  axes: Record<string, { letters: string[]; counts: Record<string, number> }>;
  agreement: number;
  usedCount: number;
}
interface CommonResult {
  excluded: { noStyleId: string[]; otherBrand: string[] };
  common: Common | null;
}

const AXIS_ORDER = ["EI", "TC", "SR", "DM"];
const dash = (v: string | null | undefined) => (v && v.trim() ? v : "—");

function StyleText({ style }: { style: StyleInfo | null }) {
  if (!style) return null;
  return (
    <div className="flex flex-col gap-0.5">
      <div className="font-semibold">{style.name}</div>
      <div>{style.subTitle}</div>
      <div className="whitespace-pre-line">{style.definition}</div>
    </div>
  );
}

function TrendTrack() {
  const searchParams = useSearchParams();
  const brandIdParam = searchParams.get("brandId");
  const brandQuery = brandIdParam ? `brandId=${encodeURIComponent(brandIdParam)}` : "";

  const [me, setMe] = useState<Me | null>(null);
  const [meError, setMeError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [doneQ, setDoneQ] = useState("");
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Map<string, string>>(new Map());
  const [common, setCommon] = useState<CommonResult | null>(null);
  const [doneKey, setDoneKey] = useState("");
  const [commonError, setCommonError] = useState<string | null>(null);

  const hasQuery = normalizeSearch(q).length >= 1;
  const loading = doneQ !== q;
  const needBrand = meError === "NEED_BRAND";

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await authFetch(`/api/trend-track/me${brandQuery ? `?${brandQuery}` : ""}`);
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (res.ok) {
          setMe(data);
          setMeError(null);
        } else if (res.status === 400 && !brandIdParam) {
          setMeError("NEED_BRAND");
        } else {
          setMeError(data.error ?? "브랜드 정보를 불러오지 못했습니다.");
        }
      } catch (e) {
        if (!cancelled) setMeError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [brandQuery, brandIdParam]);

  const ready = !!me;

  useEffect(() => {
    if (!ready) return;
    if (normalizeSearch(q).length < 1) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const qs = new URLSearchParams({ q: q.trim() });
        if (brandIdParam) qs.set("brandId", brandIdParam);
        const res = await authFetch(`/api/trend-track/products?${qs}`);
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error ?? "상품을 불러오지 못했습니다.");
        setProducts(data.products ?? []);
        setTotal(data.total ?? 0);
        setSearchError(null);
      } catch (e) {
        if (!cancelled) setSearchError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!cancelled) setDoneQ(q);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, ready, brandIdParam]);

  const selectedIds = useMemo(() => [...selected.keys()], [selected]);
  const selectedKey = selectedIds.join(",");
  const commonLoading = doneKey !== selectedKey;

  useEffect(() => {
    if (!ready || selectedIds.length < 1) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await authFetch("/api/trend-track/common-style", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ modelIds: selectedIds, ...(brandIdParam ? { brandId: brandIdParam } : {}) }),
        });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error ?? "공통 스타일을 계산하지 못했습니다.");
        setCommon(data);
        setCommonError(null);
      } catch (e) {
        if (!cancelled) setCommonError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!cancelled) setDoneKey(selectedKey);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedKey, ready, brandIdParam]);

  const toggle = (p: Product) =>
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(p.id)) next.delete(p.id);
      else next.set(p.id, p.name);
      return next;
    });

  const cardRows: [string, React.ReactNode][] = me
    ? [
        ["브랜드명", dash(me.brand.displayName)],
        ["네이버 브랜드명", dash(me.brand.naverBrandName)],
        [
          "웹사이트",
          me.brand.websiteUrl ? (
            <a href={me.brand.websiteUrl} target="_blank" rel="noreferrer" className="underline">
              {me.brand.websiteUrl}
            </a>
          ) : (
            "—"
          ),
        ],
        ["담당자명", dash(me.brand.contactName)],
        ["관리자 ID", dash(me.account.email)],
      ]
    : [];

  return (
    <div className="h-full overflow-auto vt-scroll p-5 text-[#000] text-[21.6px] select-text flex flex-col gap-4">
      {/* 브랜드 정보 카드 */}
      <section className="rounded-xl border border-[var(--color-divider)] bg-[var(--color-panel)] p-4">
        {needBrand ? (
          <p className="m-0">브랜드를 지정하세요 (?brandId=)</p>
        ) : meError ? (
          <p role="alert" className="m-0">{meError}</p>
        ) : !me ? (
          <p className="m-0">불러오는 중…</p>
        ) : (
          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {cardRows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="font-semibold">{k}</dt>
                <dd className="m-0">{v}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      {/* 상품 조회 한 줄 */}
      <div className="flex items-center gap-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          disabled={!ready}
          placeholder="초성 또는 품번 (예: ㅌㄹㅋ, cw2288-111)"
          className="input flex-1 py-2 text-[24.3px] disabled:opacity-60"
        />
        <span className="flex-none flex items-center gap-1.5 whitespace-nowrap">
          {hasQuery && loading && <Loader2 className="w-4 h-4 animate-spin" />}
          {hasQuery ? `${total}개` : ""}
        </span>
      </div>
      {hasQuery && searchError && <p role="alert" className="m-0">{searchError}</p>}

      {/* 선택 칩 */}
      {selected.size > 0 && (
        <div className="flex flex-wrap gap-2">
          {[...selected].map(([id, name]) => (
            <span key={id} className="inline-flex items-center gap-1 rounded-full border border-[var(--color-divider)] px-2.5 py-0.5">
              {name}
              <button type="button" aria-label={`${name} 선택 해제`} onClick={() => setSelected((prev) => { const n = new Map(prev); n.delete(id); return n; })}>
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* 결과 목록 */}
      <ul className="m-0 p-0 list-none flex flex-col gap-2">
        {(hasQuery ? products : []).map((p) => (
          <li key={p.id} className="flex gap-3 rounded-lg border border-[var(--color-divider)] bg-[var(--color-panel)] p-3">
            <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p)} aria-label={`${p.name} 선택`} className="mt-1 flex-none" />
            {p.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.imageUrl} alt="" className="w-[72px] h-[72px] flex-none object-cover rounded" />
            )}
            <div className="min-w-0 flex flex-col gap-1">
              <div className="font-semibold">{p.name}</div>
              <div className="text-[19.8px]">상품 ID {p.id}</div>
              {p.styleId ? (
                <div className="flex flex-col gap-0.5">
                  <div className="font-[family-name:var(--font-mono)] font-semibold">{p.styleId.style_id}</div>
                  <StyleText style={p.styleId.style} />
                </div>
              ) : (
                <div>아직 Style ID 가 없습니다</div>
              )}
            </div>
          </li>
        ))}
      </ul>

      {/* 공통 스타일 */}
      <section className="rounded-xl border border-[var(--color-divider)] bg-[var(--color-panel)] p-4 flex flex-col gap-2">
        <h2 className="m-0 text-[25.2px] font-semibold">{selected.size === 1 ? "선택한 상품의 스타일" : "공통 스타일"}</h2>
        {selected.size < 1 ? (
          <p className="m-0">상품을 선택하면 스타일을 보여 줍니다. 여러 개를 고르면 공통 스타일을 계산합니다</p>
        ) : commonError ? (
          <p role="alert" className="m-0">{commonError}</p>
        ) : commonLoading && !common ? (
          <p className="m-0">계산 중…</p>
        ) : common ? (
          <>
            {common.common ? (
              <>
                <div className="font-[family-name:var(--font-mono)] font-semibold text-[28.8px]">{common.common.style_id}</div>
                <StyleText style={common.common.style} />
                <div className="flex flex-wrap gap-x-4">
                  {AXIS_ORDER.map((k) => {
                    const a = common.common!.axes[k];
                    return (
                      <span key={k}>
                        {k}: {Object.entries(a.counts).map(([l, c]) => `${l} ${c}`).join(" / ")}
                      </span>
                    );
                  })}
                </div>
                {common.common.candidates.length > 1 && (
                  <div className="flex flex-col gap-2">
                    <div className="font-semibold">동률 후보 {common.common.candidates.length}개</div>
                    {common.common.candidates.map((c) => (
                      <div key={c.style_id}>
                        <div className="font-[family-name:var(--font-mono)] font-semibold">{c.style_id}</div>
                        <StyleText style={c.style} />
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="m-0">Style ID 가 있는 상품이 없어 계산할 수 없습니다.</p>
            )}
            <div>
              계산에 쓴 상품 {common.common?.usedCount ?? 0}개 · Style ID 없어 뺀 상품 {common.excluded.noStyleId.length}개
            </div>
          </>
        ) : null}
      </section>
    </div>
  );
}

export default function TrendTrackPage() {
  return (
    <Suspense fallback={<div className="h-full" />}>
      <TrendTrack />
    </Suspense>
  );
}
