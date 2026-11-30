/**
 * 대표 의복(PRIME TARGET) JEV 선택지 — server-only 가 없어 스크립트(scripts/generate-brand-flow-demo-csv.mjs)와
 * 서버(prime-target.ts)가 같이 쓴다.
 */

/** 관찰 프롬프트의 의복 카테고리 (item) */
export const PRIME_TARGET_CATEGORIES = [
  "T-Shirt",
  "Shirt",
  "Sweater",
  "Sweatshirt",
  "Jacket",
  "Coat",
  "Trouser",
  "Skirt",
  "Dress",
  "Jumpsuit",
] as const;
export type PrimeTargetCategory = (typeof PRIME_TARGET_CATEGORIES)[number];

export const isPrimeTargetCategory = (v: unknown): v is PrimeTargetCategory =>
  typeof v === "string" && (PRIME_TARGET_CATEGORIES as readonly string[]).includes(v);

/** JEV 선택지 — 키가 답이 된다. 설명은 관찰 프롬프트의 카테고리 경계 규칙 + 한국 쇼핑몰 상품명에 흔한 말 */
export const PRIME_TARGET_CRITERIA: Record<PrimeTargetCategory | "SUIT_SET" | "NOT_DETERMINABLE", string> = {
  "T-Shirt": "Jersey-knit tee or simple knit top: 티셔츠, 반팔티, 긴팔티, 슬리브리스/민소매 티, 크롭티, 폴로티(카라티).",
  Shirt: "Woven shirt or blouse with collar/placket: 셔츠, 블라우스, 남방. NOT an overshirt/shacket worn as an outer layer (that is Jacket).",
  Sweater:
    "Any garment whose body is KNIT (rib/cable/chunky): 니트, 스웨터, 가디건(cardigan, including full-zip knit cardigan), 니트 베스트, 터틀넥 니트.",
  Sweatshirt: "Sweatshirting/fleece body with ribbed trims: 맨투맨, 스웨트셔츠, 후드티, 후드집업(zip hoodie stays Sweatshirt, not Jacket).",
  Jacket:
    "Outerwear SHELL (woven/tailored/technical/leather), hip length or shorter: 재킷, 자켓, 블레이저, 점퍼, 블루종, 항공점퍼, 가죽자켓, 데님자켓, 바람막이, 야상, 셔켓/오버셔츠, 숏패딩.",
  Coat: "Long outer column in heavy self-supporting cloth with full front opening: 코트, 트렌치코트, 롱코트, 더플코트, 롱패딩. Sleeveless long outer is still Coat.",
  Trouser: "Bottom with two legs: 바지, 팬츠, 슬랙스, 청바지, 데님팬츠, 조거, 와이드팬츠, 반바지/숏팬츠(shorts are Trouser), 레깅스.",
  Skirt: "Bottom without legs: 스커트, 치마, 미니/미디/롱 스커트, 플리츠 스커트.",
  Dress: "One-piece worn as the body layer: 원피스, 드레스, 셔츠원피스, 니트원피스, 슬립 드레스.",
  Jumpsuit: "One-piece with legs: 점프수트, 점프슈트, 오버롤, 멜빵바지, 롬퍼.",
  SUIT_SET:
    "A matched set sold together as one product (jacket + trousers or jacket + skirt): 정장 세트, 수트, 셋업, 투피스. Choose this instead of a single category.",
  NOT_DETERMINABLE:
    "The product is not one of the garments above (shoes, bag, hat, accessory, underwear, swimwear) or the name/category does not tell which garment it is.",
};

export const PRIME_TARGET_INSTRUCTIONS =
  "This is a fashion catalog listing (Korean shopping mall). From the product name and the catalog category, which ONE garment category is the product being sold? " +
  "Decide from what the product IS, not from other garments that may appear in its photo (styling items). " +
  "Category paths look like 패션의류>여성의류>아우터>재킷 — the last level is the most specific.";
