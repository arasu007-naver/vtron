/**
 * Style ID 카드 통계 → PDF 리포트.
 *
 * 왜 캔버스에 직접 그리는가.
 *   jsPDF 의 내장 폰트(Helvetica 계열)는 한글 글리프가 없어서 텍스트로 쓰면 전부 깨진다.
 *   한글을 텍스트로 넣으려면 TTF 를 base64 로 임베드해야 하는데, 이 저장소의 폰트는
 *   woff2 뿐이고 번들도 수 MB 커진다. 그래서 리포트를 A4 크기 캔버스에 브라우저 폰트로
 *   그린 뒤 페이지마다 JPEG 로 PDF 에 얹는다. 글자는 선택되지 않지만 한글이 정확히 나오고
 *   화면과 같은 서체를 쓴다.
 *
 * 화면(page.tsx)이 이미 집계해 둔 StatsSnapshot 을 그대로 받는다. 여기서 다시 세지 않는다.
 */

import {
  UNSET,
  agesLabel,
  fmtPct,
  genderLabel,
  pct,
  type CodeStat,
  type StatsSnapshot,
} from "./types";

/* ------------------------------------------------------------ 지면 상수 */

const PAGE_W = 595.28; // A4 세로, pt
const PAGE_H = 841.89;
const MARGIN = 36;
const CONTENT_W = PAGE_W - MARGIN * 2;
const CONTENT_BOTTOM = PAGE_H - 42; // 푸터 자리를 남긴다
const SCALE = 2.5; // pt 당 캔버스 픽셀. 2.5 면 A4 가 약 1488×2105 로 인쇄에 충분하다

const INK = "#121318";
const MUTED = "#6B7280";
const LINE = "#E4E4E7";
const ZEBRA = "#FAFAFA";
const ACCENT = "#FAEA4C";
const ACCENT_EDGE = "#D6C63F";

interface Column {
  label: string;
  width: number;
  align?: "left" | "right";
}

interface Cell {
  text: string;
  align?: "left" | "right";
  bold?: boolean;
  color?: string;
  fill?: string; // 셀 배경 (교차 분포 히트맵)
  bar?: number; // 0..1 막대
}

/* ------------------------------------------------------------ 도화지 */

