// タミヤ スケールモデル名簿(data/catalog/roster.mjs)を、サイトが読む形に分けて public/catalog-data/ に書き出す。
//   index.json          更新日・件数・ジャンル・シリーズ・年ごとの件数・よく使われる色
//   series/<id>.json    シリーズの全キット(シリーズ番号順。id は sidOf())
//   year/<YYYY>.json    その年に発売のキット(公式ページの発売日の年)
//   kit/<品番>.json     1キットの詳細(使用する主なタミヤカラー・同じシリーズの前後)
//   colors.json         タミヤカラーの番号 → 名前・使っているキット・他社の対応(塗り継ぐのデータ)
//   search.json         検索用 [品番, 製品名, 英語名, 発売, ジャンル, シリーズid]
// 使い方: node scripts/build-catalog.mjs(公式ページの取り直しは scripts/catalog/fetch-official.mjs)
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { loadRoster, GENRES } from "../data/catalog/roster.mjs";

const rows = loadRoster().filter((r) => r.page);
const TODAY = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const OUT = new URL("../public/catalog-data/", import.meta.url);
rmSync(OUT, { recursive: true, force: true });
for (const d of ["series", "year", "kit"]) mkdirSync(new URL(`${d}/`, OUT), { recursive: true });

// 塗り継ぐ(paint-curation)の塗料データ。他社の対応(公式・同じ規格色・同じ名前)をキットのページに出す
const PAINTS = new URL("../../paint-curation/public/data/paints.json", import.meta.url);
const paintData = existsSync(PAINTS) ? JSON.parse(readFileSync(PAINTS, "utf8")) : { paints: [] };
const pIndex = new Map(paintData.paints.map((p) => [`${p.b}:${p.n}`, p]));
const RANK = { official: 0, standard: 1, name: 2 };
function otherBrands(code) {
	const self = pIndex.get(`tamiya:${code}`);
	if (!self) return null;
	const found = new Map();
	const add = (b, n, why) => {
		if (b === "tamiya" && n === code) return;
		const k = `${b}:${n}`;
		const prev = found.get(k);
		if (!prev || RANK[why] < RANK[prev.why]) found.set(k, { b, n, name: pIndex.get(k)?.name ?? "", why });
	};
	for (const m of self.match ?? []) add(m.b, m.n, m.why);
	for (const p of paintData.paints) for (const m of p.match ?? []) if (m.b === "tamiya" && m.n === code) add(p.b, p.n, m.why);
	return {
		name: self.name, finish: self.finish, fam: self.fam, status: self.status,
		// ブランドごとに、いちばん根拠の強いものだけ
		other: ["mrcolor", "hobby", "gaia", "tamiya"].flatMap((b) => {
			const list = [...found.values()].filter((x) => x.b === b);
			const best = Math.min(...list.map((x) => RANK[x.why]));
			return list.filter((x) => RANK[x.why] === best).slice(0, 3);
		}),
	};
}

// シリーズのid。公式の genre_item は6桁ならシリーズごとに別だが、4桁(1030など)は「ディテールアップパーツ」
// 「1/16 ビッグタンク」など別のシリーズで共通のことがあるので、名前から作った短い記号を足す
const hash = (s) => [...s].reduce((h, c) => (h * 33 + c.codePointAt(0)) >>> 0, 5381).toString(36).slice(-5);
const sidOf = (r) => (r.catId != null && r.catId >= 100000 ? String(r.catId) : `${r.catId ?? 0}-${hash((r.cat || "").replace(/\s/g, ""))}`);
for (const r of rows) r.sid = sidOf(r);

const slim = (r) => ({
	it: r.it, n: r.n, g: r.g, cat: r.cat, sid: r.sid, sno: r.sno, scale: r.scale,
	ym: r.ym, day: r.day, price: r.price, st: r.status, nc: r.colors.length,
});

