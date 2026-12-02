// タミヤ スケールモデル名簿を組み立てる。build-catalog などが共通で使う。
// 出典(すべてタミヤ公式 tamiya.com):
//   data/catalog/list.json          ジャンル別の製品一覧(品番・シリーズ・名前・税込価格)
//   data/catalog/official/std.csv   全製品の状態(定番製品・生産休止製品など)
//   data/catalog/official/products/品番.html  製品ページ(シリーズ番号・英語名・発売日・使用する主なタミヤカラー)
//   取り直しは node scripts/catalog/fetch-official.mjs
// 1件の形:
//   { it: 品番, n: 製品名, en: 英語名, g: ジャンルslug, cat: シリーズ名, catId: 公式のシリーズ番号(genre_item),
//     sno: シリーズの中の番号(No.146 なら 146、なければ null), scale: "1/35" など,
//     ym: "YYYY-MM" か "YYYY"(公式ページの発売日。月が書かれていないものは年だけ) か "", day: "YYYY-MM-DD" か "",
//     dateText: 公式の書き方, price: 税込(円) か null, status: 公式の状態(定番製品・生産休止製品など) か "",
//     colors: [{ code: "XF-60", name: "ダークイエロー", group: 公式の見出し, item: 塗料の品番, note: 公式の注記 }],
//     tools: [{ name, item }](スミ入れ塗料・ウェザリングマスターなど番号のない塗料・用品) }
import { readFileSync, existsSync } from "node:fs";

const DIR = new URL("./", import.meta.url);
const PROD = new URL("./official/products/", import.meta.url);

const nfkc = (s) => s.normalize("NFKC").replace(/\s+/g, " ").trim();
const ENT = { amp: "&", nbsp: " ", lt: "<", gt: ">", quot: '"', apos: "'", times: "×", middot: "・" };
const decode = (s) => s
	.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
	.replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
	.replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
const text = (html) => nfkc(decode(html.replace(/<br\s*\/?>/gi, " ").replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<[^>]+>/g, " ")));

// ジャンル(公式の「スケールモデル」の分け方)
export const GENRES = {
	military: "ミリタリー(戦車・車両・フィギュア)",
	aircraft: "飛行機",
	ship: "艦船",
	car: "カー",
	bike: "オートバイ",
	dino: "恐竜",
	italeri: "イタレリ(タミヤ扱い)",
	special: "限定・特別企画・そのほか",
};
const GENRE_OF = { 1030: "military", 1040: "aircraft", 1050: "ship", 1010: "car", 1020: "bike", 1060: "dino", 1080: "italeri", 1077: "italeri" };
export const genreOf = (g) => GENRE_OF[g] ?? "special";

/** 公式の発売日の書き方を読む */
export function parseDate(raw) {
	const t = nfkc(raw);
	const m = t.match(/(\d{4})年(?:(\d{1,2})月)?(?:(\d{1,2})日)?/);
	if (!m) return { ym: "", day: "", dateText: t };
	const ym = m[2] ? `${m[1]}-${m[2].padStart(2, "0")}` : m[1];
	const day = m[2] && m[3] ? `${ym}-${m[3].padStart(2, "0")}` : "";
	return { ym, day, dateText: t };
}

const CODE = /\b(LP|XF|X|TS|AS|PS|LP)-(\d{1,3})\b/;