class Report {
  private sheets: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }[] = [];
  private ctx!: CanvasRenderingContext2D;
  private y = MARGIN;

  constructor(private font: string, private stamp: string) {
    this.addSheet();
  }

  private addSheet() {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(PAGE_W * SCALE);
    canvas.height = Math.round(PAGE_H * SCALE);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("캔버스 컨텍스트를 만들지 못했습니다.");
    ctx.scale(SCALE, SCALE);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    ctx.textBaseline = "middle";
    this.sheets.push({ canvas, ctx });
    this.ctx = ctx;
    this.y = MARGIN;

    // 페이지마다 반복되는 얇은 머리글
    this.setFont(7.5, 600, MUTED);
    this.ctx.fillText("STMX · Style ID 카드 통계", MARGIN, this.y + 4);
    this.setFont(7.5, 400, MUTED);
    this.ctx.textAlign = "right";
    this.ctx.fillText(this.stamp, PAGE_W - MARGIN, this.y + 4);
    this.ctx.textAlign = "left";
    this.y += 14;
    this.hairline();
    this.y += 14;
  }

  private setFont(size: number, weight = 400, color = INK) {
    this.ctx.font = `${weight} ${size}px ${this.font}`;
    this.ctx.fillStyle = color;
  }

  private hairline() {
    this.ctx.fillStyle = LINE;
    this.ctx.fillRect(MARGIN, this.y, CONTENT_W, 0.6);
  }

  /** 남은 높이가 모자라면 다음 장으로 넘긴다. 넘어갔으면 true. */
  private ensure(height: number): boolean {
    if (this.y + height <= CONTENT_BOTTOM) return false;
    this.addSheet();
    return true;
  }

  private clip(text: string, maxWidth: number): string {
    if (this.ctx.measureText(text).width <= maxWidth) return text;
    let cut = text;
    while (cut.length > 1 && this.ctx.measureText(`${cut}…`).width > maxWidth) {
      cut = cut.slice(0, -1);
    }
    return `${cut}…`;
  }

  gap(height: number) {
    this.y += height;
  }

  /** 큰 제목 + 부제. 첫 장 맨 위에만 쓴다. */
  title(text: string, subtitle: string) {
    this.setFont(17, 700);
    this.ctx.fillText(text, MARGIN, this.y + 10);
    this.y += 24;
    this.setFont(8.5, 400, MUTED);
    this.ctx.fillText(subtitle, MARGIN, this.y + 5);
    this.y += 20;
  }

  /** 섹션 제목. 뒤에 올 내용이 최소 minSpace 만큼은 같은 장에 붙도록 잡아 준다. */
  heading(text: string, note = "", minSpace = 90) {
    this.ensure(minSpace);
    this.setFont(10.5, 700);
    this.ctx.fillText(text, MARGIN, this.y + 6);
    if (note) {
      this.setFont(7.5, 400, MUTED);
      this.ctx.textAlign = "right";
      this.ctx.fillText(note, PAGE_W - MARGIN, this.y + 6);
      this.ctx.textAlign = "left";
    }
    this.y += 16;
  }

  paragraph(text: string, size = 8) {
    this.ensure(size + 8);
    this.setFont(size, 400, MUTED);
    const words = text.split(" ");
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (this.ctx.measureText(next).width > CONTENT_W) {
        this.ctx.fillText(line, MARGIN, this.y + size / 2);
        this.y += size + 4;
        this.ensure(size + 8);
        this.setFont(size, 400, MUTED);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) {
      this.ctx.fillText(line, MARGIN, this.y + size / 2);
      this.y += size + 4;
    }
  }

  /** 요약 지표 상자들. 한 줄에 나란히 놓는다. */
  statBoxes(boxes: { label: string; value: string; sub: string }[]) {
    const gapX = 7;
    const height = 50;
    this.ensure(height + 8);
    const width = (CONTENT_W - gapX * (boxes.length - 1)) / boxes.length;

    boxes.forEach((box, i) => {
      const x = MARGIN + i * (width + gapX);
      this.ctx.fillStyle = ZEBRA;
      this.ctx.strokeStyle = LINE;
      this.ctx.lineWidth = 0.6;
      this.ctx.beginPath();
      this.ctx.roundRect(x, this.y, width, height, 5);
      this.ctx.fill();
      this.ctx.stroke();

      this.setFont(6.5, 600, MUTED);
      this.ctx.fillText(this.clip(box.label, width - 12), x + 7, this.y + 12);
      this.setFont(14, 700);
      this.ctx.fillText(this.clip(box.value, width - 12), x + 7, this.y + 28);
      this.setFont(6.2, 400, MUTED);
      this.ctx.fillText(this.clip(box.sub, width - 12), x + 7, this.y + 42);
    });

    this.y += height + 10;
  }

  table(columns: Column[], rows: Cell[][]) {
    const headerH = 16;
    const rowH = 15;

    const drawHeader = () => {
      this.ctx.fillStyle = "#F4F4F5";
      this.ctx.fillRect(MARGIN, this.y, CONTENT_W, headerH);
      let x = MARGIN;
      columns.forEach((col) => {
        this.setFont(6.8, 700, MUTED);
        const label = this.clip(col.label, col.width - 8);
        if (col.align === "right") {
          this.ctx.textAlign = "right";
          this.ctx.fillText(label, x + col.width - 4, this.y + headerH / 2);
          this.ctx.textAlign = "left";
        } else {
          this.ctx.fillText(label, x + 4, this.y + headerH / 2);
        }
        x += col.width;
      });
      this.y += headerH;
    };

    this.ensure(headerH + rowH * 2);
    drawHeader();

    rows.forEach((row, rowIndex) => {
      if (this.ensure(rowH)) drawHeader();

      if (rowIndex % 2 === 1) {
        this.ctx.fillStyle = ZEBRA;
        this.ctx.fillRect(MARGIN, this.y, CONTENT_W, rowH);
      }

      let x = MARGIN;
      row.forEach((cell, i) => {
        const col = columns[i];
        if (!col) return;
        const align = cell.align ?? col.align ?? "left";

        if (cell.fill) {
          this.ctx.fillStyle = cell.fill;
          this.ctx.fillRect(x + 1, this.y + 1.5, col.width - 2, rowH - 3);
        }

        if (cell.bar !== undefined) {
          const trackX = x + 4;
          const trackW = col.width - 8;
          const barH = 6;
          const barY = this.y + (rowH - barH) / 2;
          this.ctx.fillStyle = "#EFEFF1";
          this.ctx.fillRect(trackX, barY, trackW, barH);
          const filled = Math.max(0, Math.min(1, cell.bar)) * trackW;
          if (filled > 0) {
            this.ctx.fillStyle = ACCENT;
            this.ctx.fillRect(trackX, barY, filled, barH);
            this.ctx.strokeStyle = ACCENT_EDGE;
            this.ctx.lineWidth = 0.4;
            this.ctx.strokeRect(trackX, barY, filled, barH);
          }
        } else if (cell.text) {
          this.setFont(7.4, cell.bold ? 700 : 400, cell.color ?? INK);
          const text = this.clip(cell.text, col.width - 8);
          if (align === "right") {
            this.ctx.textAlign = "right";
            this.ctx.fillText(text, x + col.width - 4, this.y + rowH / 2);
            this.ctx.textAlign = "left";
          } else {
            this.ctx.fillText(text, x + 4, this.y + rowH / 2);
          }
        }

        x += col.width;
      });

      this.ctx.fillStyle = LINE;
      this.ctx.fillRect(MARGIN, this.y + rowH - 0.4, CONTENT_W, 0.4);
      this.y += rowH;
    });

    this.y += 12;
  }

  /** 푸터(쪽번호)를 마지막에 한 번에 찍고 캔버스를 돌려준다. */
  finish(): HTMLCanvasElement[] {
    const total = this.sheets.length;
    this.sheets.forEach(({ ctx }, i) => {
      ctx.font = `400 7px ${this.font}`;
      ctx.fillStyle = MUTED;
      ctx.textAlign = "center";
      ctx.fillText(`${i + 1} / ${total}`, PAGE_W / 2, PAGE_H - 24);
      ctx.textAlign = "left";
    });
    return this.sheets.map((s) => s.canvas);
  }
}

