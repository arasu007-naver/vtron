/**
 * 스타일 아이디 통계 → PDF.
 *
 * /manager/style-stats/pdf.ts 와 같은 방식이다. jsPDF 내장 폰트에는 한글이 없어서
 * A4 크기 캔버스에 브라우저 폰트로 그린 뒤 페이지마다 JPEG 로 PDF 에 얹는다.
 *
 * 화면(page.tsx)이 만들어 둔 파이 조각을 그대로 받아 그린다. 여기서 다시 세지 않으므로
 * 화면과 숫자·색·조각 순서가 같다. 종이에 맞춰 배경만 흰색으로 바꾼다.
 */

import { niceTicks, pointMarked, type LinePoint } from "./LineChart";
import type { PieSlice } from "./PieChart";
import type { CodeCard, PieSpec, QuestionnaireStatsSnapshot, SummaryCard } from "./types";

/* ------------------------------------------------------------ 지면 상수 */

const PAGE_W = 595.28; // A4 세로, pt
const PAGE_H = 841.89;
const MARGIN = 36;
const CONTENT_W = PAGE_W - MARGIN * 2;
const CONTENT_BOTTOM = PAGE_H - 42; // 푸터 자리를 남긴다
const SCALE = 2.5; // pt 당 캔버스 픽셀

const INK = "#121318";
const MUTED = "#6B7280";
const FAINT = "#A1A1AA";
const LINE = "#E4E4E7";
const PANEL = "#FAFAFA";
const ACCENT = "#FAEA4C";
const ACCENT_EDGE = "#D6C63F";
const WARN = "#B45309";

const PIE_TITLE_H = 14;
const LEGEND_ROW_H = 10;
const GRID_GAP = 14;
const LEGEND_BELOW_GAP = 8;
/** 같은 장에 이어 그리는 카테고리 사이의 여백. */
const SECTION_GAP = 24;

/** 화면에는 있지만 PDF 에는 싣지 않는 요약 카드. */
const PDF_HIDDEN_CARDS = new Set(["회원 계산", "비회원 계산", "가입 전환분"]);
/** 화면과 PDF 에서 이름을 달리 적는 요약 카드. */
const PDF_CARD_LABELS: Record<string, string> = {
  "계산 건수": "설문 건수",
  "등장한 아이디": "등장한 스타일 아이디",
};
const pdfCards = (cards: SummaryCard[]) =>
  cards
    .filter((c) => !PDF_HIDDEN_CARDS.has(c.label))
    .map((c) => (PDF_CARD_LABELS[c.label] ? { ...c, label: PDF_CARD_LABELS[c.label] } : c));

/** 2열 파이 칸 하나의 폭과, 그 오른쪽에 범례(이름 · 건수 · 비율)가 읽히게 남겨 둘 폭. */
const PIE_COL_W = (CONTENT_W - GRID_GAP) / 2;
const SIDE_LEGEND_W = 130;

/** 큰 파이 지름. 2열 칸에서 범례가 오른쪽에 들어가는 만큼만 키운다. 아이디별 카드(40)는 그대로. */
const LARGE_DONUT = Math.floor(PIE_COL_W - 6 - SIDE_LEGEND_W);

/** 파이 옆에 남는 폭이 파이 지름보다 좁으면 범례를 파이 아래로 내린다. */
const legendBelow = (w: number, donut: number) => w - donut - 6 < donut;

/* ------------------------------------------------------------ 도화지 */

