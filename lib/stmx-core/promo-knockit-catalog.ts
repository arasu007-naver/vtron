// 네이버 노크잇 프로모션: 노크잇 스타일 카테고리와 STMX 스타일 코드 → 카테고리 매핑.
// 설계: docs/superpowers/specs/2026-12-08-knockit-3stage-survey-design.md 6-1
// promo-knockit.ts 를 import 하지 않는다(순환 방지). 성별 타입도 여기서 직접 적는다.

export interface KnockitCategory {
  id: string;
  name: string;
  brands: string[];
}

export interface KnockitCatalog {
  version: string;
  /**
   * 예시 데이터 표시. 노크잇이 실제 분류·브랜드 매핑을 주면 false. true 인 동안 운영에서 /t/knockit 은 닫힌다
   * (promo-gate). 예시인 동안 확정되지 않은 브랜드는 "[임시]" 로 시작한다.
   */
  pseudo: boolean;
  categories: KnockitCategory[];
  /** 성별마다 16개 스타일 코드 전부. 값은 카테고리 id 1개 또는 2개. */
  categoriesByCode: Record<"F" | "M", Record<string, string[]>>;
}

// ---------------------------------------------------------------------------
// 예시 카탈로그(네이버 「STMX.AI 연동 프로모션 후속 검토 요청」 2026-12-03, 4쪽 남녀 스타일 분류 16선).
// 룩 → Style ID 는 「남녀 스타일 분류 16선 → STMX Style ID 매핑」(2026-12-04)의 1순위를 쓴다.
// 브랜드는 문서 4쪽 예시 세 룩만 있고 나머지는 [임시]. 노크잇이 매핑을 주면 교체하고 pseudo 를 false 로 바꾼다.
//
// 성별마다 카테고리가 따로다(f-xx 여성, m-xx 남성). 1순위가 두 룩에 겹치는 코드(여성 ICRD, 남성 ETRD)는
// 카테고리 둘 → 3단계 사진 3문항으로 가른다(promo-knockit-seed.ts STAGE3_PHOTOS).
// 1순위로 나오지 않는 코드: 여성 ETSM → 미니멀 컨템포러리(그 룩의 차순위가 ETSM),
// 남성 ECRM → 올드머니 & 콰이어트 럭셔리(S/R 한 축 차이, 2026-12-09 사용자 결정).

type Look = readonly [id: string, name: string, codes: readonly string[], brands?: readonly string[]];

const WOMEN: readonly Look[] = [
  ["f-01", "미니멀 컨템포러리", ["ITSM", "ETSM"], ["르917", "던스트", "드로우핏우먼"]],
  ["f-02", "클래식 & 올드머니", ["ECSM"]],
  ["f-03", "모던 오피스 & 스마트 캐주얼", ["ICSM"]],
  ["f-04", "오피스 사이렌 & 긱시크", ["ECSD"]],
  ["f-05", "소프트 페미닌 & 드뮤어", ["ICSD"], ["트리밍버드", "시야쥬", "시에"]],
  ["f-06", "로맨틱 & 코케트", ["ECRD"]],
  ["f-07", "발레코어 & 애슬레저 페미닌", ["ITRM"]],
  ["f-08", "프렌치 시크 & 에포트리스", ["ECRM"]],
  ["f-09", "아메리칸 캐주얼 & 프레피", ["ICRD"]],
  ["f-10", "내추럴 & 러스틱 린넨", ["ICRM"]],
  ["f-11", "보헤미안 & 보호 시크", ["ETRD"]],
  ["f-12", "걸리시 스트리트 & Y2K", ["ETSD"]],
  ["f-13", "고프코어 & 테크니컬 캐주얼", ["ITRD"]],
  ["f-14", "스포티 & 블록코어", ["ETRM"]],
  ["f-15", "그런지 & 락 시크", ["ITSD"]],
  ["f-16", "모던 워크웨어 & 아메카지", ["ICRD"]],
];

const MEN: readonly Look[] = [
  ["m-01", "미니멀 컨템포러리", ["ITSM"]],
  ["m-02", "클래식 수트 & 사토리얼", ["ECSD"]],
  ["m-03", "비즈니스 캐주얼 & 스마트 오피스", ["ICSM"]],
  ["m-04", "올드머니 & 콰이어트 럭셔리", ["ECSM", "ECRM"]],
  ["m-05", "아이비 & 트래디셔널", ["ICSD"]],
  ["m-06", "모던 프레피 & 바시티", ["ETRD"]],
  ["m-07", "아메카지 & 빈티지 밀리터리", ["ICRD"], ["휴스트재팬", "YMCLKY", "블런드스톤", "밀리토라"]],
  ["m-08", "아메리칸 워크웨어 & 헤비듀티", ["ICRM"]],
  ["m-09", "스케이트 & 힙합 스트리트", ["ETRD"]],
  ["m-10", "유스컬처 & Y2K 네오스트리트", ["ETSD"]],
  ["m-11", "모던 웨스턴 & 아메리칸 빈티지", ["ECRD"]],
  ["m-12", "다크웨어 & 아방가르드", ["ETSM"]],
  ["m-13", "고프코어 & 아웃도어 캐주얼", ["ITRD"]],
  ["m-14", "테크웨어 & 어반 유틸리티", ["ITSD"]],
  ["m-15", "블록코어 & 레트로 스포츠", ["ETRM"]],
  ["m-16", "애슬레저 & 러닝코어", ["ITRM"]],
];

const categoryOf = ([id, name, , brands]: Look): KnockitCategory => ({
  id,
  name,
  brands: brands ? [...brands] : [`[임시] 브랜드 ${id}-A`, `[임시] 브랜드 ${id}-B`],
});

/** 코드 → 그 코드가 1순위인 룩(들). 표의 순서를 지킨다. */
function mappingOf(looks: readonly Look[]): Record<string, string[]> {
  const mapping: Record<string, string[]> = {};
  for (const [id, , codes] of looks) for (const code of codes) (mapping[code] ??= []).push(id);
  return mapping;
}

export const KNOCKIT_CATALOG: KnockitCatalog = {
  version: "knockit-catalog-naver-example-1",
  pseudo: true,
  categories: [...WOMEN, ...MEN].map(categoryOf),
  categoriesByCode: { F: mappingOf(WOMEN), M: mappingOf(MEN) },
};
