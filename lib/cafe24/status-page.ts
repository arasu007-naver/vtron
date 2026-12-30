/** Cafe24 앱 화면(HTML) 순수 로직 — 네트워크 · DB 없음. 글자색 · 크기는 README "타이포그래피" 를 따른다 */

export interface OrderNotice {
  order_id: string;
  ordered_at: string | null;
  received_at: string;
  order_price_amount: number | string | null;
  currency: string | null;
}

export interface OrderStatus {
  total: number;
  recent: OrderNotice[];
}

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (v: string) => v.replace(/[&<>"']/g, (c) => ENTITIES[c]);

const kst = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" });
const when = (v: string | null) => (v && !Number.isNaN(Date.parse(v)) ? kst.format(new Date(v)) : "-");

const money = (n: OrderNotice) => {
  if (n.order_price_amount === null || !Number.isFinite(Number(n.order_price_amount))) return "-";
  const amount = Number(n.order_price_amount).toLocaleString("ko-KR");
  return n.currency && n.currency !== "KRW" ? `${amount} ${n.currency}` : `${amount}원`;
};

export const shell = (title: string, body: string) =>
  `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">` +
  `<title>${escapeHtml(title)}</title><style>` +
  `body{font:25.2px/1.5 system-ui,sans-serif;color:#000;background:#f5f5f5;margin:0;padding:48px 24px}` +
  `main{max-width:1100px;margin:0 auto;background:#fff;border:1px solid #ddd;border-radius:16px;padding:40px}` +
  `h1{font-size:43.2px;margin:0 0 8px}h2{font-size:32.4px;margin:40px 0 12px}p{margin:8px 0}` +
  `dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px;margin:32px 0 0}` +
  `dl div{border:1px solid #ddd;border-radius:12px;padding:20px}dt{font-size:21.6px}dd{margin:4px 0 0;font-size:32.4px;font-weight:700}` +
  `.t{overflow-x:auto}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:12px;border-bottom:1px solid #ddd;white-space:nowrap}` +
  `</style></head><body><main>${body}</main></body></html>`;

export const messagePage = (title: string, message: string) =>
  shell(title, `<h1>${escapeHtml(title)}</h1><p>${escapeHtml(message)}</p>`);

/** 설치(재실행) 뒤 운영자가 보는 화면. status 가 null 이면 현황 조회에 실패한 것이다 */
export function statusPage(mallId: string, status: OrderStatus | null): string {
  const head =
    `<h1>STMX 주문 연동</h1><p>이 쇼핑몰의 주문 접수 알림을 STMX 가 받고 있습니다.</p>` +
    `<dl><div><dt>쇼핑몰</dt><dd>${escapeHtml(mallId)}</dd></div><div><dt>연동 상태</dt><dd>연결됨</dd></div>`;
  const note = `<h2>안내</h2><p>주문번호 · 시각 · 금액 · 결제 수단 · 상품 코드만 저장하며, 구매자의 이름과 연락처는 저장하지 않습니다.</p>`;
  if (!status) {
    return shell("STMX 주문 연동", `${head}</dl><p>주문 현황을 불러오지 못했습니다. 잠시 뒤 앱을 다시 실행해 주세요.</p>${note}`);
  }
  const rows = status.recent
    .map((n) => `<tr><td>${escapeHtml(n.order_id)}</td><td>${when(n.ordered_at ?? n.received_at)}</td><td>${escapeHtml(money(n))}</td></tr>`)
    .join("");
  return shell(
    "STMX 주문 연동",
    `${head}<div><dt>받은 주문 알림</dt><dd>${status.total.toLocaleString("ko-KR")}건</dd></div></dl><h2>최근 주문</h2>` +
      (rows
        ? `<div class="t"><table><thead><tr><th>주문번호</th><th>주문 시각</th><th>주문 금액</th></tr></thead><tbody>${rows}</tbody></table></div>`
        : `<p>아직 받은 주문이 없습니다. 새 주문이 접수되면 여기에 표시됩니다.</p>`) +
      note
  );
}