/* ------------------------------------------------------------ 리포트 본문 */

/** 열 너비를 남는 폭에 맞춰 비례 배분한다. */
const spread = (weights: number[], available: number) => {
  const sum = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => (w / sum) * available);
};

const num = (v: number) => v.toLocaleString();

function drawDistribution(report: Report, snap: StatsSnapshot) {
  report.heading(
    "아이디별 사용자 수 · 비율",
    `카드 보유 사용자 ${num(snap.diagnosedUsers)}명 기준`
  );

  if (snap.diagnosedUsers === 0) {
    report.paragraph("아직 카드를 받은 사용자가 없습니다.");
    return;
  }

  const maxUsers = Math.max(1, ...snap.stats.map((s) => s.users));
  const [wCode, wName, wUsers, wShare, wBar] = spread([46, 118, 48, 44, 267], CONTENT_W);

  report.table(
    [
      { label: "아이디", width: wCode },
      { label: "이름", width: wName },
      { label: "사용자", width: wUsers, align: "right" },
      { label: "비율", width: wShare, align: "right" },
      { label: "분포", width: wBar },
    ],
    snap.stats.map((s) => [
      { text: s.code, bold: true },
      { text: s.name || "-", color: MUTED },
      { text: num(s.users), bold: true },
      { text: fmtPct(s.share), color: MUTED },
      { text: "", bar: s.users / maxUsers },
    ])
  );
}

/** 교차 표의 열은 40pt 남짓이라 '10대 여성' 이 통째로 들어가지 않는다. 머리글만 줄인다. */
const shortAges = (a: string) => {
  if (a === UNSET) return "미정";
  const label = agesLabel(a);
  return label === "40대 이상" ? "40+" : label.replace("대", "");
};
const shortGender = (g: string) => (g === UNSET ? "미" : genderLabel(g).slice(0, 1));

