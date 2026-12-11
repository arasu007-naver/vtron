import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const eslintConfig = [
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "_ds/**",
      "_template/**",
      "*.dc.html",
      "deck-stage.js",
      "ds-base.js",
      "image-slot.js",
      "support.js",
      // 의류 비전 추출 엔진 스냅샷 — 원본(SHA-256 매니페스트)과 동일하게 유지하므로 린트하지 않는다
      "lib/style-ex/engine/**",
      "lib/style-ex/scoring/**",
      "lib/style-ex/scoring-v2/**",
      // Full-Look Vision Extractor · 4축 통합 판정 동결 릴리스 (lib/full-style-ex/pipeline.cjs 가 그대로 require)
      "lib/full-style-ex/engine/**",
    ],
  },
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    // stmx-web 에서 옮겨 온 관리자(/manager) 화면 · 라이브러리 — 동작을 바꾸지 않으려고 원본 코드를 그대로 두므로,
    // 원본이 쓰던 패턴(any, effect 안 setState, 이스케이프 안 한 따옴표 등)은 경고로만 둔다.
    files: [
      "app/manager/**",
      "app/api/manager/**",
      "components/manager/**",
      "lib/manager/**",
      "lib/stmx-core/**",
    ],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": "warn",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/immutability": "off",
      "react-hooks/exhaustive-deps": "warn",
      "react/no-unescaped-entities": "off",
      "prefer-const": "warn",
      "@next/next/no-img-element": "off",
    },
  },
];

export default eslintConfig;