// シリーズ
const seriesMap = new Map();
for (const r of rows) {
	const id = r.sid;
	if (!seriesMap.has(id)) seriesMap.set(id, []);
	seriesMap.get(id).push(r);
}
const bySno = (a, b) => (a.sno ?? 1e9) - (b.sno ?? 1e9) || a.it.localeCompare(b.it);
const series = [];
for (const [id, list] of seriesMap) {
	list.sort(bySno);
	writeFileSync(new URL(`series/${id}.json`, OUT), JSON.stringify(list.map(slim)));
	const g = Object.entries(list.reduce((m, r) => ((m[r.g] = (m[r.g] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1])[0][0];
	const years = list.map((r) => r.ym.slice(0, 4)).filter(Boolean).sort();
	series.push({
		id, label: list[0].cat || "シリーズ名なし", g, count: list.length,
		current: list.filter((r) => r.status === "定番製品").length,
		from: years[0] ?? "", to: years.at(-1) ?? "",
	});
}
const gOrder = Object.keys(GENRES);
series.sort((a, b) => gOrder.indexOf(a.g) - gOrder.indexOf(b.g) || b.count - a.count);

// 年
const yearMap = new Map();
for (const r of rows) {
	const y = r.ym.slice(0, 4);
	if (!y) continue;
	if (!yearMap.has(y)) yearMap.set(y, []);
	yearMap.get(y).push(r);
}
for (const [y, list] of yearMap) {
	list.sort((a, b) => (a.day || a.ym).localeCompare(b.day || b.ym) || a.it.localeCompare(b.it));
	writeFileSync(new URL(`year/${y}.json`, OUT), JSON.stringify(list.map(slim)));
}

// 色
const colors = new Map();
for (const r of rows) for (const c of r.colors) {
	if (!colors.has(c.code)) colors.set(c.code, { code: c.code, name: c.name, item: c.item, kits: [] });
	colors.get(c.code).kits.push(r.it);
}
const colorOut = {};
for (const c of colors.values()) colorOut[c.code] = { ...c, paint: otherBrands(c.code) };
writeFileSync(new URL("colors.json", OUT), JSON.stringify(colorOut));

// キット
for (const [, list] of seriesMap) {
	list.forEach((r, i) => {
		const near = (x) => x && { it: x.it, n: x.n, sno: x.sno };
		writeFileSync(new URL(`kit/${r.it}.json`, OUT), JSON.stringify({
			...slim(r), en: r.en, dateText: r.dateText,
			colors: r.colors.map((c) => ({ ...c, paint: colorOut[c.code]?.paint ?? null })),
			tools: r.tools.map((t) => ({ name: t.name, item: t.item })),
			prev: near(list[i - 1]), next: near(list[i + 1]),
		}));
	});
}

writeFileSync(new URL("search.json", OUT), JSON.stringify(rows.map((r) => [r.it, r.n, r.en, r.ym, r.g, r.sid])));

const genres = gOrder.map((g) => ({ slug: g, label: GENRES[g], count: rows.filter((r) => r.g === g).length })).filter((g) => g.count);
const yearList = [...yearMap].map(([y, l]) => [Number(y), l.length]).sort((a, b) => a[0] - b[0]);
const topColors = [...colors.values()].sort((a, b) => b.kits.length - a.kits.length).slice(0, 40).map((c) => [c.code, c.name, c.kits.length]);
writeFileSync(new URL("index.json", OUT), JSON.stringify({
	updated: TODAY, total: rows.length,
	current: rows.filter((r) => r.status === "定番製品").length,
	withColors: rows.filter((r) => r.colors.length).length,
	colorCount: colors.size, otherCount: Object.values(colorOut).filter((c) => c.paint?.other.some((o) => o.b !== "tamiya")).length, genres, series, years: yearList, topColors,
	paintUpdated: paintData.updated ?? "",
}));
console.log(`スケールモデル名簿: ${rows.length}件 / 定番 ${rows.filter((r) => r.status === "定番製品").length} / 色つき ${rows.filter((r) => r.colors.length).length} / 色 ${colors.size} / シリーズ ${series.length} / 年 ${yearList[0]?.[0]}〜${yearList.at(-1)?.[0]}`);
console.log(genres.map((g) => `${g.slug}:${g.count}`).join("  "));
const noDate = rows.filter((r) => !r.ym);
if (noDate.length) console.log(`発売日を読めなかったもの ${noDate.length}件: ${noDate.slice(0, 8).map((r) => `${r.it}「${r.dateText}」`).join(" ")}`);