function drawCross(report: Report, snap: StatsSnapshot) {
  report.heading("성별 · 연령대 교차 분포", "한 칸 = 카드 한 장 (아이디 × 연령대 × 성별)");
  report.paragraph("열 이름은 연령대·성별이다. 40+ 는 40대 이상, 미·미정 은 미지정.", 7);

  const combos = snap.agesKeys.flatMap((a) =>
    snap.genderKeys.map((g) => ({
      key: `${a}|${g}`,
      label: `${shortAges(a)}·${shortGender(g)}`,
    }))
  );
  const maxCross = Math.max(1, ...snap.stats.flatMap((s) => Object.values(s.cross)));

  const widths = spread([46, ...combos.map(() => 40), 40], CONTENT_W);
  const columns: Column[] = [
    { label: "아이디", width: widths[0] },
    ...combos.map((c, i) => ({ label: c.label, width: widths[i + 1], align: "right" as const })),
    { label: "합계", width: widths[widths.length - 1], align: "right" as const },
  ];

  report.table(
    columns,
    snap.stats.map((s) => [
      { text: s.code, bold: true },
      ...combos.map((c) => {
        const value = s.cross[c.key] || 0;
        return {
          text: num(value),
          align: "right" as const,
          color: value > 0 ? INK : "#B4B4BB",
          fill: value > 0 ? `rgba(250, 234, 76, ${0.2 + 0.6 * (value / maxCross)})` : undefined,
        };
      }),
      { text: num(s.users), align: "right" as const, bold: true },
    ])
  );
}

function drawShares(report: Report, snap: StatsSnapshot) {
  report.heading("카드 공유 통계", "style_card_shares 기준");

  if (snap.totalShares === 0) {
    report.paragraph("공유 기록이 없습니다.");
    return;
  }

  const widths = spread([46, 104, 48, 44, 54, 60, 44, 56], CONTENT_W);
  const sorted = [...snap.stats].sort((a, b) => b.shares - a.shares || b.users - a.users);

  report.table(
    [
      { label: "아이디", width: widths[0] },
      { label: "이름", width: widths[1] },
      { label: "사용자", width: widths[2], align: "right" },
      { label: "공유", width: widths[3], align: "right" },
      { label: "카드 공유", width: widths[4], align: "right" },
      { label: "카드 공유 비율", width: widths[5], align: "right" },
      { label: "클릭", width: widths[6], align: "right" },
      { label: "공유당 클릭", width: widths[7], align: "right" },
    ],
    sorted.map((s) => [
      { text: s.code, bold: true },
      { text: s.name || "-", color: MUTED },
      { text: num(s.users) },
      { text: num(s.shares) },
      { text: num(s.cardShares), bold: true },
      { text: s.shares > 0 ? fmtPct(pct(s.cardShares, s.shares)) : "-", color: MUTED },
      { text: num(s.clicks) },
      { text: s.shares > 0 ? (s.clicks / s.shares).toFixed(1) : "-", color: MUTED },
    ])
  );
}