/** 製品ページを読む */
export function parseProduct(html) {
	const head = html.match(/<div class="item_title_block_">([\s\S]*?)<div class="title2_">([\s\S]*?)<\/p>([\s\S]*?)<\/div>\s*<\/div>/);
	const out = { series: "", sno: null, en: "", name: "", ...parseDate("") };
	if (head) {
		const t1 = head[1].match(/<div class="title1_">[\s\S]*?<p>([\s\S]*?)<\/p>/);
		if (t1) {
			const s = text(t1[1]);
			const no = s.match(/No\.\s?(\d+)\s*$/);
			out.series = no ? s.slice(0, no.index).trim() : s;
			out.sno = no ? Number(no[1]) : null;
		}
		out.name = text(head[1].match(/<h1>([\s\S]*?)<\/h1>/)?.[1] ?? "");
		out.en = text(head[1].match(/<\/h1>\s*<span>([\s\S]*?)<\/span>/)?.[1] ?? "");
		Object.assign(out, parseDate(text(head[2])));
	}
	// 使用する主なタミヤカラー
	const colors = [];
	const tools = [];
	const sec = html.match(/<div class="item_colors_used_">([\s\S]*?)(?:<div class="item_related_|<div class="item_[a-z_]+_">\s*<div class="title_">\s*<h2>(?!COLORS))/);
	if (sec) {
		let group = "";
		const re = /<h3>([\s\S]*?)<\/h3>|<li>([\s\S]*?)<\/li>/g;
		for (const m of sec[1].matchAll(re)) {
			if (m[1] != null) { group = text(m[1]); continue; }
			const li = m[2];
			const name = text(li.match(/<span class="ttl_">([\s\S]*?)<\/span>/)?.[1] ?? "");
			if (!name) continue;
			const item = li.match(/ITEM No\.(\w+)/)?.[1] ?? "";
			const note = text(li.match(/<\/p>\s*<span>([\s\S]*?)<\/span>/)?.[1] ?? "");
			const c = name.replace(/^(タミヤカラー|アクリルミニ|タミヤ)\s*/, "").match(CODE);
			if (c) {
				const code = `${c[1]}-${c[2]}`;
				const cname = nfkc(name.slice(name.indexOf(c[0]) + c[0].length));
				if (!colors.some((x) => x.code === code)) colors.push({ code, name: cname, group, item, note });
			} else if (!tools.some((x) => x.name === name)) tools.push({ name, item, group });
		}
	}
	return { ...out, colors, tools };
}

/** std.csv(item,status,url)→ Map(品番 → 状態) */
export function loadStatus() {
	const f = new URL("./official/std.csv", DIR);
	const map = new Map();
	if (!existsSync(f)) return map;
	for (const line of readFileSync(f, "utf8").replace(/^﻿/, "").split(/\r?\n/).slice(1)) {
		const [it, st] = line.split(",");
		if (it) map.set(it.trim(), (st ?? "").trim());
	}
	return map;
}

const scaleOf = (...ss) => {
	for (const s of ss) {
		const m = nfkc(s ?? "").match(/1\/(\d+)/);
		if (m) return `1/${m[1]}`;
	}
	return "";
};

/**
 * 公式のシリーズ番号(6桁の genre_item)。製品ページのメニューにある「genre_item=103020">1/35 ミリタリーミニチュアシリーズ」を読む。
 * 一覧ページではジャンルの番号(1030)しか出ないので、ジャンルの4桁+シリーズ名で引く。
 * 同じ名前のシリーズが別のジャンルにある(1/48 マスターワークコレクション など)ため、ジャンルの4桁も鍵に入れる。
 */
const seriesKey = (genre, label) => `${genre}|${nfkc(label).replace(/\s/g, "")}`;
function loadSeriesIds(sampleHtml) {
	const map = new Map();
	for (const m of sampleHtml.matchAll(/genre_item=(1\d{5})">([^<]+)</g)) map.set(seriesKey(m[1].slice(0, 4), decode(m[2])), Number(m[1]));
	return map;
}

let cache;
export function loadRoster() {
	if (cache) return cache;
	const listFile = new URL("./list.json", DIR);
	if (!existsSync(listFile)) return (cache = []);
	const list = JSON.parse(readFileSync(listFile, "utf8"));
	const status = loadStatus();
	let seriesIds = new Map();
	cache = list.map((l) => {
		const f = new URL(`${l.item}.html`, PROD);
		const html = existsSync(f) ? readFileSync(f, "utf8") : "";
		if (html && !seriesIds.size) seriesIds = loadSeriesIds(html);
		const p = html ? parseProduct(html) : null;
		const n = p?.name || nfkc(l.name);
		return {
			it: l.item, n, en: p?.en ?? "", g: genreOf(l.genre), cat: p?.series || l.catName,
			// 公式のシリーズ番号(6桁)。メニューに無いシリーズはジャンルの番号(4桁)のまま
			catId: seriesIds.get(seriesKey(String(l.genre), p?.series || l.catName)) ?? l.cat,
			sno: p?.sno ?? null, scale: scaleOf(n, p?.series, l.catName),
			ym: p?.ym ?? "", day: p?.day ?? "", dateText: p?.dateText ?? "",
			price: l.price, status: status.get(l.item) ?? "",
			colors: p?.colors ?? [], tools: p?.tools ?? [], page: !!p,
		};
	});
	return cache;
}
