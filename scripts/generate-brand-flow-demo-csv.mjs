#!/usr/bin/env node
/**
 * /brand-flow 시연용 예제 CSV 생성 — 등록된 상품(brand_catalog_models + products 사진)에서 무작위로 골라
 * JEV 로 단일 의복 카테고리가 확정된 상품만 count 개 모아 CSV 로 쓴다.
 *
 *   npm run demo:brand-flow-csv -- [--count 5] [--out <path>] [--brand <이름>] [--max-tries <n>]
 *
 * 읽기와 JEV 호출만 한다 — DB 에 쓰지 않는다. JEV 요청은 lib/style-ex/prime-target.ts 의 resolvePrimeTarget 과 같다.
 */

import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { ROOT, loadEnv } from "./lib/naver-commerce.mjs";
import {
  PRIME_TARGET_CRITERIA,
  PRIME_TARGET_INSTRUCTIONS,
  isPrimeTargetCategory,
} from "../lib/style-ex/prime-target-criteria.ts";

const ENDPOINT = "https://api.typesafe.ai/v1/systemone";
const TIMEOUT_MS = 15_000;
const DEFAULT_MIN_CONFIDENCE = 0.6;
const PAGE = 1000;
const IN_CHUNK = 500;
const HEADER = [
  "brand",
  "model_id",
  "product_name",
  "product_category",
  "image_url",
  "catalog_url",
  "prime_target",
  "jev_confidence",
  "jev_model",
];

const USAGE = `사용법: npm run demo:brand-flow-csv -- [옵션]

  --count <n>      CSV 에 넣을 상품 수 (기본 5, 1 이상의 정수)
  --out <path>     출력 경로 (기본 files/brand-flow/brand-flow-demo-<count>.csv)
  --brand <이름>   brand_catalog_models.naver_brand_name 이 같은 상품만 후보로 둔다
  --max-tries <n>  JEV 를 부를 후보 수의 상한 (기본 count * 10)
  -h, --help       이 도움말`;

function die(message) {
  console.error(message);
  process.exit(1);
}

function parseArgs(argv) {
  const opts = { count: 5, out: null, brand: null, maxTries: null, help: false };
  const positiveInt = (name, v) => {
    if (!/^\d+$/.test(v ?? "") || Number(v) < 1) die(`${name} 는 1 이상의 정수여야 합니다: ${v ?? "(없음)"}\n\n${USAGE}`);
    return Number(v);
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const [name, inline] = a.startsWith("--") && a.includes("=") ? [a.slice(0, a.indexOf("=")), a.slice(a.indexOf("=") + 1)] : [a, undefined];
    const value = () => (inline !== undefined ? inline : argv[++i]);
    if (name === "-h" || name === "--help") opts.help = true;
    else if (name === "--count") opts.count = positiveInt("--count", value());
    else if (name === "--max-tries") opts.maxTries = positiveInt("--max-tries", value());
    else if (name === "--out") opts.out = value() || die(`--out 에 경로가 필요합니다.\n\n${USAGE}`);
    else if (name === "--brand") opts.brand = value() || die(`--brand 에 이름이 필요합니다.\n\n${USAGE}`);
    else die(`알 수 없는 옵션: ${a}\n\n${USAGE}`);
  }
  return opts;
}