function drawHistory(report: Report, snap: StatsSnapshot) {
  report.heading("아이디 변경 이력 (재진단)", "profile_style_code_history 기준");

  if (snap.historyBlocked) {
    report.paragraph(
      "이력 데이터가 비어 있습니다. 아직 아이디가 바뀐 사용자가 없거나, profile_style_code_history 의 RLS 가 '본인 이력만 조회' 라 관리자도 전체를 읽지 못하는 상태입니다. 후자라면 sqls/add_style_stats_admin_read.sql 을 한 번 실행하세요."
    );
    return;
  }

  report.statBoxes([
    { label: "총 변경", value: num(snap.historyTotal), sub: "누적 재진단 건수" },
    { label: "변경 경험 사용자", value: num(snap.historyUsers), sub: "아이디가 바뀐 사람" },
    { label: "최근 30일", value: num(snap.historyRecent), sub: "조회 시점 기준" },
  ]);

  const moved = snap.stats.filter((s) => s.historyIn > 0 || s.historyOut > 0);
  if (moved.length > 0) {
    const widths = spread([60, 60, 60, 60], CONTENT_W / 2);
    report.table(
      [
        { label: "아이디", width: widths[0] },
        { label: "유입", width: widths[1], align: "right" },
        { label: "유출", width: widths[2], align: "right" },
        { label: "순증감", width: widths[3], align: "right" },
      ],
      [...moved]
        .sort((a, b) => b.historyIn - b.historyOut - (a.historyIn - a.historyOut))
        .map((s: CodeStat) => {
          const net = s.historyIn - s.historyOut;
          return [
            { text: s.code, bold: true },
            { text: num(s.historyIn) },
            { text: num(s.historyOut) },
            { text: net > 0 ? `+${net}` : String(net), bold: true },
          ];
        })
    );
  }

  if (snap.transitions.length > 0) {
    report.heading("많이 일어난 이동 경로", "상위 12", 60);
    const maxCount = Math.max(1, ...snap.transitions.map((t) => t.count));
    const widths = spread([60, 60, 44, 300], CONTENT_W);
    report.table(
      [
        { label: "이전 아이디", width: widths[0] },
        { label: "변경 아이디", width: widths[1] },
        { label: "건수", width: widths[2], align: "right" },
        { label: "", width: widths[3] },
      ],
      snap.transitions.map((t) => [
        { text: t.from, color: MUTED },
        { text: t.to, bold: true },
        { text: num(t.count) },
        { text: "", bar: t.count / maxCount },
      ])
    );
  }
}

function drawAnonymous(report: Report, snap: StatsSnapshot) {
  report.heading("비회원 진단 (로그인 전)", "anonymous_questionnaire_logs 기준");

  if (snap.anonBlocked) {
    report.paragraph(
      "비회원 진단 데이터가 비어 있습니다. 아직 로그인 없이 설문을 끝낸 방문자가 없거나, anonymous_questionnaire_logs 에 관리자 읽기 정책이 없는 상태입니다. 후자라면 sqls/add_anonymous_logs_admin_read.sql 을 한 번 실행하세요."
    );
    return;
  }

  report.statBoxes([
    { label: "비회원 진단", value: num(snap.anonTotal), sub: "누적 건수" },
    { label: "가입 전환", value: num(snap.anonClaimed), sub: "계정으로 옮겨진 건수" },
    {
      label: "전환율",
      value: fmtPct(pct(snap.anonClaimed, snap.anonTotal)),
      sub: `미전환 ${num(snap.anonTotal - snap.anonClaimed)}건`,
    },
    {
      label: "초대 링크 경유",
      value: num(snap.anonViaInvite),
      sub: `전체의 ${fmtPct(pct(snap.anonViaInvite, snap.anonTotal))}`,
    },
    { label: "최근 30일", value: num(snap.anonRecent), sub: "조회 시점 기준" },
  ]);

  const rows = snap.stats.filter((s) => s.anonymous > 0);
  if (rows.length > 0) {
    const widths = spread([50, 130, 70, 60, 60, 60], CONTENT_W);
    report.table(
      [
        { label: "아이디", width: widths[0] },
        { label: "이름", width: widths[1] },
        { label: "비회원 진단", width: widths[2], align: "right" },
        { label: "비율", width: widths[3], align: "right" },
        { label: "가입 전환", width: widths[4], align: "right" },
        { label: "전환율", width: widths[5], align: "right" },
      ],
      [...rows]
        .sort((a, b) => b.anonymous - a.anonymous || a.code.localeCompare(b.code))
        .map((s: CodeStat) => [
          { text: s.code, bold: true },
          { text: s.name || "-", color: MUTED },
          { text: num(s.anonymous), bold: true },
          { text: fmtPct(pct(s.anonymous, snap.anonTotal)), color: MUTED },
          { text: num(s.anonymousClaimed) },
          { text: fmtPct(pct(s.anonymousClaimed, s.anonymous)), color: MUTED },
        ])
    );
  }

  const breakdown: { title: string; counts: Record<string, number>; label: (v: string) => string }[] = [
    { title: "성별", counts: snap.anonByGender, label: genderLabel },
    { title: "연령대", counts: snap.anonByAges, label: agesLabel },
  ];
  breakdown.forEach((group) => {
    const entries = Object.entries(group.counts).sort((a, b) => b[1] - a[1]);
    if (entries.length === 0) return;
    report.heading(`비회원 ${group.title} 분포`, "", 60);
    const widths = spread([90, 50, 50, 300], CONTENT_W);
    report.table(
      [
        { label: group.title, width: widths[0] },
        { label: "건수", width: widths[1], align: "right" },
        { label: "비율", width: widths[2], align: "right" },
        { label: "", width: widths[3] },
      ],
      entries.map(([k, v]) => [
        { text: group.label(k) },
        { text: num(v) },
        { text: fmtPct(pct(v, snap.anonTotal)), color: MUTED },
        { text: "", bar: v / Math.max(1, snap.anonTotal) },
      ])
    );
  });
}