class Report {
  private sheets: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }[] = [];
  private ctx!: CanvasRenderingContext2D;
  y = MARGIN;
  /** 장 머리말 바로 아래 y. 여기서 그대로면 그 장은 아직 비어 있다. */
  private pageTop = MARGIN;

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

    this.setFont(7.5, 600, MUTED);
    ctx.fillText("STMX · 스타일 아이디 통계", MARGIN, this.y + 4);
    this.setFont(7.5, 400, MUTED);
    ctx.textAlign = "right";
    ctx.fillText(this.stamp, PAGE_W - MARGIN, this.y + 4);
    ctx.textAlign = "left";
    this.y += 14;
    this.hairline(MARGIN, CONTENT_W);
    this.y += 14;
    this.pageTop = this.y;
  }

  private setFont(size: number, weight = 400, color = INK) {
    this.ctx.font = `${weight} ${size}px ${this.font}`;
    this.ctx.fillStyle = color;
  }

  private hairline(x: number, w: number) {
    this.ctx.fillStyle = LINE;
    this.ctx.fillRect(x, this.y, w, 0.6);
  }

  /** 남은 높이가 모자라면 다음 장으로 넘긴다. */
  ensure(height: number) {
    if (this.y + height > CONTENT_BOTTOM) this.addSheet();
  }

  private clip(text: string, maxWidth: number): string {
    if (this.ctx.measureText(text).width <= maxWidth) return text;
    let cut = text;
    while (cut.length > 1 && this.ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
    return `${cut}…`;
  }

  gap(height: number) {
    this.y += height;
  }

  title(text: string, sub: string, filters: string[]) {
    this.setFont(20, 800);
    this.ctx.fillText(text, MARGIN, this.y + 10);
    this.y += 26;
    this.setFont(8.5, 400, MUTED);
    this.ctx.fillText(sub, MARGIN, this.y + 5);
    this.y += 14;
    this.setFont(8.5, 600, INK);
    this.ctx.fillText(`조건  ${filters.join("  ·  ")}`, MARGIN, this.y + 5);
    this.y += 18;
  }

  notes(lines: string[]) {
    lines.forEach((line) => {
      this.setFont(8, 600, WARN);
      this.ctx.fillText(`! ${line}`, MARGIN, this.y + 5);
      this.y += 13;
    });
    if (lines.length) this.y += 6;
  }

  statBoxes(cards: SummaryCard[]) {
    const gap = 8;
    const w = (CONTENT_W - gap * (cards.length - 1)) / cards.length;
    const h = 52;
    this.ensure(h);
    cards.forEach((card, i) => {
      const x = MARGIN + i * (w + gap);
      this.ctx.fillStyle = PANEL;
      this.ctx.fillRect(x, this.y, w, h);
      this.ctx.fillStyle = ACCENT;
      this.ctx.fillRect(x, this.y, 2.5, h);
      this.setFont(7, 700, MUTED);
      this.ctx.fillText(this.clip(card.label, w - 14), x + 9, this.y + 10);
      this.setFont(15, 800);
      this.ctx.fillText(this.clip(card.value, w - 14), x + 9, this.y + 26);
      this.setFont(6.5, 400, MUTED);
      this.ctx.fillText(this.clip(card.sub, w - 14), x + 9, this.y + 42);
    });
    this.y += h + 20;
  }

  /** 이 장에서 남은 높이. */
  remaining() {
    return CONTENT_BOTTOM - this.y;
  }

  /** section() 이 차지하는 높이(장을 넘기지 않을 때). */
  sectionHeight(description?: string) {
    return 16 + (description ? 12 : 0) + 12;
  }

  section(title: string, description?: string, newPage = true) {
    // 카테고리는 새 장에서 시작한다(이미 빈 장이면 그대로 쓴다).
    // newPage 가 false 면 이어서 그리되, 제목만 남고 차트가 다음 장으로 가지 않게 자리를 확인한다.
    if (newPage && this.y > this.pageTop) this.addSheet();
    else this.ensure(40 + PIE_TITLE_H + LARGE_DONUT);
    this.setFont(12, 800);
    this.ctx.fillText(title, MARGIN, this.y + 7);
    this.y += 16;
    if (description) {
      this.setFont(7.5, 400, MUTED);
      this.ctx.fillText(this.clip(description, CONTENT_W), MARGIN, this.y + 4);
      this.y += 12;
    }
    this.hairline(MARGIN, CONTENT_W);
    this.y += 12;
  }

  /* -------------------------------------------------------- 막대 */

  /**
   * /manager/style-stats PDF 의 '아이디별 사용자 수 · 비율' 표와 같은 모양의 가로 막대 표.
   * 막대는 가장 많은 값 기준, 비율은 합계 기준이다. codeBadge 면 이름 없이 아이디(조각 key)만 적는다.
   * 첫 열 폭을 모든 표에서 같게 두어 스타일 아이디 · 성별 · 연령대의 막대가 같은 x 에서 시작한다.
   */
  barList(spec: PieSpec, codeBadge = false) {
    const rows = spec.slices.filter((s) => s.value > 0);
    const total = rows.reduce((sum, s) => sum + s.value, 0);
    const max = Math.max(1, ...rows.map((s) => s.value));
    const headerH = 16;
    const rowH = 15;

    const wLabel = 90;
    const wNum = 48;
    const wPct = 44;
    const wBar = CONTENT_W - wLabel - wNum - wPct;
    const cols = [
      { label: spec.title, w: wLabel, right: false },
      { label: "건수", w: wNum, right: true },
      { label: "비율", w: wPct, right: true },
      { label: "분포", w: wBar, right: false },
    ];

    const text = (value: string, x: number, w: number, right: boolean) => {
      const clipped = this.clip(value, w - 8);
      if (right) {
        this.ctx.textAlign = "right";
        this.ctx.fillText(clipped, x + w - 4, this.y + rowH / 2);
        this.ctx.textAlign = "left";
      } else {
        this.ctx.fillText(clipped, x + 4, this.y + rowH / 2);
      }
    };

    const drawHeader = () => {
      this.ctx.fillStyle = "#F4F4F5";
      this.ctx.fillRect(MARGIN, this.y, CONTENT_W, headerH);
      let x = MARGIN;
      cols.forEach((c) => {
        this.setFont(6.8, 700, MUTED);
        const label = this.clip(c.label, c.w - 8);
        if (c.right) {
          this.ctx.textAlign = "right";
          this.ctx.fillText(label, x + c.w - 4, this.y + headerH / 2);
          this.ctx.textAlign = "left";
        } else {
          this.ctx.fillText(label, x + 4, this.y + headerH / 2);
        }
        x += c.w;
      });
      this.y += headerH;
    };

    this.ensure(PIE_TITLE_H + headerH + rowH * Math.min(3, Math.max(1, rows.length)));
    this.setFont(9, 700);
    this.ctx.fillText(spec.title, MARGIN, this.y + 5);
    this.setFont(7, 400, MUTED);
    this.ctx.textAlign = "right";
    this.ctx.fillText(`합계 ${total.toLocaleString()}건`, MARGIN + CONTENT_W, this.y + 5);
    this.ctx.textAlign = "left";
    this.y += PIE_TITLE_H;

    if (rows.length === 0) {
      this.setFont(7.5, 400, FAINT);
      this.ctx.fillText("이 조건에서 계산된 적 없음", MARGIN + 4, this.y + 5);
      this.y += 18;
      return;
    }

    drawHeader();
    rows.forEach((s, i) => {
      if (this.y + rowH > CONTENT_BOTTOM) {
        this.addSheet();
        drawHeader();
      }
      if (i % 2 === 1) {
        this.ctx.fillStyle = PANEL;
        this.ctx.fillRect(MARGIN, this.y, CONTENT_W, rowH);
      }

      let x = MARGIN;
      this.setFont(7.4, codeBadge ? 700 : 400);
      text(codeBadge ? s.key : s.label, x, wLabel, false);
      x += wLabel;
      this.setFont(7.4, 700);
      text(s.value.toLocaleString(), x, wNum, true);
      x += wNum;
      this.setFont(7.4, 400, MUTED);
      text(`${((s.value / total) * 100).toFixed(1)}%`, x, wPct, true);
      x += wPct;

      const trackX = x + 4;
      const trackW = wBar - 8;
      const barH = 6;
      const barY = this.y + (rowH - barH) / 2;
      this.ctx.fillStyle = "#EFEFF1";
      this.ctx.fillRect(trackX, barY, trackW, barH);
      const filled = (s.value / max) * trackW;
      this.ctx.fillStyle = ACCENT;
      this.ctx.fillRect(trackX, barY, filled, barH);
      this.ctx.strokeStyle = ACCENT_EDGE;
      this.ctx.lineWidth = 0.4;
      this.ctx.strokeRect(trackX, barY, filled, barH);

      this.y += rowH;
    });
    this.y += 16;
  }

  /* -------------------------------------------------------- 꺾은선 */

  /** 화면의 '주간별 설문 응답 횟수' 와 같은 꺾은선. 눈금도 화면과 같은 niceTicks 로 잡는다. */
  lineChart(title: string, points: LinePoint[], unit = "일") {
    const ctx = this.ctx;
    const total = points.reduce((sum, p) => sum + p.value, 0);
    const chartH = 150;
    const pad = { top: 14, right: 6, bottom: 16, left: 30 }; // top: 맨 위 점의 값 글자 자리
    this.ensure(PIE_TITLE_H + chartH);

    this.setFont(9, 700);
    this.ctx.fillText(title, MARGIN, this.y + 5);
    this.setFont(7, 400, MUTED);
    this.ctx.textAlign = "right";
    this.ctx.fillText(
      `${points.length.toLocaleString()}${unit} · 합계 ${total.toLocaleString()}건`,
      MARGIN + CONTENT_W,
      this.y + 5
    );
    this.ctx.textAlign = "left";
    this.y += PIE_TITLE_H;

    if (points.length === 0) {
      this.setFont(7.5, 400, FAINT);
      this.ctx.fillText("이 조건에서 설문 응답 없음", MARGIN + 4, this.y + 5);
      this.y += 18;
      return;
    }

    const top = this.y;
    const plotX = MARGIN + pad.left;
    const plotW = CONTENT_W - pad.left - pad.right;
    const plotH = chartH - pad.top - pad.bottom;
    const ticks = niceTicks(Math.max(0, ...points.map((p) => p.value)));
    const yMax = ticks[ticks.length - 1];
    const x = (i: number) => plotX + (points.length <= 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
    const y = (v: number) => top + pad.top + plotH - (v / yMax) * plotH;

    // 가로 눈금선과 y 축 값
    ticks.forEach((t) => {
      this.ctx.fillStyle = LINE;
      this.ctx.fillRect(plotX, y(t), plotW, 0.5);
      this.setFont(6.5, 400, MUTED);
      this.ctx.textAlign = "right";
      this.ctx.fillText(t.toLocaleString(), plotX - 5, y(t));
      this.ctx.textAlign = "left";
    });

    // x 축 날짜는 겹치지 않을 만큼만 건너뛰며 적는다(날짜 하나 약 32pt, 주간 범위는 그 두 배).
    const labelW = points.some((p) => p.label.length > 5) ? 56 : 32;
    const every = Math.max(1, Math.ceil(points.length / Math.max(1, Math.floor(plotW / labelW))));
    this.setFont(6.5, 400, MUTED);
    points.forEach((p, i) => {
      const last = i === points.length - 1;
      if (!last && (i % every !== 0 || points.length - 1 - i < every / 2)) return;
      ctx.textAlign = i === 0 ? "left" : last ? "right" : "center";
      ctx.fillText(p.label, x(i), top + chartH - 5);
    });
    ctx.textAlign = "left";

    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(x(i), y(p.value)) : ctx.lineTo(x(i), y(p.value))));
    ctx.strokeStyle = ACCENT_EDGE;
    ctx.lineWidth = 1.4;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();
    // 날짜마다 점과 그 위에 그날의 횟수. 화면과 같은 규칙으로 촘촘하면 건너뛴다.
    ctx.textAlign = "center";
    points.forEach((p, i) => {
      if (!pointMarked(i, points.length, plotW, 16)) return;
      ctx.beginPath();
      ctx.arc(x(i), y(p.value), 1.6, 0, Math.PI * 2);
      ctx.fillStyle = ACCENT_EDGE;
      ctx.fill();
      this.setFont(6, 700, INK);
      ctx.fillText(p.value.toLocaleString(), x(i), y(p.value) - 6);
    });
    ctx.textAlign = "left";

    this.y = top + chartH + 16;
  }

  /* -------------------------------------------------------- 파이 */

  private pieHeight(pie: PieSpec, donut: number, w: number) {
    const rows = Math.max(1, pie.slices.filter((s) => s.value > 0).length);
    const legendH = rows * LEGEND_ROW_H;
    return (
      PIE_TITLE_H +
      (legendBelow(w, donut) ? donut + LEGEND_BELOW_GAP + legendH : Math.max(donut, legendH))
    );
  }

  private drawPie(pie: PieSpec, x: number, y: number, w: number, donut: number) {
    const ctx = this.ctx;
    const slices = pie.slices.filter((s) => s.value > 0);
    const total = slices.reduce((sum, s) => sum + s.value, 0);
    const below = legendBelow(w, donut);

    this.setFont(8, 700);
    ctx.fillText(this.clip(pie.title, w), x, y + 5);

    const top = y + PIE_TITLE_H;
    const r = donut / 2;
    // 범례가 아래로 가면 파이는 칸 가운데에 둔다.
    const cx = below ? x + w / 2 : x + r;
    const cy = top + r;
    const inner = r * 0.58;

    if (total === 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.arc(cx, cy, inner, Math.PI * 2, 0, true);
      ctx.fillStyle = LINE;
      ctx.fill();
    } else {
      let angle = -Math.PI / 2;
      slices.forEach((s) => {
        const next = angle + (s.value / total) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(cx, cy, r, angle, next);
        ctx.arc(cx, cy, inner, next, angle, true);
        ctx.closePath();
        ctx.fillStyle = s.color;
        ctx.fill();
        if (slices.length > 1) {
          ctx.strokeStyle = "#FFFFFF";
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        angle = next;
      });
    }

    ctx.textAlign = "center";
    this.setFont(Math.max(7, donut * 0.16), 800);
    ctx.fillText(total.toLocaleString(), cx, cy - 1);
    this.setFont(Math.max(5, donut * 0.09), 400, MUTED);
    ctx.fillText("합계 건", cx, cy + donut * 0.14);
    ctx.textAlign = "left";

    // 범례: 색 · 이름 · 건수 · 비율. 옆에 자리가 없으면 파이 아래에 칸 너비로 깐다.
    const lx = below ? x : x + donut + 6;
    const lw = below ? w : w - donut - 6;
    const legendTop = below ? top + donut + LEGEND_BELOW_GAP : top;
    // 숫자 칸은 이 파이에서 가장 긴 값에 맞춘다. 남는 폭을 이름에 준다.
    this.setFont(6.5, 600, INK);
    const numW = Math.max(...slices.map((s) => ctx.measureText(s.value.toLocaleString()).width), 0) + 4;
    this.setFont(6.5, 400, MUTED);
    const pctW =
      Math.max(...slices.map((s) => ctx.measureText(`${((s.value / total) * 100).toFixed(1)}%`).width), 0) + 3;
    if (slices.length === 0) {
      this.setFont(6.5, 400, FAINT);
      ctx.fillText("데이터 없음", lx, legendTop + 5);
      return;
    }
    slices.forEach((s: PieSlice, i) => {
      const ly = legendTop + i * LEGEND_ROW_H + 5;
      ctx.fillStyle = s.color;
      ctx.fillRect(lx, ly - 2.75, 5.5, 5.5);
      this.setFont(6.5, 400, INK);
      ctx.fillText(this.clip(s.label, lw - 8 - numW - pctW), lx + 8, ly);
      ctx.textAlign = "right";
      this.setFont(6.5, 600, INK);
      ctx.fillText(s.value.toLocaleString(), lx + lw - pctW, ly);
      this.setFont(6.5, 400, MUTED);
      ctx.fillText(`${((s.value / total) * 100).toFixed(1)}%`, lx + lw, ly);
      ctx.textAlign = "left";
    });
  }

  /** 파이를 cols 열로 깐다. 한 줄씩 높이를 재서 모자라면 그 줄부터 다음 장으로 넘긴다. */
  pieGrid(pies: PieSpec[], cols: number, donut: number, x0 = MARGIN, width = CONTENT_W) {
    const w = (width - GRID_GAP * (cols - 1)) / cols;
    for (let i = 0; i < pies.length; i += cols) {
      const row = pies.slice(i, i + cols);
      const h = Math.max(...row.map((p) => this.pieHeight(p, donut, w)));
      this.ensure(h);
      row.forEach((p, j) => this.drawPie(p, x0 + j * (w + GRID_GAP), this.y, w, donut));
      this.y += h + GRID_GAP;
    }
  }

  gridHeight(pies: PieSpec[], cols: number, donut: number, width = CONTENT_W) {
    const w = (width - GRID_GAP * (cols - 1)) / cols;
    let h = 0;
    for (let i = 0; i < pies.length; i += cols) {
      h += Math.max(...pies.slice(i, i + cols).map((p) => this.pieHeight(p, donut, w))) + GRID_GAP;
    }
    return h;
  }

  /* ---------------------------------------------------- 코드 카드 */

  codeCard(card: CodeCard, showCross: boolean) {
    const pies = card.total === 0 ? [] : showCross ? [...card.basic, ...card.cross] : card.basic;
    const donut = 40;
    const headH = 22;
    const bodyH = card.total === 0 ? 18 : this.gridHeight(pies, 4, donut, CONTENT_W - 20);
    const h = headH + bodyH + 8;
    // 장을 넘기면 this.ctx 가 새 장으로 바뀐다. 컨텍스트는 넘긴 뒤에 잡는다.
    this.ensure(h);
    const ctx = this.ctx;

    const top = this.y;
    ctx.fillStyle = PANEL;
    ctx.fillRect(MARGIN, top, CONTENT_W, h - 6);

    // 머리줄: 코드 칩 · 이름 · 회원/비회원 · 건수 · 비율
    this.setFont(8, 800);
    const chipW = ctx.measureText(card.code).width + 10;
    ctx.fillStyle = ACCENT;
    ctx.fillRect(MARGIN + 8, top + 5, chipW, 12);
    ctx.strokeStyle = ACCENT_EDGE;
    ctx.lineWidth = 0.5;
    ctx.strokeRect(MARGIN + 8, top + 5, chipW, 12);
    this.setFont(8, 800, INK);
    ctx.fillText(card.code, MARGIN + 13, top + 11.5);

    const right = MARGIN + CONTENT_W - 8;
    ctx.textAlign = "right";
    this.setFont(7.5, 400, MUTED);
    ctx.fillText(`${card.share.toFixed(1)}%`, right, top + 11.5);
    this.setFont(9, 800, INK);
    ctx.fillText(`${card.total.toLocaleString()}건`, right - 34, top + 11.5);
    this.setFont(7, 400, MUTED);
    const memberText =
      card.total > 0 ? `회원 ${card.members.toLocaleString()} · 비회원 ${card.anonymous.toLocaleString()}` : "";
    ctx.fillText(memberText, right - 90, top + 11.5);
    const memberW = ctx.measureText(memberText).width;
    ctx.textAlign = "left";

    const nameX = MARGIN + 8 + chipW + 8;
    this.setFont(8.5, 700, INK);
    ctx.fillText(this.clip(card.name || "-", right - 90 - memberW - 10 - nameX), nameX, top + 11.5);

    this.y = top + headH;
    if (card.total === 0) {
      this.setFont(7, 400, FAINT);
      ctx.fillText("이 조건에서 계산된 적 없음", MARGIN + 10, this.y + 5);
      this.y = top + h;
      return;
    }
    this.pieGrid(pies, 4, donut, MARGIN + 10, CONTENT_W - 20);
    this.y = top + h;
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

/* ------------------------------------------------------------ 본문 */

export async function buildQuestionnaireStatsPdfBlob(snap: QuestionnaireStatsSnapshot): Promise<Blob> {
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
  report.title("스타일 아이디 통계", `생성 시각 ${stamp}`, snap.filters);
  report.notes(snap.notes);
  report.statBoxes(pdfCards(snap.cards));

  // 전체 분포는 요약 카드가 있는 첫 장에 이어 그린다.
  report.section("전체 분포", undefined, false);
  // /manager/style-stats 와 같은 가로 막대 표로 그린다.
  snap.overview.forEach((spec) => report.barList(spec, spec.key === "code"));

  // 주간별 설문 응답 횟수 · 성별 × 연령대 · 그룹별 스타일 아이디(성별)를 한 장에 모은다.
  // 화면처럼 전체 분포 다음 순서다. 새 장에서 시작하고, 뒤의 둘은 이어 그린다.
  report.section(
    "주간별 설문 응답 횟수",
    "필터를 적용한 설문 응답을 조회 기간 안에서 한국 시각 주(월 ~ 일)로 나눠 센다. 기간의 첫 주와 마지막 주는 기간에 든 날만 세고, 설문 응답이 없는 주는 0."
  );
  report.lineChart("설문 응답 횟수", snap.weeklyCounts, "주");

  const genderAgesDesc = "성별마다 연령대가 어떻게 나뉘는지.";
  const codeByGenderDesc = "성별 안에서 어떤 아이디가 많이 나오는지. 나온 아이디를 모두 보여 준다.";
  // 남는 높이를 성별 × 연령대 위에 비워 그룹별 스타일 아이디(성별)의 아래끝이 장 끝에 닿게 한다.
  // 마지막 줄 뒤의 GRID_GAP 은 여백이 아니므로 뺀다. 한 장에 다 들어가지 않으면 비우지 않는다.
  const restHeight =
    report.sectionHeight(genderAgesDesc) +
    report.gridHeight(snap.genderAges, 2, LARGE_DONUT) +
    report.sectionHeight(codeByGenderDesc) +
    report.gridHeight(snap.codeByGender, 2, LARGE_DONUT) -
    GRID_GAP;
  const slack = report.remaining() - restHeight;
  if (slack > 0) report.gap(slack);

  report.section("성별 × 연령대", genderAgesDesc, false);
  report.pieGrid(snap.genderAges, 2, LARGE_DONUT);

  report.section("그룹별 스타일 아이디 — 성별", codeByGenderDesc, false);
  report.pieGrid(snap.codeByGender, 2, LARGE_DONUT);

  report.section("그룹별 스타일 아이디 — 연령대", "연령대 안에서 어떤 아이디가 많이 나오는지. 나온 아이디를 모두 보여 준다.");
  report.pieGrid(snap.codeByAges, 2, LARGE_DONUT);

  // 새 장으로 넘기지 않고 그룹별 스타일 아이디(연령대) 아래에 여백을 두고 이어 그린다.
  // 남은 자리가 모자라 장을 넘기면 여백 없이 새 장 맨 위에서 시작한다.
  report.gap(SECTION_GAP);
  report.section(
    "스타일 아이디별 성별 · 연령대",
    snap.showCross ? "아이디마다 성별 · 연령대 구성과 성별 안의 연령대. 계산이 많은 순." : "아이디마다 성별 · 연령대 구성. 계산이 많은 순.",
    false
  );
  snap.codeCards.forEach((card) => report.codeCard(card, snap.showCross));

  const canvases = report.finish();

  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait", compress: true });
  canvases.forEach((canvas, i) => {
    if (i > 0) doc.addPage();
    doc.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, PAGE_W, PAGE_H);
  });
  return doc.output("blob");
}

/** 파일명용 시각 도장: YYYY-MM-DD-HH-mm (현지 시각). */
const fileStamp = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}-${p(d.getMinutes())}`;
};

export async function downloadQuestionnaireStatsPdf(snap: QuestionnaireStatsSnapshot): Promise<void> {
  const blob = await buildQuestionnaireStatsPdfBlob(snap);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `questionnaire-stats-${fileStamp(snap.generatedAt)}.pdf`;
  // 문서에 붙여서 눌러야 브라우저마다 내려받기가 확실히 시작된다.
  document.body.appendChild(a);
  a.click();
  a.remove();
  // 바로 해제하면 큰 파일(장이 많은 PDF)은 브라우저가 읽기 전에 URL 이 사라져 내려받기가 취소된다.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
