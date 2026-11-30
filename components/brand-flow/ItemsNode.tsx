"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { authFetch } from "@/lib/auth-client";
import { ProductImage, type JobItem } from "@/components/api-log/ItemCard";
import { ItemHoverModal } from "./ItemHoverModal";
import { FLOW_SECONDARY_BTN, NODE_TITLE } from "./types";

const PAGE = 20;
const DEBOUNCE_MS = 1000;

/** 블록 C — 스타일이 추출된 상품 목록 (/admin/api-log 의 filter=ok 와 같은 데이터) */
export function ItemsNode({
  bizId,
  jobId,
  itemTick,
  doneTick,
}: {
  bizId: string | null;
  jobId: string | null;
  /** stream 에서 item 이 올 때마다 늘어난다 */
  itemTick: number;
  /** done 을 받으면 늘어난다 */
  doneTick: number;
}) {
  const [items, setItems] = useState<JobItem[]>([]);
  const [itemDone, setItemDone] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [openSeq, setOpenSeq] = useState<number | null>(null);
  const limitRef = useRef(PAGE);
  const reqRef = useRef(0);

  const load = useCallback(
    async (limit: number) => {
      if (!bizId || !jobId) return;
      const req = ++reqRef.current;
      try {
        const res = await authFetch(`/api/admin/business-users/${bizId}/jobs/${jobId}?filter=ok&offset=0&limit=${limit}`);
        const data = await res.json();
        if (!res.ok || data.error) return;
        if (req !== reqRef.current) return;
        const rows = (data.items as JobItem[]).filter((it) => Array.isArray(it.style_id) && it.style_id.length > 0);
        limitRef.current = Math.max(limit, PAGE);
        setItems(rows);
        setItemDone(data.job?.item_done ?? 0);
        setLoaded(true);
      } catch {
        /* 다음 신호에 다시 읽는다 */
      }
    },
    [bizId, jobId]
  );

  // 작업이 정해지면(부모가 key 로 새로 mount) 처음 20개
  useEffect(() => {
    if (!bizId || !jobId) return;
    const t = setTimeout(() => void load(PAGE), 0);
    return () => clearTimeout(t);
  }, [bizId, jobId, load]);

  // item 이 올 때마다 지금까지 불러온 개수만큼 — 1초 debounce
  useEffect(() => {
    if (!itemTick) return;
    const t = setTimeout(() => void load(limitRef.current), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [itemTick, load]);

  // done — 한 번 더
  useEffect(() => {
    if (!doneTick) return;
    const t = setTimeout(() => void load(limitRef.current), 0);
    return () => clearTimeout(t);
  }, [doneTick, load]);

  const close = useCallback(() => setOpenSeq(null), []);

  const open = items.find((it) => it.seq === openSeq) ?? null;

  return (
    <>
      <div className={NODE_TITLE}>상품 목록</div>
      <div className="p-[29px] flex flex-col gap-[22px] min-h-0 overflow-y-auto">
        {!jobId ? (
          <p className="text-[22.5px] text-[#8E96A2]">스타일이 추출된 상품이 카드로 쌓입니다.</p>
        ) : loaded && !items.length ? (
          <p className="text-[22.5px] text-[#8E96A2]">아직 스타일이 추출된 상품이 없습니다.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-[18px]">
            {items.map((it) => (
              <li
                key={it.seq}
                data-item-card
                className="rounded-[22px] border border-[#E5E7EB] bg-white overflow-hidden"
              >
                <button
                  type="button"
                  data-item-image
                  aria-label={`${it.product.name ?? `상품 ${it.seq + 1}`} Style ID 보기`}
                  className="block w-full bg-[#F4F5F7] cursor-pointer"
                  onClick={() => setOpenSeq(it.seq)}
                >
                  <ProductImage src={it.image_src} alt={it.product.name ?? `상품 ${it.seq + 1}`} region={null} />
                </button>
                <div className="px-[14px] py-[11px] text-[20.5px]">
                  <div className="font-semibold text-[#101317] truncate" title={it.product.name}>
                    {it.product.name ?? "(상품명 없음)"}
                  </div>
                  <div className="font-mono font-bold tracking-wider text-[#101317]">{it.style_id?.[0]}</div>
                  <div className="text-[#8E96A2] truncate">{it.result?.style?.name ?? ""}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
        {jobId && items.length < itemDone && (
          <button type="button" className={`${FLOW_SECONDARY_BTN} self-center`} onClick={() => void load(limitRef.current + PAGE)}>
            더 보기
          </button>
        )}
      </div>
      {open && <ItemHoverModal it={open} onClose={close} />}
    </>
  );
}