/* ------------------------------------------------------------ 진입점 */

/**
 * 스냅샷을 A4 PDF 로 만들어 Blob 으로 돌려준다.
 * 캔버스에 그린 뒤 페이지마다 JPEG 로 얹기 때문에 한글이 화면과 같은 서체로 나온다.
 */
export async function buildStatsPdfBlob(snap: StatsSnapshot): Promise<Blob> {
  // 웹폰트가 아직 안 붙었으면 캔버스가 시스템 기본 서체로 그린다. 기다렸다가 그린다.
  if (typeof document !== "undefined" && document.fonts) {
    try {
      await document.fonts.ready;
    } catch {
      /* 폰트 상태를 못 읽어도 그리기는 계속한다 */
    }
  }

  const family = getComputedStyle(document.body).fontFamily || "sans-serif";
  const stamp = snap.generatedAt.toLocaleString("ko-KR");

  const report = new Report(family, stamp);
  report.title("Style ID 카드 통계", `생성 시각 ${stamp}`);

  report.statBoxes([
    { label: "전체 사용자", value: num(snap.totalUsers), sub: "profiles 전체" },
    {
      label: "카드 보유",
      value: num(snap.diagnosedUsers),
      sub: `전체의 ${fmtPct(pct(snap.diagnosedUsers, snap.totalUsers))}`,
    },
    { label: "미진단", value: num(snap.undiagnosedUsers), sub: "style_code 없음" },
    {
      label: "사용 중인 아이디",
      value: `${snap.usedCodes} / ${snap.totalCodes}`,
      sub: "사용자 1명 이상",
    },
    {
      label: "카드 공유",
      value: num(snap.totalCardShares),
      sub: `공유 ${num(snap.totalShares)} · 클릭 ${num(snap.totalClicks)}`,
    },
  ]);

  drawDistribution(report, snap);
  drawCross(report, snap);
  drawShares(report, snap);
  drawHistory(report, snap);
  drawAnonymous(report, snap);

  const canvases = report.finish();

  // jsPDF 는 이 버튼을 누를 때만 필요하다. 정적 import 하면 관리자 화면 첫 로딩에
  // 300KB 넘는 번들이 따라붙으므로 동적으로 불러온다.
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait", compress: true });

  canvases.forEach((canvas, i) => {
    if (i > 0) doc.addPage();
    doc.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, PAGE_W, PAGE_H);
  });

  return doc.output("blob");
}

/**
 * 파일명용 시각 도장: YYYY-MM-DD-HH-mm.
 * 같은 날 여러 번 뽑아도 파일이 덮이지 않도록 분까지 넣는다.
 * UTC 인 toISOString 대신 관리자가 보는 현지 시각을 쓴다(리포트 안의 생성 시각과 같다).
 */
const fileStamp = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}-${p(
    d.getMinutes()
  )}`;
};

/** 스냅샷을 PDF 로 만들어 바로 내려받는다. */
export async function downloadStatsPdf(snap: StatsSnapshot): Promise<void> {
  const blob = await buildStatsPdfBlob(snap);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `style-id-stats-${fileStamp(snap.generatedAt)}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}