const csvCell = (v) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const shuffle = (arr) => {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

const minConfidence = () => {
  const n = Number(process.env.PRIME_TARGET_MIN_CONFIDENCE);
  return Number.isFinite(n) && n > 0 && n <= 1 ? n : DEFAULT_MIN_CONFIDENCE;
};

async function loadCandidates(supabase, brand) {
  const models = [];
  let last = null;
  for (;;) {
    let q = supabase
      .from("brand_catalog_models")
      .select("id, name, naver_brand_name, whole_category_name, catalog_url")
      .order("id", { ascending: true })
      .limit(PAGE);
    if (brand) q = q.eq("naver_brand_name", brand);
    if (last !== null) q = q.gt("id", last);
    const { data, error } = await q;
    if (error) throw new Error(`brand_catalog_models 조회: ${error.message}`);
    models.push(...data);
    if (data.length < PAGE) break;
    last = data[data.length - 1].id;
  }

  const images = new Map();
  for (let i = 0; i < models.length; i += IN_CHUNK) {
    const ids = models.slice(i, i + IN_CHUNK).map((m) => String(m.id));
    const { data, error } = await supabase.from("products").select("naver_product_id, image_url").in("naver_product_id", ids);
    if (error) throw new Error(`products 조회: ${error.message}`);
    for (const p of data) if (p.image_url && !images.has(String(p.naver_product_id))) images.set(String(p.naver_product_id), p.image_url);
  }
  return models.filter((m) => images.has(String(m.id))).map((m) => ({ ...m, image_url: images.get(String(m.id)) }));
}

/** JEV 한 번 호출 → { choice, confidence, model } | { error } */
async function askJev(key, model, m) {
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        state: `product name: ${String(m.name).slice(0, 200)}\ncategory: ${m.whole_category_name?.slice(0, 200) || "(unknown)"}`,
        questions: { prime_target: { type: "choice", instructions: PRIME_TARGET_INSTRUCTIONS, criteria: PRIME_TARGET_CRITERIA } },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return { error: `HTTP ${res.status}` };
    const data = await res.json();
    const a = data.answers?.prime_target;
    return {
      choice: a?.choice ?? null,
      confidence: typeof a?.confidence === "number" ? a.confidence : null,
      model: data.model ?? "",
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(USAGE);
    return;
  }
  loadEnv();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  const jevKey = process.env.TYPESAFE_API_KEY?.trim() || process.env.TYPESAFE_AI_API_KEY?.trim();
  const missing = [];
  if (!url) missing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!serviceKey) missing.push("SUPABASE_SERVICE_ROLE_KEY (또는 SUPABASE_SECRET_KEY)");
  if (!jevKey) missing.push("TYPESAFE_API_KEY (또는 TYPESAFE_AI_API_KEY) — JEV 키");
  if (missing.length) die(`필요한 env 가 없습니다:\n  ${missing.join("\n  ")}`);

  const { count } = opts;
  const maxTries = opts.maxTries ?? count * 10;
  const out = path.resolve(ROOT, opts.out ?? `files/brand-flow/brand-flow-demo-${count}.csv`);
  const jevModel = process.env.JEV_MODEL?.trim() || "jev-latest";
  const threshold = minConfidence();

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });
  const candidates = shuffle(await loadCandidates(supabase, opts.brand));
  console.log(`후보 ${candidates.length}개 (사진 있는 등록 상품${opts.brand ? `, 브랜드 ${opts.brand}` : ""})`);

  const rows = [];
  const seen = new Set();
  let calls = 0;
  for (const m of candidates) {
    if (rows.length >= count || calls >= maxTries) break;
    const id = String(m.id);
    if (seen.has(id)) continue;
    seen.add(id);
    calls++;
    const r = await askJev(jevKey, jevModel, m);
    if (r.error) {
      console.log(`[X] ${id} ${m.name} → ${r.error}`);
      continue;
    }
    const ok = isPrimeTargetCategory(r.choice) && (r.confidence === null || r.confidence >= threshold);
    console.log(`[${ok ? "O" : "-"}] ${id} ${m.name} → ${r.choice ?? "?"} (${r.confidence ?? "?"})`);
    if (!ok) continue;
    rows.push([
      m.naver_brand_name,
      id,
      m.name,
      m.whole_category_name,
      m.image_url,
      m.catalog_url,
      r.choice,
      r.confidence === null ? "" : r.confidence.toFixed(2),
      r.model,
    ]);
  }

  if (rows.length === 0) die(`의류로 확정된 상품이 없습니다 (JEV 호출 ${calls}번). 파일을 쓰지 않습니다.`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, [HEADER, ...rows].map((r) => r.map(csvCell).join(",")).join("\n") + "\n", "utf8");
  console.log(`끝. ${path.relative(ROOT, out) || out} — ${rows.length}개 (JEV 호출 ${calls}번)`);
  if (rows.length < count) {
    console.warn(`경고: 목표 ${count}개 중 ${rows.length}개만 모았습니다.`);
    process.exit(1);
  }
}

main().catch((error) => die(error.message));
