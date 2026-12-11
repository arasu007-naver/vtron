/**
 * /manager/questionaires-stat 화면과 PDF 가 함께 쓰는 모양.
 *
 * 화면(page.tsx)이 파이 조각까지 다 만들어 두고, 화면과 PDF(pdf.ts) 가 그걸 그대로
 * 그린다. 그래서 두 곳의 숫자·색·조각 순서가 어긋나지 않는다.
 */

import type { LinePoint } from "./LineChart";
import type { PieSlice } from "./PieChart";

export interface PieSpec {
  key: string;
  title: string;
  slices: PieSlice[];
}

export interface SummaryCard {
  label: string;
  value: string;
  sub: string;
}

export interface CodeCard {
  code: string;
  name: string;
  total: number;
  share: number; // 필터 적용 후 전체 계산 대비 %
  members: number;
  anonymous: number;
  basic: PieSpec[]; // 성별 · 연령대
  cross: PieSpec[]; // 성별마다 연령대
}

/** 09:00(한국 시각) 을 경계로 자른 하루치 구간 하나. */
export interface DailyWindow {
  key: string;
  title: string; // "전일 09:00 ~ 당일 09:00"
  range: string; // 실제 날짜·시각으로 적은 구간
  conversion: { label: string; people: number }; // 이 구간에 가입해 비회원 기록을 가져간 사람 수
  cards: SummaryCard[];
  pies: PieSpec[];
}

export interface QuestionnaireStatsSnapshot {
  generatedAt: Date;
  filters: string[]; // 적용한 필터를 사람이 읽는 문구로
  notes: string[]; // 읽기 정책이 없어 빠진 데이터 안내
  cards: SummaryCard[];
  overview: PieSpec[];
  weeklyCounts: LinePoint[]; // 기간 안의 주간별(월 ~ 일) 계산 횟수
  genderAges: PieSpec[];
  codeByGender: PieSpec[];
  codeByAges: PieSpec[];
  codeCards: CodeCard[];
  showCross: boolean;
}
