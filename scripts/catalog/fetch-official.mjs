// タミヤ公式サイトからスケールモデルの名簿の元データを取る。1秒に1回まで。
//   1. std.csv(全製品の「定番製品/生産休止製品」など)→ data/catalog/official/std.csv
//   2. ジャンル別の製品一覧(list.html?genre_item=…)を全ページ → data/catalog/list.json(品番・シリーズ・名前・価格)
//   3. 製品ページ(products/品番/index.html)→ data/catalog/official/products/品番.html(取ってあるものは飛ばす)
// 使い方:
//   node scripts/catalog/fetch-official.mjs            # 1〜3(3はまだ無いものだけ)
//   node scripts/catalog/fetch-official.mjs --refresh  # 3も全部取り直す
//   node scripts/catalog/fetch-official.mjs --pages 35146,35394   # 指定の製品ページだけ取り直す
import { writeFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";

const BASE = "https://www.tamiya.com";
const UA = { "User-Agent": "Mozilla/5.0 (personal fan site research; 1 req/s)" };
const OFF = "data/catalog/official";
const PROD = `${OFF}/products`;
mkdirSync(PROD, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sjis = new TextDecoder("shift_jis");
const args = process.argv.slice(2);
const arg = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };

// スケールモデルのジャンル(公式の「スケールモデル」メニューと同じ)
export const GENRES = {
  1010: "カーモデル", 1020: "オートバイモデル", 1030: "ミリタリーモデル", 1040: "飛行機モデル",
  1050: "艦船モデル", 1060: "恐竜モデル", 1001: "クリックロック", 1080: "イタレリ",
  1075: "パーツパネルコレクション", 1076: "スケール限定商品", 1077: "タミヤイタレリシリーズ", 1078: "スケール特別企画",
};

async function get(url, decode = true) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { headers: UA });
      if (r.status === 404) return { status: 404, body: "" };
      const buf = await r.arrayBuffer();
      return { status: r.status, body: decode ? sjis.decode(buf) : Buffer.from(buf) };
    } catch { await sleep(3000); }
  }
  throw new Error("fetch failed " + url);
}
const clean = (s) => s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

async function fetchProduct(item) {
  const { status, body } = await get(`${BASE}/japan/products/${item}/index.html`);
  if (status === 200) writeFileSync(`${PROD}/${item}.html`, body);
  await sleep(1100);
  return status;
}

const only = arg("--pages");
if (only) {
  for (const it of only.split(",")) console.error(it, await fetchProduct(it.trim()));
  process.exit(0);
}

// 1. std.csv(UTF-8)
{
  const { body } = await get(`${BASE}/cms/japan/download/std/std.csv`, false);
  writeFileSync(`${OFF}/std.csv`, body);
  console.error("std.csv", body.length);
  await sleep(1100);
}

// 2. ジャンル別の一覧
const list = {};
for (const [g, gname] of Object.entries(GENRES)) {
  let total = 0;
  for (let page = 1; page < 200; page++) {
    const { body } = await get(`${BASE}/japan/products/list.html?field_sort=d&cmdarticlesearch=1&genre_item=${g}&absolutepage=${page}`);
    total = Number((body.match(/全([\d,]+)件/) || [, "0"])[1].replace(/,/g, ""));
    const lis = body.split(/<li>\s*<a href="https:\/\/www\.tamiya\.com\/japan\/products\//).slice(1);
    let n = 0;
    for (const li of lis) {
      const item = (li.match(/^(\w+)\//) || [])[1];
      const cat = li.match(/<span class="category_(\d+)">([^<]*)<\/span>/);
      const name = li.match(/<h3><span>ITEM [^<]*<\/span>([\s\S]*?)<\/h3>/);
      const price = li.match(/<p>([\d,]+)円<span>\(税込\)/);
      if (!item || !name) continue;
      if (!list[item]) n++;
      list[item] ??= { item, genre: Number(g), genreName: gname, cat: cat ? Number(cat[1]) : null, catName: cat ? clean(cat[2]) : "", name: clean(name[1]), price: price ? Number(price[1].replace(/,/g, "")) : null };
    }
    await sleep(1100);
    if (page * 20 >= total || !lis.length) break;
  }
  console.error(g, gname, total);
}
writeFileSync("data/catalog/list.json", JSON.stringify(Object.values(list), null, 0));
console.error("list", Object.keys(list).length);

// 3. 製品ページ
const refresh = args.includes("--refresh");
let done = 0;
for (const item of Object.keys(list)) {
  if (!refresh && existsSync(`${PROD}/${item}.html`)) continue;
  const st = await fetchProduct(item);
  if (st !== 200) console.error("product", item, st);
  if (++done % 100 === 0) console.error("products", done);
}
console.error("products fetched", done);
