// 特集記事と「このサイトについて」。
// 本文の書き方: "## 見出し" は h2、"> " は引用、それ以外は段落。
//   "### 見出し" は h3、"- " で始まる行だけの段落は箇条書き。
//   [[post:slug]]          特集へのリンク(題名が入る)
//   [[/path|表示する文字]]  サイト内のページへのリンク(/kit/35146、/color/XF-60 など)
// 数字は名簿(data/catalog/roster.mjs)から計算して入れる。名簿で確かめられないことは書かない。
import { readFileSync, existsSync } from "node:fs";
import { loadRoster } from "./catalog/roster.mjs";

let keyCounter = 0;
const postLinks = [];
const key = () => `k${(keyCounter++).toString(36)}`;

function block(style, text) {
	const children = [];
	const markDefs = [];
	const re = /\[\[(?:post:([a-z0-9-]+)|(\/[^|\]]+)\|([^\]]+))\]\]/g;
	let last = 0;
	let m;
	while ((m = re.exec(text))) {
		if (m.index > last) children.push({ _type: "span", _key: key(), text: text.slice(last, m.index), marks: [] });
		const linkKey = key();
		if (m[1]) {
			markDefs.push({ _type: "link", _key: linkKey, href: `/posts/${m[1]}` });
			const span = { _type: "span", _key: key(), text: "", marks: [linkKey] };
			postLinks.push({ span, slug: m[1] });
			children.push(span);
		} else {
			markDefs.push({ _type: "link", _key: linkKey, href: m[2] });
			children.push({ _type: "span", _key: key(), text: m[3], marks: [linkKey] });
		}
		last = m.index + m[0].length;
	}
	if (last < text.length) children.push({ _type: "span", _key: key(), text: text.slice(last), marks: [] });
	return { _type: "block", _key: key(), style, markDefs, children };
}

function doc(source) {
	const content = source
		.trim()
		.split(/\n\s*\n/)
		.map((para) => para.trim())
		.flatMap((para) => {
			if (para.startsWith("### ")) return block("h3", para.slice(4));
			// "- " で始まる行の段落は箇条書き
			if (para.startsWith("- ")) return para.split(/\n/).map((line) => ({ ...block("normal", line.replace(/^- /, "")), listItem: "bullet", level: 1 }));
			if (para.startsWith("## ")) return block("h2", para.slice(3));
			if (para.startsWith("> ")) return block("blockquote", para.slice(2));
			return block("normal", para.replace(/\n/g, ""));
		});
	return { content };
}

const feature = (slug, title, excerpt, category, tags, source) => ({ slug, title, excerpt, category, tags, ...doc(source) });

// ---- 名簿から数字を出す
const rows = loadRoster().filter((r) => r.page);
const fmt = (n) => n.toLocaleString("ja-JP");
const bullets = (lines) => lines.map((l) => `- ${l}`).join("\n");
const kitLink = (r) => `[[/kit/${r.it}|${r.n.replace(/\[/g, "［").replace(/\]/g, "］")}]]`;
const colorLink = (code, name) => `[[/color/${code}|${code} ${name}]]`;

// よく使われる色
const colorCount = new Map();
for (const r of rows) for (const c of r.colors) {
	const e = colorCount.get(c.code) ?? { code: c.code, name: c.name, n: 0, byG: {} };
	e.n++;
	e.byG[r.g] = (e.byG[r.g] ?? 0) + 1;
	colorCount.set(c.code, e);
}
const withColors = rows.filter((r) => r.colors.length);
const topBy = (pred, k = 10) => [...colorCount.values()].filter(pred).sort((a, b) => b.n - a.n).slice(0, k);
const topInGenre = (g, k = 8) => [...colorCount.values()].filter((c) => c.byG[g]).sort((a, b) => b.byG[g] - a.byG[g]).slice(0, k);
const GLABEL = { military: "ミリタリー", aircraft: "飛行機", ship: "艦船", car: "カー", bike: "オートバイ" };

// 1/35 ミリタリーミニチュア
const mm = rows.filter((r) => r.catId === 103020).sort((a, b) => (a.sno ?? 1e9) - (b.sno ?? 1e9));
const mmCur = mm.filter((r) => r.status === "定番製品");
const mmDecades = new Map();
for (const r of mm) {
	if (!r.ym) continue;
	const d = `${Math.floor(Number(r.ym.slice(0, 4)) / 10) * 10}年代`;
	mmDecades.set(d, (mmDecades.get(d) ?? 0) + 1);
}
const mmNew = [...mm].filter((r) => r.day || r.ym.length === 7).sort((a, b) => (b.day || b.ym).localeCompare(a.day || a.ym)).slice(0, 8);
const ymJa = (r) => (r.day ? `${r.day.slice(0, 4)}年${Number(r.day.slice(5, 7))}月${Number(r.day.slice(8, 10))}日` : r.ym.length === 7 ? `${r.ym.slice(0, 4)}年${Number(r.ym.slice(5, 7))}月` : `${r.ym}年`);

// ドイツ戦車の3色
const GERMAN = [["XF-60", "XF-88"], ["XF-61", "XF-89"], ["XF-64", "XF-90"]];
const usesAny = (r, codes) => r.colors.some((c) => codes.includes(c.code));
const germanKits = rows.filter((r) => usesAny(r, ["XF-60", "XF-61", "XF-64", "XF-88", "XF-89", "XF-90"]));
const altNotes = new Map();
for (const r of rows) for (const c of r.colors) if (c.note && /代わりに使えます/.test(c.note)) altNotes.set(c.code, c.note);

// ---- 2026-12-02 追加分の材料
const STATUS_LABEL = { 定番製品: "定番", 生産休止製品: "生産休止" };
const statusRows = Object.entries(GLABEL).map(([g, label]) => {
	const k = rows.filter((r) => r.g === g);
	const cur = k.filter((r) => r.status === "定番製品").length;
	const stop = k.filter((r) => r.status === "生産休止製品").length;
	return { g, label, n: k.length, cur, stop, other: k.length - cur - stop, rate: Math.round((cur / k.length) * 100) };
});
const allCur = rows.filter((r) => r.status === "定番製品").length;
const allStop = rows.filter((r) => r.status === "生産休止製品").length;
const statusKinds = [...new Set(rows.map((r) => r.status).filter((s) => s && !STATUS_LABEL[s]))];

// シリーズの名簿の特集(数字はすべて名簿から)
const seriesOf = (catId) => rows.filter((r) => r.catId === catId).sort((a, b) => (a.sno ?? 1e9) - (b.sno ?? 1e9) || a.it.localeCompare(b.it));
const decadeLines = (list) => {
	const m = new Map();
	for (const r of list) if (r.ym) {
		const d = `${Math.floor(Number(r.ym.slice(0, 4)) / 10) * 10}年代`;
		m.set(d, (m.get(d) ?? 0) + 1);
	}
	return bullets([...m].sort().map(([d, n]) => `${d}:${n}点`));
};
const newest = (list, k = 8) => [...list].filter((r) => r.day || r.ym.length === 7).sort((a, b) => (b.day || b.ym).localeCompare(a.day || a.ym)).slice(0, k);
const topColorsIn = (list, k = 8) => {
	const m = new Map();
	for (const r of list) for (const c of r.colors) if (/^(X|XF)-/.test(c.code)) {
		const e = m.get(c.code) ?? { code: c.code, name: c.name, n: 0 };
		e.n++;
		m.set(c.code, e);
	}
	return [...m.values()].sort((a, b) => b.n - a.n).slice(0, k);
};
const seriesBody = (id, list, intro) => {
	const cur = list.filter((r) => r.status === "定番製品");
	const withC = list.filter((r) => r.colors.length);
	const tops = topColorsIn(list);
	return `
${intro}タミヤ公式サイトに製品ページがあるものは${list.length}点で、そのうち${cur.length}点が公式の一覧で「定番製品」になっています。全点は[[/series/${id}|シリーズの一覧]]で番号順に見られます。

## 公式ページの発売日を年代で分けると

${decadeLines(list)}

公式ページの発売日は、再販されたキットでは再販の日付になっていることがあります。この年代分けは「いま公式ページに載っている日付」で数えたものです。

## 最近の発売

${bullets(newest(list).map((r) => `${kitLink(r)}(${r.sno != null ? `No.${r.sno}、` : ""}${ymJa(r)})`))}
${tops.length && withC.length >= 5 ? `
## このシリーズでよく挙がる色(アクリル X・XF)

公式ページに「使用する主なタミヤカラー」があるのは${withC.length}点です。そのなかで多く挙がっている色です。

${bullets(tops.map((c) => `${colorLink(c.code, c.name)}:${c.n}点`))}
` : ""}
## 読み方

キットのページでは、公式の「使用する主なタミヤカラー」を並べています。名前とつやが同じ他社の色がある場合は、その番号も載せています。「使用する主なタミヤカラー」がないキットもあります。
`;
};

// 色の特集:塗り継ぐの対応表から他社の番号を引く(名前だけの一致は「名前とつやが同じ」と書いて出す)
const PAINTS = new URL("../../paint-curation/public/data/paints.json", import.meta.url);
const paintList = existsSync(PAINTS) ? JSON.parse(readFileSync(PAINTS, "utf8")).paints : [];
const BRAND = { mrcolor: "Mr.カラー", hobby: "水性ホビーカラー", gaia: "ガイアカラー", tamiya: "タミヤ" };
const WHY = { official: "公式の対応", standard: "同じ規格色", name: "名前とつやが同じ" };
function strongMatches(code) {
	const out = [];
	const self = paintList.find((p) => p.b === "tamiya" && p.n === code);
	for (const m of self?.match ?? []) if (WHY[m.why]) out.push({ b: m.b, n: m.n, why: m.why });
	for (const p of paintList) for (const m of p.match ?? []) if (m.b === "tamiya" && m.n === code && WHY[m.why]) out.push({ b: p.b, n: p.n, why: m.why });
	const seen = new Set();
	return out.filter((x) => !(x.b === "tamiya" && x.n === code) && !seen.has(`${x.b}:${x.n}`) && seen.add(`${x.b}:${x.n}`))
		.map((x) => ({ ...x, name: paintList.find((p) => p.b === x.b && p.n === x.n)?.name ?? "" }));
}
const colorBlock = (codes) => codes.map((code) => {
	const e = colorCount.get(code);
	if (!e) return "";
	const ms = strongMatches(code);
	const own = ms.filter((m) => m.b === "tamiya");
	const other = ms.filter((m) => m.b !== "tamiya");
	const lines = [
		...own.map((m) => `タミヤ ${m.n} ${m.name}(タミヤ公式の互換表)`),
		...other.map((m) => `${BRAND[m.b]} ${m.n} ${m.name}(${WHY[m.why]})`),
	];
	const note = other.length ? "" : `\n\n塗り継ぐの対応表に、この色と対応する他社の色はありません。`;
	return `### ${code} ${e.name}(${e.n}点)\n\n${lines.length ? `${bullets(lines)}${note}` : note.trim()}`;
}).filter(Boolean).join("\n\n");
const usingAny = (codes) => rows.filter((r) => r.colors.some((c) => codes.includes(c.code)));
const genreSplit = (list) => bullets(Object.entries(GLABEL).map(([g, l]) => [l, list.filter((r) => r.g === g).length]).filter(([, n]) => n).map(([l, n]) => `${l}:${n}点`));

// ---- 2026-12-02 追加分(2回目)の材料
const yearKits = (y) => rows.filter((r) => r.ym.startsWith(String(y))).sort((a, b) => (a.day || a.ym).localeCompare(b.day || b.ym) || a.it.localeCompare(b.it));
const GLABEL_ALL = { ...GLABEL, italeri: "イタレリ", special: "限定・特別企画", dino: "恐竜" };
const yearBody = (y) => {
	const list = yearKits(y);
	const byG = Object.entries(GLABEL_ALL).map(([g, l]) => [l, list.filter((r) => r.g === g)]).filter(([, l]) => l.length);
	return `
タミヤ公式の製品ページで、発売日が${y}年になっているスケールモデルは${list.length}点です(取得した日の時点${y >= new Date().getFullYear() ? "。発売予定のものを含みます" : ""})。年ごとの一覧は[[/year/${y}|${y}年に発売のキット]]でも見られます。

## ジャンル別

${bullets(byG.map(([l, k]) => `${l}:${k.length}点`))}

${byG.map(([l, k]) => `## ${l}\n\n${bullets(k.map((r) => `${kitLink(r)}(${ymJa(r)})`))}`).join("\n\n")}

## 読むときの注意

公式ページの発売日は、再販されたキットでは再販の日付になります。ここには、${y}年に再販されたキットも入っています。${y >= new Date().getFullYear() ? "発売日は延期されることがあるので、発売前のものは公式ページでも確かめてください。" : ""}
`;
};
const mmAll = seriesOf(103020);
const COUNTRY = ["ドイツ", "西ドイツ", "アメリカ", "イギリス", "ソビエト", "旧ソビエト", "ロシア", "陸上自衛隊", "日本", "フランス", "イタリア", "イスラエル", "フィンランド"];
const countryOf = (n) => {
	const t = n.replace(/^1\/35\s*/, "").replace(/^WWII\s*/, "");
	return COUNTRY.filter((c) => t.startsWith(c)).sort((a, b) => b.length - a.length)[0] ?? "";
};
const byCountry = COUNTRY.map((c) => [c, mmAll.filter((r) => countryOf(r.n) === c)]).filter(([, l]) => l.length).sort((a, b) => b[1].length - a[1].length);
const noCountry = mmAll.filter((r) => !countryOf(r.n));
const KOSHO = ["LP-12", "LP-13", "LP-14", "LP-15", "XF-75", "TS-66", "TS-99"];
const CLEAR = ["X-27", "X-26", "X-23", "X-25", "X-24", "X-22", "LP-52", "LP-53", "LP-68", "LP-69", "LP-9", "TS-74", "TS-73", "TS-72", "TS-13"];
const clearKits = usingAny(CLEAR);
const clearByGenre = (code) => {
	const e = colorCount.get(code);
	return e ? `${colorLink(code, e.name)}:${e.n}点(カー${e.byG.car ?? 0}点・オートバイ${e.byG.bike ?? 0}点)` : "";
};

// ---- 2026-12-02 追加分(3回目)の材料
const yen = (n) => `${fmt(n)}円`;
const median = (a) => {
	const s = [...a].sort((x, y) => x - y);
	return s.length ? s[Math.floor(s.length / 2)] : 0;
};
const MAIN_G = ["military", "aircraft", "ship", "car", "bike"];
const priceRows = MAIN_G.map((g) => {
	const k = rows.filter((r) => r.g === g && r.price);
	const cur = k.filter((r) => r.status === "定番製品");
	return { g, label: GLABEL[g], n: k.length, med: median(k.map((r) => r.price)), curMed: median(cur.map((r) => r.price)), min: Math.min(...k.map((r) => r.price)), max: Math.max(...k.map((r) => r.price)) };
});
const BANDS = [[0, 1999, "2,000円未満"], [2000, 2999, "2,000円台"], [3000, 4999, "3,000〜4,000円台"], [5000, 9999, "5,000〜9,000円台"], [10000, 1e9, "1万円以上"]];
const curKits = rows.filter((r) => r.status === "定番製品" && r.price && MAIN_G.includes(r.g));
const acrylicCount = (r) => r.colors.filter((c) => /^(X|XF)-/.test(c.code)).length;
const colorKits = rows.filter((r) => acrylicCount(r) > 0);
const CBANDS = [[1, 5, "1〜5色"], [6, 10, "6〜10色"], [11, 15, "11〜15色"], [16, 20, "16〜20色"], [21, 99, "21色以上"]];
const detailKits = rows.filter((r) => /ディテールアップ/.test(r.cat));
const italeri = rows.filter((r) => r.g === "italeri");
const limited = rows.filter((r) => r.cat === "スケール限定商品").sort((a, b) => a.it.localeCompare(b.it));
const countBy = (list, key) => {
	const m = new Map();
	for (const r of list) m.set(key(r), (m.get(key(r)) ?? 0) + 1);
	return [...m].sort((a, b) => b[1] - a[1]);
};

// ---- 2026-12-02 追加分(4回目)の材料
const JGSDF_COLORS = ["XF-73", "LP-26", "TS-91"];
const jgsdfKits = rows.filter((r) => /陸上自衛隊/.test(r.n)).sort((a, b) => a.it.localeCompare(b.it));
const JP_AIR = ["XF-12", "LP-32", "AS-2", "XF-13", "AS-17", "XF-14", "AS-18", "XF-70", "AS-21", "LP-33", "AS-29", "XF-71"];

// ---- 2026-12-02 追加分(5回目)の材料:色の特集をまとめて作る
const genreOfColor = (code) => {
	const e = colorCount.get(code);
	if (!e) return "";
	return Object.entries(GLABEL_ALL).map(([g, l]) => [l, e.byG[g] ?? 0]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).map(([l, n]) => `${l}${n}`).join("、");
};
const colorFeature = (slug, title, excerptLead, codes, intro) => {
	const kits = usingAny(codes);
	return feature(
		slug,
		title,
		`${excerptLead}${codes.length > 1 ? "どれか" : ""}を「使用する主なタミヤカラー」に挙げているキットは${kits.length}点です。${codes.length > 1 ? "色ごとの点数とジャンル" : "ジャンルの内訳"}、置き換えられる塗料をまとめました。`,
		"guide",
		["paint"],
		`
${intro}名簿のなかで、${codes.length > 1 ? "これらの色のどれか" : "この色"}を「使用する主なタミヤカラー」に挙げているキットは${kits.length}点でした。

## 色ごとの点数(ジャンル別)

${bullets(codes.filter((c) => colorCount.get(c)).map((c) => `${colorLink(c, colorCount.get(c).name)}:${colorCount.get(c).n}点(${genreOfColor(c)})`))}

点数は、その色を挙げているキットの数です。

## 置き換えられる塗料

姉妹サイト塗り継ぐの対応表のうち、タミヤ公式の互換表にある組み合わせと、名前とつやが同じ他社の色を載せています。他社の色はメーカー公式の対応ではないので、目安です。

${colorBlock(codes)}

## ジャンル別(どれかの色を挙げているキット)

${genreSplit(kits)}

色の番号をクリックすると、その色を挙げているキットの一覧に進めます。
`,
	);
};

// ---- 題材別の特集(スケールをまたいで比べる)。製品名で拾い、別物は not で除く
const PARTS = /エッチング(グリル|パーツ)セット|砲弾セット|キャタピラ|コーティングシート|エッチンググリル/;
const subjectFeature = (slug, title, what, re, not, tags = [], genres = null) => {
	const list = rows.filter((r) => re.test(r.n) && (!genres || genres.includes(r.g)) && !(not && not.test(r.n)) && !/ディテールアップ|カタログ/.test(r.cat) && !PARTS.test(r.n));
	const done = list.filter((r) => /完成品/.test(`${r.n}${r.cat}`));
	const kits = list.filter((r) => !done.includes(r));
	const cur = kits.filter((r) => r.status === "定番製品");
	const scales = [...new Set(kits.map((r) => r.scale || "スケールの記載なし"))].sort((a, b) => (Number(a.slice(2)) || 1e6) - (Number(b.slice(2)) || 1e6));
	const st = (r) => STATUS_LABEL[r.status] ?? (r.status || "状態の記載なし").replace(/製品$/, "");
	const line = (r) => `${kitLink(r)}(${[r.g === "italeri" ? "イタレリ製" : "", st(r), r.ym ? ymJa(r) : "", r.price ? yen(r.price) : "", r.colors.length ? `使う色の欄あり` : ""].filter(Boolean).join("、")})`;
	const cheap = [...cur].filter((r) => r.price).sort((a, b) => a.price - b.price);
	return feature(slug, `${title}:スケール別の${kits.length}点`, `タミヤの${what}のキット${kits.length}点を、スケール別に状態・発売日・価格で比べます。いま定番は${cur.length}点です。`, "guide", tags, `
タミヤ公式サイトに製品ページがある${what}のキットは${kits.length}点で、いま公式で「定番製品」になっているのは${cur.length}点です。${done.length ? `ほかに完成品が${done.length}点あります。` : ""}

${cur.length ? `## いま定番のもの

${bullets(cur.map(line))}${cheap.length > 1 ? `

定番のなかの価格は${yen(cheap[0].price)}から${yen(cheap.at(-1).price)}までです。` : ""}` : "いま定番のキットはありません。"}

${scales.map((sc) => `## ${sc}

${bullets(kits.filter((r) => (r.scale || "スケールの記載なし") === sc).map(line))}`).join(String.fromCharCode(10, 10))}

${done.length ? `## 完成品

${bullets(done.map(line))}

` : ""}## 読むときの注意

製品名で拾っています。名前に書かれていないものは入っていません。${list.some((r) => r.g === "italeri") ? "「イタレリ製」は、タミヤが扱うイタレリのキットです。" : ""}発売日は、再販されたものでは再販の日付のことがあります。価格と状態は、取得した日の公式の一覧のものです。
`);
};

// ---- 実車の年でまとめた特集。年は公式の製品ページの文章で1点ずつ確かめ、その要点だけを書く([品番, 並べる年, 公式ページにある実車の年])
const byIt = new Map(rows.map((r) => [r.it, r]));
const retroFeature = (slug, title, what, items) => {
	const list = items.map(([it, y, note]) => {
		const r = byIt.get(it);
		if (!r) throw new Error("名簿にない品番: " + it);
		return { r, y, note };
	}).sort((a, b) => a.y - b.y || a.r.it.localeCompare(b.r.it));
	const cur = list.filter((x) => x.r.status === "定番製品");
	const st = (r) => STATUS_LABEL[r.status] ?? (r.status || "状態の記載なし").replace(/製品$/, "");
	const line = ({ r, note }) => kitLink(r) + "(" + [note, st(r), r.price ? yen(r.price) : ""].filter(Boolean).join("、") + ")";
	const decades = [...new Set(list.map((x) => Math.floor(x.y / 10) * 10))];
	return feature(slug, title + ":" + list.length + "点を実車の年代順に", what + "のタミヤキット" + list.length + "点を、公式の製品ページに書かれた実車の年の順に並べました。いま定番は" + cur.length + "点です。", "guide", [], [
		what + "のタミヤキット" + list.length + "点を、実車の年の順に並べました。年は、タミヤ公式の製品ページに書かれているものです。いま公式で「定番製品」になっているのは" + cur.length + "点です。",
		cur.length ? "## いま定番のもの" : "",
		cur.length ? bullets(cur.map(line)) : "",
		...decades.flatMap((d) => ["## " + d + "年代", bullets(list.filter((x) => Math.floor(x.y / 10) * 10 === d).map(line))]),
		"## 読むときの注意",
		"公式ページに実車の年が書かれているキットから選びました。古い車でも、公式ページに年が書かれていないものは入っていません。かっこの中の年は実車の年で、キットの発売年ではありません。価格と状態は、取得した日の公式の一覧のものです。",
	].filter(Boolean).join(String.fromCharCode(10, 10)));
};

// ---- 選び方の特集。いま「定番製品」で価格が分かるものだけを、名簿にある項目(価格・スケール・製品名・使う色)で分ける。作りやすさなど名簿にないことは書かない
const ACC = /デカールセット|コーティング(シート|ブレード)|エッチング(グリル|パーツ)セット|エッチンググリル|エッチング張線|エッチングパーツ・メタル砲身|エッチングパーツセット|メタル砲身|履帯セット|砲弾セット|キャタピラ|装備品セット|小火器セット|兵装セット|迷彩デカール|アクセサリー|艦載艇セット|搭載機/;
const chAll = rows.filter((r) => r.status === "定番製品" && r.price);
const chKits = chAll.filter((r) => !/ディテールアップ|カタログ/.test(r.cat) && !ACC.test(r.n));
const FIG = /歩兵|戦車兵|人形|将校|元帥|クルー|整備兵|機関銃チーム|迫撃砲チーム|乗馬|動物セット|前線偵察|野戦伝令|オートバイ偵察|自転車行軍|機関銃手|派遣隊員|野戦指揮官|砲兵セット|工兵チーム/;
const SCENE = /土のう|ジェリカン|バリケード|(?<!ブ)レンガ|ドラムカン|テントセット|アクセサリー|装備品セット|小火器セット|動物セット|道路標識/;
const byPrice = (a, b) => a.price - b.price || a.it.localeCompare(b.it);
const chLine = (r, extra = "") => `${kitLink(r)}(${[extra, yen(r.price)].filter(Boolean).join("、")})`;
// 中央値。偶数個のときは真ん中2つの平均
const mid = (l) => { const n = l.length; return Math.round((l[(n - 1) >> 1].price + l[n >> 1].price) / 2); };
const chStat = (l) => l.length > 1 ? `${l.length}点、${l[0].price === l.at(-1).price ? yen(l[0].price) : `${yen(l[0].price)}〜${yen(l.at(-1).price)}${l.length >= 5 ? `、真ん中の値段は${yen(mid(l))}` : ""}`}` : `${l.length}点、${yen(l[0].price)}`;
// groups: [[見出し, キットの配列]]。line で1行の書き方を変えられる
const chooseFeature = (slug, title, excerpt, intro, groups, { note = "", tags = [], line = (r) => chLine(r), seeAlso = [] } = {}) => {
	const gs = groups.map(([h, l]) => [h, [...l].sort(byPrice)]).filter(([, l]) => l.length);
	const total = new Set(gs.flatMap(([, l]) => l.map((r) => r.it))).size;
	if (total < 5) throw new Error(`少なすぎる: ${slug} ${total}`);
	return feature(slug, title, excerpt.replace("{n}", total), "guide", tags, [
		intro.replace("{n}", total),
		"## まず早見表",
		bullets(gs.map(([h, l]) => `${h}:${chStat(l)}`)),
		...gs.flatMap(([h, l]) => [`## ${h}`, bullets(l.map((r) => line(r)))]),
		seeAlso.length ? "## あわせて読む" : "",
		seeAlso.length ? bullets(seeAlso.map((x) => `[[post:${x}]]`)) : "",
		"## 読むときの注意",
		`公式の一覧で「定番製品」になっていて、価格が書かれているものから選んでいます。${note}価格は取得した日の公式の一覧のもので、お店での値段や在庫とは違うことがあります。`,
	].filter(Boolean).join("\n\n"));
};
const inCat = (re) => chKits.filter((r) => re.test(r.cat));
const ch35 = inCat(/^1\/35 ミリタリーミニチュア/);
const ch48m = inCat(/^1\/48 ミリタリーミニチュア/);
const ch24 = inCat(/^1\/24 スポーツカー/).filter((r) => !/メカニック|フィギュア/.test(r.n));
const chB12 = inCat(/^1\/12 オートバイ/).filter((r) => !/ライダー/.test(r.n));
const chA48 = inCat(/^1\/48 傑作機/);
const chA72 = inCat(/^1\/72 ウォーバード/);
const chA32 = inCat(/^1\/32 エアークラフト/);
const ch700 = inCat(/^1\/700 ウォーターライン/).filter((r) => !/情景/.test(r.n));
const ch350 = inCat(/^1\/350 艦船/);
const bands = (l, ...edges) => edges.map((lo, i) => {
	const hi = edges[i + 1] ?? Infinity;
	const h = lo === 0 ? `${fmt(hi)}円未満` : hi === Infinity ? `${fmt(lo)}円以上` : `${fmt(lo)}円から${fmt(hi - 1)}円`;
	return [h, l.filter((r) => r.price >= lo && r.price < hi)];
});
const byCat = (l) => countBy(l, (r) => r.cat).map(([c]) => [c, l.filter((r) => r.cat === c)]);
const priced = (lo, hi) => chKits.filter((r) => r.price >= lo && r.price < hi);
const isVeh = (r) => !FIG.test(r.n) && !SCENE.test(r.n);
const TANKRE = /戦車|突撃砲|自走砲|駆逐|臼砲/;
const isTank = (r) => TANKRE.test(r.n) && isVeh(r) && !/対戦車砲|戦車運搬|戦車回収/.test(r.n);
// 2つ以上のスケールに定番がある題材だけを残す
const scalePairs = (subs, pools) => subs.map(([h, re, not]) => [h, pools.flat().filter((r) => re.test(r.n) && !(not && not.test(r.n)))]).filter(([, l]) => new Set(l.map((r) => r.scale)).size > 1);
// 製品名の書き出しの国名で分ける
const bareName = (r) => r.n.replace(/^1\/\d+\s*/, "").replace(/^WW(II|I)\s*/, "");
const chCountry = (l, list) => list.map(([h, re]) => [h, l.filter((r) => re.test(bareName(r)))]);
const NATION = [["ドイツ", /^ドイツ(?!連邦)/], ["ドイツ連邦軍・西ドイツ", /^(ドイツ連邦|西ドイツ)/], ["アメリカ", /^アメリカ/], ["イギリス", /^イギリス/], ["ソビエト・ロシア", /^(ソビエト|旧ソビエト|ロシア)/], ["日本・陸上自衛隊", /^(日本|陸上自衛隊)/], ["フランス", /^フランス/], ["イタリア", /^イタリア/], ["イスラエル", /^イスラエル/]];
const twoScales = (list, test) => list.flatMap(([h, ...a]) => [["1/700", ch700], ["1/350", ch350]].map(([sc, l]) => [`${h}(${sc})`, l.filter((r) => test(r, ...a))]));
const acr = (r) => new Set(r.colors.filter((c) => /^(X|XF)-/.test(c.code)).map((c) => c.code)).size;
const hasC = (r, ...cs) => r.colors.some((c) => cs.includes(c.code));
const hasTool = (r, re) => r.tools.some((t) => re.test(t.name));
const cases = [...new Set(chKits.flatMap((r) => r.tools.map((t) => t.name)).filter((n) => /ディスプレイケース/.test(n)))].sort();
const TOOLCUT = [["スミ入れ塗料", /スミ入れ/], ["ウェザリングマスター", /ウェザリング ?マスター/], ["ウェザリングスティック", /ウェザリングスティック/], ["精密ピンバイス", /ピンバイス/], ["瞬間接着剤", /瞬間接着剤/], ["多用途接着剤", /多用途接着剤/], ["コンパウンド", /コンパウンド/], ["マークフィット", /マークフィット/]];
const milPart = (re) => chAll.filter((r) => r.g === "military" && re.test(r.n) && !/砲身付き|エッチングパーツ付き/.test(r.n));

// ---- 使う色の見比べ。同じ題材のキットで、公式の「使用する主なタミヤカラー」(アクリル X・XF)の共通の色と違う色を出す
const acrylSet = (r) => new Map(r.colors.filter((c) => /^(X|XF)-/.test(c.code)).map((c) => [c.code, c.name]));
const colorSort = ([a], [b]) => a.split("-")[0].localeCompare(b.split("-")[0]) || Number(a.split("-")[1]) - Number(b.split("-")[1]);
const pickColored = (g, re, not) => rows.filter((r) => r.g === g && re.test(r.n) && !(not && not.test(r.n)) && !/ディテールアップ|カタログ/.test(r.cat) && !ACC.test(r.n) && acrylSet(r).size >= 3).sort((a, b) => a.it.localeCompare(b.it));
const colorNote = "公式ページに色の欄がないキットと、アクリルが2色以下のキットは入っていません。公式の欄は「主な」色なので、説明書ではほかの色も使うことがあります。ラッカー(LP)やスプレー(TS・AS)は数えていません。";
// 公式ページで「〜の代わりに使えます」とある色は、両方をそろえなくてよいことを添える
const altText = (codes) => { const l = [...codes].filter((c) => altNotes.has(c)).sort(); return l.length ? `公式ページの注記:${l.map((c) => `${c}は「${altNotes.get(c).replace(/^※/, "")}」`).join("、")}。` : ""; };
const compareFeature = (slug, what, g, re, not, tags = ["paint"]) => {
	const kits = pickColored(g, re, not);
	if (kits.length < 3) throw new Error(`少なすぎる: ${slug} ${kits.length}`);
	const sets = kits.map(acrylSet);
	const all = new Map(sets.flatMap((m) => [...m]));
	const cnt = (c) => sets.filter((m) => m.has(c)).length;
	const list = [...all].sort(colorSort);
	const common = list.filter(([c]) => cnt(c) === kits.length);
	const some = list.filter(([c]) => cnt(c) > 1 && cnt(c) < kits.length).sort((a, b) => cnt(b[0]) - cnt(a[0]) || colorSort(a, b));
	const one = kits.map((r, i) => [r, [...sets[i]].filter(([c]) => cnt(c) === 1).sort(colorSort)]);
	return feature(slug, `${what}で使う色を見比べる:${kits.length}点の共通の色と違う色`, `${what}のキット${kits.length}点で、公式が挙げるアクリルの色を見比べました。全部で${all.size}色、共通は${common.length}色です。`, "guide", tags, [
		`${what}のキットのうち、公式ページに「使用する主なタミヤカラー」がある${kits.length}点で、アクリル塗料(X・XF)を見比べました。全部合わせると${all.size}色で、${kits.length}点すべてに挙がっている色は${common.length}色です。`,
		"## 見比べたキットと色の数",
		bullets(kits.map((r, i) => `${kitLink(r)}:${sets[i].size}色(${STATUS_LABEL[r.status] ?? (r.status || "状態の記載なし").replace(/製品$/, "")})`)),
		"## すべてのキットに挙がっている色",
		common.length ? bullets(common.map(([c, n]) => colorLink(c, n))) : "すべてに共通する色はありませんでした。",
		some.length ? "## 2点以上に挙がっている色" : "",
		some.length ? bullets(some.map(([c, n]) => `${colorLink(c, n)}:${kits.length}点のうち${cnt(c)}点`)) : "",
		"## そのキットにだけ挙がっている色",
		bullets(one.map(([r, l]) => `${kitLink(r)}:${l.length ? l.map(([c, n]) => colorLink(c, n)).join("、") : "なし"}`)),
		altText(all.keys()) ? "## 代わりに使える色" : "",
		altText(all.keys()),
		"## 読むときの注意",
		`題材は製品名で拾っています。同じ題材でも塗装の種類が違うと、挙がる色も変わります。${colorNote}`,
	].filter(Boolean).join("\n\n"));
};
// ---- 最初にそろえる色。よく挙がる順に色を足していき、平均でキットの色の何割がそろうかを出す
const starterFeature = (slug, what, pick, tags = ["paint", "beginner"]) => {
	const kits = rows.filter((r) => !/ディテールアップ|カタログ/.test(r.cat) && !ACC.test(r.n) && pick(r) && acrylSet(r).size >= 3);
	if (kits.length < 8) throw new Error(`少なすぎる: ${slug} ${kits.length}`);
	const m = new Map();
	for (const r of kits) for (const [c, n] of acrylSet(r)) m.set(c, { c, n, k: (m.get(c)?.k ?? 0) + 1 });
	const top = [...m.values()].sort((a, b) => b.k - a.k || colorSort([a.c], [b.c]));
	const cover = (k) => {
		const s = new Set(top.slice(0, k).map((x) => x.c));
		return Math.round((kits.reduce((a, r) => {
			const q = [...acrylSet(r).keys()];
			return a + q.filter((c) => s.has(c)).length / q.length;
		}, 0) / kits.length) * 100);
	};
	const ks = [5, 10, 15, 20].filter((k) => k <= top.length);
	const avg = (kits.reduce((a, r) => a + acrylSet(r).size, 0) / kits.length).toFixed(1);
	const line = (x) => `${colorLink(x.c, x.n)}:${x.k}点(${Math.round((x.k / kits.length) * 100)}%)`;
	return feature(slug, `${what}は、どの色からそろえる?${kits.length}点を数えた順番`, `${what}のキット${kits.length}点で、公式が挙げるアクリルの色を数えました。上から10色そろえると、平均で1点の色の${cover(10)}%がそろいます。`, "guide", tags, [
		`${what}のキットのうち、公式ページに「使用する主なタミヤカラー」がある${kits.length}点で、アクリル塗料(X・XF)を数えました。1点で挙がる色は平均${avg}色、全部合わせると${top.length}色です。`,
		"## 何色そろえると、どこまで足りる?",
		bullets(ks.map((k) => `上から${k}色:平均で1点の色の${cover(k)}%がそろう`)),
		"割合は、キットごとに「挙がっている色のうち、そろえた色」を計算して平均したものです。",
		"## 最初の5色",
		bullets(top.slice(0, 5).map(line)),
		"## 次の5色",
		bullets(top.slice(5, 10).map(line)),
		top.length > 10 ? "## その次の色" : "",
		top.length > 10 ? bullets(top.slice(10, 20).map(line)) : "",
		altText(m.keys()) ? "## 代わりに使える色" : "",
		altText(m.keys()),
		"## 挙がっている色が少ないキット",
		"作りたいキットが決まっているなら、そのキットの色だけをそろえれば足ります。挙がっている色が少ない順に並べました。",
		bullets([...kits].sort((a, b) => acrylSet(a).size - acrylSet(b).size || a.it.localeCompare(b.it)).slice(0, 8).map((r) => `${kitLink(r)}:${acrylSet(r).size}色`)),
		"## 読むときの注意",
		`生産休止のキットも数えています。よく挙がる色でも、作りたいキットに要るとは限りません。${colorNote}`,
	].filter(Boolean).join("\n\n"));
};

// ---- いま持っている塗料で次に作れるキット。元のキットの色(アクリル X・XF)がどれだけ重なるかで並べる
const nextFeature = (slug, it, min = 9) => {
	const base = byIt.get(it);
	const own = acrylSet(base);
	if (own.size < min) throw new Error(`色が少ない: ${slug}`);
	const name = base.n.replace(/\s+/g, " ").replace(/\[/g, "［").replace(/\]/g, "］");
	const list = chKits.filter((r) => r.it !== it && acrylSet(r).size >= 5).map((r) => {
		const q = [...acrylSet(r)];
		const miss = q.filter(([c]) => !own.has(c)).sort(colorSort);
		return { r, n: q.length, miss, rate: (q.length - miss.length) / q.length };
	}).sort((a, b) => b.rate - a.rate || b.n - a.n || a.r.it.localeCompare(b.r.it)).slice(0, 20);
	const line = (x) => `${kitLink(x.r)}:${x.n}色のうち${x.n - x.miss.length}色が共通。${x.miss.length ? `足す色は${x.miss.map(([c, n]) => colorLink(c, n)).join("、")}` : "足す色はなし"}(${yen(x.r.price)})`;
	const groups = [["足す色がないキット", (x) => x.miss.length === 0], ["1〜2色足すキット", (x) => x.miss.length >= 1 && x.miss.length <= 2], ["3色以上足すキット", (x) => x.miss.length >= 3]].map(([h, f]) => [h, list.filter(f)]).filter(([, l]) => l.length);
	const best = list[0];
	return feature(slug, `${name}の次に作るなら?同じ塗料が使えるキット20点`, `${name}で使うアクリル${own.size}色を持っている人向けに、色の重なりが大きい定番キット20点を並べました。`, "guide", ["paint"], [
		`${kitLink(base)}の公式ページに挙がっているアクリル塗料(X・XF)は${own.size}色です。この${own.size}色を持っているとして、ほかの定番キットで使う色がどれだけそろうかを数えました。重なりの割合がいちばん大きいのは${kitLink(best.r)}で、${best.n}色のうち${best.n - best.miss.length}色が共通です。`,
		`## 元になる${own.size}色`,
		bullets([...own].sort(colorSort).map(([c, n]) => colorLink(c, n))),
		...groups.flatMap(([h, l]) => [`## ${h}`, bullets(l.map(line))]),
		"## 読むときの注意",
		`いま定番で、アクリルが5色以上挙がっているキットから、重なりの割合が大きい20点を選びました。「足す色がない」は、公式ページに挙がっているアクリルの中での話です。${colorNote.replace("と、アクリルが2色以下のキット", "")}価格は取得した日の公式の一覧のものです。`,
	].join("\n\n"));
};
// ---- 生産休止の一覧。公式ページにある発売日の年代で分ける
const discontinuedFeature = (slug, what, pick) => {
	const all = rows.filter((r) => pick(r));
	const l = all.filter((r) => r.status === "生産休止製品").sort((a, b) => a.ym.localeCompare(b.ym) || a.it.localeCompare(b.it));
	if (l.length < 8) throw new Error(`少なすぎる: ${slug} ${l.length}`);
	const cur = all.filter((r) => r.status === "定番製品").length;
	const dec = (r) => (r.ym ? `${Math.floor(Number(r.ym.slice(0, 4)) / 10) * 10}年代` : "発売日の記載なし");
	const gs = [...new Set(l.map(dec))].sort((a, b) => (a < b ? -1 : 1));
	const wc = l.filter((r) => r.colors.length).length;
	return feature(slug, `生産休止になっている${what}:${l.length}点の一覧`, `公式の一覧で「生産休止製品」になっている${what}${l.length}点を、公式ページの発売日の年代で分けました。`, "guide", [], [
		`公式サイトに製品ページがある${what}は${all.length}点です。そのうち${l.length}点が「生産休止製品」、${cur}点が「定番製品」です。${wc ? `生産休止のうち${wc}点は、使う色の欄が公式ページに残っています。` : ""}中古品や店に残った品を探すとき、品番と当時の情報を確かめるための一覧です。`,
		"## 年代ごとの点数",
		bullets(gs.map((d) => `${d}:${l.filter((r) => dec(r) === d).length}点`)),
		...gs.flatMap((d) => [`## ${d}`, bullets(l.filter((r) => dec(r) === d).map((r) => `${kitLink(r)}(品番${[r.it, r.ym ? ymJa(r) : "", r.price ? `価格欄 ${yen(r.price)}` : "", r.colors.length ? "色の欄あり" : ""].filter(Boolean).join("、")})`))]),
		"## 読むときの注意",
		"生産休止は、取得した日の公式の一覧での状態です。また作られることもあります。発売日は、再販されたキットでは再販の日付のことがあります。価格欄は公式の一覧に残っている金額で、中古品の値段ではありません。",
	].join("\n\n"));
};
// ---- 道具・仕上げ材。公式の製品ページで案内されているキットを数える
const toolFeature = (slug, what, re, excerptTail) => {
	const kits = rows.filter((r) => hasTool(r, re) && !/ディテールアップ|カタログ/.test(r.cat));
	const m = new Map();
	for (const r of kits) for (const t of r.tools) if (re.test(t.name)) m.set(t.item, { name: t.name.replace(/\s+/g, " "), item: t.item, kits: [...(m.get(t.item)?.kits ?? []), r] });
	const ts = [...m.values()].sort((a, b) => b.kits.length - a.kits.length);
	if (kits.length < 5 || ts.length < 2) throw new Error(`少なすぎる: ${slug} ${kits.length}`);
	const cur = kits.filter((r) => r.status === "定番製品");
	const gl = (l) => Object.entries(GLABEL_ALL).map(([g, x]) => [x, l.filter((r) => r.g === g).length]).filter(([, n]) => n).map(([x, n]) => `${x}${n}`).join("、");
	return feature(slug, `${what}:公式ページで案内されているキット${kits.length}点`, `公式の製品ページで${what}が案内されているキット${kits.length}点を、${excerptTail}。`, "guide", ["beginner"], [
		`タミヤ公式の製品ページには、組み立てや仕上げに使う道具が案内されているものがあります。${what}が案内されているのは${kits.length}点で、いま定番は${cur.length}点です。`,
		"## 種類ごとの点数",
		bullets(ts.map((t) => `${t.name}(品番${t.item}):${t.kits.length}点(${gl(t.kits)})`)),
		...Object.entries(GLABEL_ALL).map(([g, x]) => [x, cur.filter((r) => r.g === g)]).filter(([, l]) => l.length).flatMap(([x, l]) => [`## ${x}の定番キット`, bullets(l.map((r) => `${kitLink(r)}:${[...new Set(r.tools.filter((t) => re.test(t.name)).map((t) => t.name.replace(/\s+/g, " ")))].join("、")}`))]),
		"## 読むときの注意",
		"道具の案内がある製品ページだけを数えています。案内がないキットに使えない、という意味ではありません。1つのキットが複数の種類に入ることがあります。",
	].join("\n\n"));
};

// ---- 一緒に使う色。ある色を挙げているキットで、ほかにどのアクリル(X・XF)が挙がっているかを数える
const withFeature = (slug, code, min = 12) => {
	const kits = rows.filter((r) => acrylSet(r).has(code) && acrylSet(r).size >= 3 && !/ディテールアップ|カタログ/.test(r.cat) && !ACC.test(r.n));
	if (kits.length < min) throw new Error(`少なすぎる: ${slug} ${kits.length}`);
	const name = colorCount.get(code).name;
	const rank = (l) => {
		const m = new Map();
		for (const r of l) for (const [c, n] of acrylSet(r)) if (c !== code) m.set(c, { c, n, k: (m.get(c)?.k ?? 0) + 1 });
		return [...m.values()].sort((a, b) => b.k - a.k || colorSort([a.c], [b.c]));
	};
	const top = rank(kits).slice(0, 12);
	const gs = Object.entries(GLABEL).map(([g, x]) => [x, kits.filter((r) => r.g === g)]).filter(([, l]) => l.length >= 5);
	const cur = kits.filter((r) => r.status === "定番製品").sort((a, b) => acrylSet(a).size - acrylSet(b).size || a.it.localeCompare(b.it)).slice(0, 10);
	const pct = (k, n) => Math.round((k / n) * 100);
	return feature(slug, `${code} ${name}と一緒に使う色:キット${kits.length}点を数えた順番`, `${code} ${name}を使うキット${kits.length}点で、ほかに挙がっているアクリルの色を数えました。いちばん多いのは${top[0].c} ${top[0].n}(${pct(top[0].k, kits.length)}%)です。`, "guide", ["paint"], [
		`公式ページの「使用する主なタミヤカラー」に${colorLink(code, name)}が挙がっているキットのうち、アクリル塗料(X・XF)が3色以上のものは${kits.length}点です。その${kits.length}点で、ほかにどの色が挙がっているかを数えました。`,
		"## 一緒に挙がることが多い12色",
		bullets(top.map((x) => `${colorLink(x.c, x.n)}:${x.k}点(${pct(x.k, kits.length)}%)`)),
		...gs.flatMap(([x, l]) => [`## ${x}で多い色`, `${x}のキットは${l.length}点です。`, bullets(rank(l).slice(0, 6).map((y) => `${colorLink(y.c, y.n)}:${y.k}点(${pct(y.k, l.length)}%)`))]),
		cur.length ? `## ${code}を使う定番のキット(色の少ない順)` : "",
		cur.length ? bullets(cur.map((r) => `${kitLink(r)}:${acrylSet(r).size}色${r.price ? `(${yen(r.price)})` : ""}`)) : "",
		altText([code, ...top.map((x) => x.c)]) ? "## 代わりに使える色" : "",
		altText([code, ...top.map((x) => x.c)]),
		"## 読むときの注意",
		`一緒に挙がっている色は、混ぜて使う色とは限りません。同じキットの別の部分に使う色も数えています。生産休止のキットも入っています。${colorNote}`,
	].filter(Boolean).join("\n\n"));
};

// ---- 2点を作るときの色。2点の公式の色(アクリル X・XF)を合わせ、共通の色・片方だけの色に分ける
const pairFeature = (slug, label, a, b) => {
	const [ra, rb] = [byIt.get(a), byIt.get(b)];
	if (!ra || !rb) throw new Error(`名簿にない品番: ${slug}`);
	const [sa, sb] = [acrylSet(ra), acrylSet(rb)];
	if (sa.size < 5 || sb.size < 5) throw new Error(`色が少ない: ${slug}`);
	const both = [...sa].filter(([c]) => sb.has(c)).sort(colorSort);
	const onlyA = [...sa].filter(([c]) => !sb.has(c)).sort(colorSort);
	const onlyB = [...sb].filter(([c]) => !sa.has(c)).sort(colorSort);
	const total = both.length + onlyA.length + onlyB.length;
	const list = (l) => (l.length ? bullets(l.map(([c, n]) => colorLink(c, n))) : "ありません。");
	const info = (r, s) => `${kitLink(r)}:アクリル${s.size}色(${[STATUS_LABEL[r.status] ?? (r.status || "状態の記載なし").replace(/製品$/, ""), r.price ? yen(r.price) : ""].filter(Boolean).join("、")})`;
	const alt = altText([...sa.keys(), ...sb.keys()]);
	return feature(slug, `${label}を作るなら:2点で使う色は合わせて${total}色`, `${label}の2点で、公式が挙げるアクリルの色を合わせました。全部で${total}色、共通は${both.length}色です。`, "guide", ["paint"], [
		`この2点を作るときに使うアクリル塗料(X・XF)を、公式ページの「使用する主なタミヤカラー」から合わせました。別々に数えると${sa.size + sb.size}色ですが、${both.length}色が共通なので、合わせて${total}色です。`,
		"## 2点のキット",
		bullets([info(ra, sa), info(rb, sb)]),
		...(ra.price && rb.price && ra.status === "定番製品" && rb.status === "定番製品" ? [`キット2点の価格は、合わせて${yen(ra.price + rb.price)}です(塗料は別)。`] : []),
		`## 両方で使う${both.length}色`,
		list(both),
		`## 「${ra.n.replace(/\s+/g, " ")}」だけで使う${onlyA.length}色`,
		list(onlyA),
		`## 「${rb.n.replace(/\s+/g, " ")}」だけで使う${onlyB.length}色`,
		list(onlyB),
		alt ? "## 代わりに使える色" : "",
		alt,
		"## 読むときの注意",
		"組み合わせはこのサイトで選んだもので、公式のセットではありません。時代や場所が同じとは限りません。公式の欄は「主な」色なので、説明書ではほかの色も使うことがあります。ラッカー(LP)やスプレー(TS・AS)は数えていません。価格は取得した日の公式の一覧のものです。",
	].filter(Boolean).join("\n\n"));
};

// ---- ラッカー塗料(LP)・スプレー(TS・AS)の特集。数え方はアクリルの特集と同じ
const PAINT_KIND = { lp: ["ラッカー塗料(LP)", /^LP-/], spray: ["缶スプレー(TS・AS)", /^(TS|AS)-/] };
const kindSet = (r, kind) => new Map(r.colors.filter((c) => PAINT_KIND[kind][1].test(c.code)).map((c) => [c.code, c.name]));
const isKit = (r) => !/ディテールアップ|カタログ/.test(r.cat) && !ACC.test(r.n);
const kindNote = (kind) => `${PAINT_KIND[kind][0]}だけを数えています。公式ページに${PAINT_KIND[kind][0]}が挙がっていないキットは入っていません。公式の欄は「主な」色なので、説明書ではほかの色も使うことがあります。`;
const stText = (r) => STATUS_LABEL[r.status] ?? (r.status || "状態の記載なし").replace(/製品$/, "");
const rankKind = (l, kind, skip = "") => {
	const m = new Map();
	for (const r of l) for (const [c, n] of kindSet(r, kind)) if (c !== skip) m.set(c, { c, n, k: (m.get(c)?.k ?? 0) + 1 });
	return [...m.values()].sort((a, b) => b.k - a.k || colorSort([a.c], [b.c]));
};
// よく挙がる順
const kindStarter = (slug, what, kind, pick) => {
	const kits = rows.filter((r) => isKit(r) && pick(r) && kindSet(r, kind).size >= 1);
	if (kits.length < 8) throw new Error(`少なすぎる: ${slug} ${kits.length}`);
	const [label] = PAINT_KIND[kind];
	const top = rankKind(kits, kind);
	const line = (x) => `${colorLink(x.c, x.n)}:${x.k}点(${Math.round((x.k / kits.length) * 100)}%)`;
	const cur = kits.filter((r) => r.status === "定番製品").sort((a, b) => kindSet(b, kind).size - kindSet(a, kind).size || a.it.localeCompare(b.it)).slice(0, 15);
	return feature(slug, `${what}でよく使う${label}は?${kits.length}点を数えた順番`, `${what}のキット${kits.length}点で、公式が挙げる${label}を数えました。いちばん多いのは${top[0].c} ${top[0].n}(${top[0].k}点)です。`, "guide", ["paint"], [
		`${what}のキットのうち、公式ページの「使用する主なタミヤカラー」に${label}が挙がっているのは${kits.length}点です。挙がっている色は、全部合わせると${top.length}色です。`,
		"## 多い順の10色",
		bullets(top.slice(0, 10).map(line)),
		top.length > 10 ? "## その次の10色" : "",
		top.length > 10 ? bullets(top.slice(10, 20).map(line)) : "",
		cur.length ? `## ${label}の色が多い定番のキット` : "",
		cur.length ? bullets(cur.map((r) => `${kitLink(r)}:${kindSet(r, kind).size}色`)) : "",
		"## 読むときの注意",
		`${kindNote(kind)}生産休止のキットも数えています。`,
	].filter(Boolean).join("\n\n"));
};
// ラッカー塗料で、次に作れるキット
const lpNextFeature = (slug, it, min = 8) => {
	const base = byIt.get(it);
	const own = kindSet(base, "lp");
	if (own.size < min) throw new Error(`色が少ない: ${slug}`);
	const name = base.n.replace(/\s+/g, " ").replace(/\[/g, "［").replace(/\]/g, "］");
	const list = chKits.filter((r) => r.it !== it && kindSet(r, "lp").size >= 5).map((r) => {
		const q = [...kindSet(r, "lp")];
		const miss = q.filter(([c]) => !own.has(c)).sort(colorSort);
		return { r, n: q.length, miss, rate: (q.length - miss.length) / q.length };
	}).sort((a, b) => b.rate - a.rate || b.n - a.n || a.r.it.localeCompare(b.r.it)).slice(0, 15);
	const line = (x) => `${kitLink(x.r)}:${x.n}色のうち${x.n - x.miss.length}色が共通。${x.miss.length ? `足す色は${x.miss.map(([c, n]) => colorLink(c, n)).join("、")}` : "足す色はなし"}(${yen(x.r.price)})`;
	return feature(slug, `ラッカー塗料で${name}を作ったら:次に作れるキット15点`, `${name}で使うラッカー塗料(LP)${own.size}色を持っている人向けに、色の重なりが大きい定番キット15点を並べました。`, "guide", ["paint"], [
		`${kitLink(base)}の公式ページに挙がっているラッカー塗料(LP)は${own.size}色です。この${own.size}色を持っているとして、ほかの定番キットのLPがどれだけそろうかを数えました。`,
		`## 元になる${own.size}色`,
		bullets([...own].sort(colorSort).map(([c, n]) => colorLink(c, n))),
		"## 色の重なりが大きいキット",
		bullets(list.map(line)),
		"## 読むときの注意",
		`いま定番で、LPが5色以上挙がっているキットから選びました。${kindNote("lp")}アクリルで塗る色がほかにあることもあります。価格は取得した日の公式の一覧のものです。`,
	].join("\n\n"));
};
// LPの色と一緒に使う色
const lpWithFeature = (slug, code, min = 12) => {
	const kits = rows.filter((r) => isKit(r) && kindSet(r, "lp").has(code) && kindSet(r, "lp").size >= 3);
	if (kits.length < min) throw new Error(`少なすぎる: ${slug} ${kits.length}`);
	const name = colorCount.get(code).name;
	const pct = (k, n) => Math.round((k / n) * 100);
	const top = rankKind(kits, "lp", code).slice(0, 12);
	const gs = Object.entries(GLABEL).map(([g, x]) => [x, kits.filter((r) => r.g === g)]).filter(([, l]) => l.length >= 5);
	const cur = kits.filter((r) => r.status === "定番製品").sort((a, b) => kindSet(a, "lp").size - kindSet(b, "lp").size || a.it.localeCompare(b.it)).slice(0, 10);
	return feature(slug, `${code} ${name}と一緒に使うラッカー塗料:キット${kits.length}点を数えた順番`, `${code} ${name}を使うキット${kits.length}点で、ほかに挙がっているラッカー塗料を数えました。いちばん多いのは${top[0].c} ${top[0].n}(${pct(top[0].k, kits.length)}%)です。`, "guide", ["paint"], [
		`公式ページの「使用する主なタミヤカラー」に${colorLink(code, name)}が挙がっているキットのうち、ラッカー塗料(LP)が3色以上のものは${kits.length}点です。その${kits.length}点で、ほかにどのLPが挙がっているかを数えました。`,
		"## 一緒に挙がることが多い色",
		bullets(top.map((x) => `${colorLink(x.c, x.n)}:${x.k}点(${pct(x.k, kits.length)}%)`)),
		...gs.flatMap(([x, l]) => [`## ${x}で多い色`, `${x}のキットは${l.length}点です。`, bullets(rankKind(l, "lp", code).slice(0, 6).map((y) => `${colorLink(y.c, y.n)}:${y.k}点(${pct(y.k, l.length)}%)`))]),
		cur.length ? `## ${code}を使う定番のキット(LPの色が少ない順)` : "",
		cur.length ? bullets(cur.map((r) => `${kitLink(r)}:LP${kindSet(r, "lp").size}色${r.price ? `(${yen(r.price)})` : ""}`)) : "",
		"## 読むときの注意",
		`混ぜて使う色とは限りません。同じキットの別の部分に使う色も数えています。生産休止のキットも入っています。${kindNote("lp")}`,
	].filter(Boolean).join("\n\n"));
};
// 国別の名簿
const countryFeature = (slug, title, catId, re) => {
	const l = rows.filter((r) => r.catId === catId && re.test(bareName(r)) && isKit(r));
	if (l.length < 5) throw new Error(`少なすぎる: ${slug} ${l.length}`);
	const cur = l.filter((r) => r.status === "定番製品").sort((a, b) => a.it.localeCompare(b.it));
	const rest = l.filter((r) => r.status !== "定番製品").sort((a, b) => a.it.localeCompare(b.it));
	const p = cur.filter((r) => r.price).sort((a, b) => a.price - b.price);
	const line = (r) => `${kitLink(r)}(${[r.status === "定番製品" ? "" : stText(r), r.ym ? ymJa(r) : "", r.price ? yen(r.price) : "", r.colors.length ? "使う色の欄あり" : ""].filter(Boolean).join("、")})`;
	return feature(slug, `${title}:全${l.length}点の一覧`, `${title}${l.length}点を、いま定番のものとそうでないものに分けました。定番は${cur.length}点です。`, "guide", [], [
		`タミヤ公式サイトに製品ページがある${title}は${l.length}点です。いま「定番製品」になっているのは${cur.length}点です。${p.length > 1 ? `定番の価格は${yen(p[0].price)}から${yen(p.at(-1).price)}までです。` : ""}`,
		cur.length ? `## いま定番の${cur.length}点` : "",
		cur.length ? bullets(cur.map(line)) : "",
		rest.length ? `## 定番ではない${rest.length}点` : "",
		rest.length ? bullets(rest.map(line)) : "",
		"## 読むときの注意",
		"製品名の書き出しの国名で分けています。国名から始まらない製品名のキットは入っていません。別売りの部品やアクセサリーは外しました。発売日は、再販されたものでは再販の日付のことがあります。価格と状態は、取得した日の公式の一覧のものです。",
	].filter(Boolean).join("\n\n"));
};
// よく挙がる10色だけで、どのキットまで作れるか
const basicFeature = (slug, what, pick) => {
	const kits = rows.filter((r) => isKit(r) && pick(r) && acrylSet(r).size >= 3);
	const m = new Map();
	for (const r of kits) for (const [c, n] of acrylSet(r)) m.set(c, { c, n, k: (m.get(c)?.k ?? 0) + 1 });
	const top = [...m.values()].sort((a, b) => b.k - a.k || colorSort([a.c], [b.c])).slice(0, 10);
	const own = new Set(top.map((x) => x.c));
	const cur = kits.filter((r) => r.status === "定番製品" && r.price).map((r) => ({ r, n: acrylSet(r).size, miss: [...acrylSet(r)].filter(([c]) => !own.has(c)).sort(colorSort) }))
		.sort((a, b) => a.miss.length - b.miss.length || b.n - a.n || a.r.it.localeCompare(b.r.it));
	if (cur.length < 8) throw new Error(`少なすぎる: ${slug} ${cur.length}`);
	const line = (x) => `${kitLink(x.r)}:${x.n}色のうち${x.n - x.miss.length}色がある。${x.miss.length ? `足す色は${x.miss.map(([c, n]) => colorLink(c, n)).join("、")}` : "足す色はなし"}(${yen(x.r.price)})`;
	const ok = cur.filter((x) => !x.miss.length).length;
	return feature(slug, `${what}:よく使う10色でどこまで作れる?`, `${what}でよく挙がるアクリル10色を持っているとき、定番キット${cur.length}点で足りない色を調べました。足す色がないのは${ok}点です。`, "guide", ["paint", "beginner"], [
		`${what}のキット${kits.length}点で、公式ページに多く挙がっているアクリル塗料(X・XF)の10色を選びました。この10色を持っているとして、いま定番のキット${cur.length}点で足りない色を調べました。足す色がないのは${ok}点です。`,
		"## よく使う10色",
		bullets(top.map((x) => `${colorLink(x.c, x.n)}:${x.k}点`)),
		"## 足す色が少ない順のキット",
		bullets(cur.slice(0, 25).map(line)),
		cur.length > 25 ? `足す色が少ない順に25点まで載せています。` : "",
		altText(m.keys()) ? "## 代わりに使える色" : "",
		altText(m.keys()),
		"## 読むときの注意",
		`「足す色はなし」は、公式ページに挙がっているアクリルの中での話です。10色は生産休止のキットも含めて数えました。${colorNote}価格は取得した日の公式の一覧のものです。`,
	].filter(Boolean).join("\n\n"));
};

// ---- 缶スプレー1色ごと。その色を挙げているキットの内訳と、一緒に挙がるスプレー
const sprayFeature = (slug, code, min = 10) => {
	const kits = rows.filter((r) => isKit(r) && kindSet(r, "spray").has(code));
	if (kits.length < min) throw new Error(`少なすぎる: ${slug} ${kits.length}`);
	const name = colorCount.get(code).name;
	const cur = kits.filter((r) => r.status === "定番製品");
	const top = rankKind(kits, "spray", code).filter((x) => x.k >= 2).slice(0, 8);
	const ac = new Map();
	for (const r of kits) for (const [c, n] of acrylSet(r)) ac.set(c, { c, n, k: (ac.get(c)?.k ?? 0) + 1 });
	const acTop = [...ac.values()].sort((a, b) => b.k - a.k || colorSort([a.c], [b.c])).slice(0, 8);
	const gs = Object.entries(GLABEL_ALL).map(([g, x]) => [x, kits.filter((r) => r.g === g).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
	const line = (r) => `${kitLink(r)}(${[r.price ? yen(r.price) : "", `スプレー${kindSet(r, "spray").size}色`].filter(Boolean).join("、")})`;
	return feature(slug, `${code} ${name}(缶スプレー)を使うキット${kits.length}点と、一緒に使う色`, `缶スプレーの${code} ${name}を挙げているキットは${kits.length}点で、いま定番は${cur.length}点です。一緒に挙がる色も数えました。`, "guide", ["paint"], [
		`公式ページの「使用する主なタミヤカラー」に、缶スプレーの${colorLink(code, name)}が挙がっているキットは${kits.length}点です。ジャンル別では${gs.map(([x, n]) => `${x}${n}点`).join("、")}です。`,
		top.length ? "## 一緒に挙がることが多いスプレー" : "",
		top.length ? bullets(top.map((x) => `${colorLink(x.c, x.n)}:${x.k}点`)) : "",
		acTop.length ? "## 同じキットで多いアクリル塗料" : "",
		acTop.length ? bullets(acTop.map((x) => `${colorLink(x.c, x.n)}:${x.k}点`)) : "",
		...Object.entries(GLABEL_ALL).map(([g, x]) => [x, cur.filter((r) => r.g === g)]).filter(([, l]) => l.length).flatMap(([x, l]) => [`## ${x}の定番キット(${l.length}点)`, bullets(l.map(line))]),
		"## 読むときの注意",
		"1つのキットに複数のスプレーが挙がっているときは、選べる塗装の色が並んでいることもあります。全部を使うとは限りません。公式の欄は「主な」色です。点数には生産休止のキットも入っています。",
	].filter(Boolean).join("\n\n"));
};
// まだ名簿の記事がないシリーズ
const shelfFeature = (slug, title, pick, note = "") => {
	const l = rows.filter(pick).sort((a, b) => a.it.localeCompare(b.it));
	if (l.length < 4) throw new Error(`少なすぎる: ${slug} ${l.length}`);
	const cur = l.filter((r) => r.status === "定番製品").length;
	const p = l.filter((r) => r.price).sort((a, b) => a.price - b.price);
	const gs = [...new Set(l.map(stText))];
	return feature(slug, `${title}の一覧:全${l.length}点`, `${title}${l.length}点を、公式の状態ごとに並べました。いま定番は${cur}点です。`, "guide", [], [
		`タミヤ公式サイトに製品ページがある${title}は${l.length}点です。いま「定番製品」になっているのは${cur}点です。${p.length > 1 ? `価格欄の金額は${yen(p[0].price)}から${yen(p.at(-1).price)}までです。` : ""}`,
		...gs.flatMap((s) => [`## ${s}(${l.filter((r) => stText(r) === s).length}点)`, bullets(l.filter((r) => stText(r) === s).map((r) => `${kitLink(r)}(品番${[r.it, r.ym ? ymJa(r) : "", r.price ? yen(r.price) : "", r.colors.length ? "使う色の欄あり" : ""].filter(Boolean).join("、")})`))]),
		"## 読むときの注意",
		`${note}発売日は、再販されたものでは再販の日付のことがあります。価格と状態は、取得した日の公式の一覧のものです。生産休止の価格は公式に残っている金額で、中古品の値段ではありません。`,
	].join("\n\n"));
};

// 缶スプレーで、次にそろうキット
const sprayNextFeature = (slug, it, min = 4) => {
	const base = byIt.get(it);
	const own = kindSet(base, "spray");
	if (own.size < min) throw new Error(`色が少ない: ${slug}`);
	const name = base.n.replace(/\s+/g, " ").replace(/\[/g, "［").replace(/\]/g, "］");
	const list = chKits.filter((r) => r.it !== it && kindSet(r, "spray").size >= 3).map((r) => {
		const q = [...kindSet(r, "spray")];
		const miss = q.filter(([c]) => !own.has(c)).sort(colorSort);
		return { r, n: q.length, miss, rate: (q.length - miss.length) / q.length };
	}).filter((x) => x.miss.length < x.n).sort((a, b) => b.rate - a.rate || b.n - a.n || a.r.it.localeCompare(b.r.it)).slice(0, 15);
	if (list.length < 5) throw new Error(`候補が少ない: ${slug} ${list.length}`);
	const line = (x) => `${kitLink(x.r)}:${x.n}色のうち${x.n - x.miss.length}色が共通。${x.miss.length ? `足す色は${x.miss.map(([c, n]) => colorLink(c, n)).join("、")}` : "足す色はなし"}(${yen(x.r.price)})`;
	return feature(slug, `缶スプレーで${name}を作ったら:同じスプレーが使えるキット${list.length}点`, `${name}で使う缶スプレー(TS・AS)${own.size}本を持っている人向けに、同じスプレーが多く挙がっている定番キット${list.length}点を並べました。`, "guide", ["paint"], [
		`${kitLink(base)}の公式ページに挙がっている缶スプレー(TS・AS)は${own.size}色です。この${own.size}色を持っているとして、ほかの定番キットのスプレーがどれだけそろうかを数えました。`,
		`## 元になる${own.size}色`,
		bullets([...own].sort(colorSort).map(([c, n]) => colorLink(c, n))),
		"## 同じスプレーが多いキット",
		bullets(list.map(line)),
		"## 読むときの注意",
		`いま定番で、缶スプレーが3色以上挙がっているキットから選びました。1色も重ならないキットは外しています。1つのキットに複数のスプレーが挙がっているときは、選べる塗装の色が並んでいることもあり、全部を使うとは限りません。${kindNote("spray")}価格は取得した日の公式の一覧のものです。`,
	].join("\n\n"));
};

// ある期間に発売のキットを、年ごとに並べる
const decadeFeature = (slug, title, pick, y0, y1, intro = "") => {
	const l = rows.filter((r) => r.ym && +r.ym.slice(0, 4) >= y0 && +r.ym.slice(0, 4) <= y1 && pick(r)).sort((a, b) => (a.day || a.ym).localeCompare(b.day || b.ym) || a.it.localeCompare(b.it));
	if (l.length < 7) throw new Error(`少なすぎる: ${slug} ${l.length}`);
	const span = y1 - y0 === 9 && y0 % 10 === 0 ? `${y0}年代` : `${y0}〜${y1}年`;
	const cur = l.filter((r) => r.status === "定番製品").length;
	const ys = [...new Set(l.map((r) => r.ym.slice(0, 4)))];
	const gs = Object.entries(GLABEL_ALL).map(([g, x]) => [x, l.filter((r) => r.g === g).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
	const line = (r) => `${kitLink(r)}(${[ymJa(r), stText(r), r.price ? yen(r.price) : ""].filter(Boolean).join("、")})`;
	const unit = /完成品|限定/.test(title) ? "製品" : "キット";
	return feature(slug, `${title}:${span}に発売の${unit}${l.length}点`, `タミヤ公式の製品ページで発売日が${span}になっている${title}${l.length}点を、年ごとに並べました。いま定番は${cur}点です。`, "history", [], [
		`${intro}タミヤ公式の製品ページで、発売日が${span}になっている${title}は${l.length}点です。いま「定番製品」になっているのは${cur}点です。${gs.length > 1 ? `ジャンル別では${gs.map(([x, n]) => `${x}${n}点`).join("、")}です。` : ""}`,
		"## 年ごとの点数",
		bullets(ys.map((y) => `[[/year/${y}|${y}年]]:${l.filter((r) => r.ym.startsWith(y)).length}点`)),
		...ys.flatMap((y) => [`## ${y}年(${l.filter((r) => r.ym.startsWith(y)).length}点)`, bullets(l.filter((r) => r.ym.startsWith(y)).map(line))]),
		"## 読むときの注意",
		"公式ページの発売日は、再販されたキットでは再販の日付になります。初めて発売された年とは違うことがあります。価格と状態は、取得した日の公式の一覧のものです。生産休止の価格は公式に残っている金額で、中古品の値段ではありません。",
	].join(String.fromCharCode(10, 10)));
};

export const features = [
	feature(
		"most-used-colors",
		"よく使われるタミヤカラー:公式の「使用する主な色」を数えてみた",
		`タミヤ公式の製品ページに「使用する主なタミヤカラー」が載っているキット${fmt(withColors.length)}点を集計。全体とジャンル別に、よく挙がる色を並べました。`,
		"guide",
		["paint", "beginner"],
		`
タミヤ公式の製品ページには、「使用する主なタミヤカラー」の欄があるキットがあります。当サイトの名簿${fmt(rows.length)}点のうち、この欄があるキットは${fmt(withColors.length)}点、挙がっている色は${fmt(colorCount.size)}種類でした。どの色が多くのキットで挙がっているかを数えました。

## 全体で多い色(アクリル X・XF)

${bullets(topBy((c) => /^(X|XF)-/.test(c.code), 12).map((c) => `${colorLink(c.code, c.name)}:${fmt(c.n)}点`))}

つや消しの黒やシルバーのように、ジャンルを問わず挙がる色が上に来ました。

${Object.entries(GLABEL).map(([g, label]) => {
	const list = topInGenre(g).filter((c) => /^(X|XF)-/.test(c.code)).slice(0, 6);
	return list.length ? `## ${label}で多い色\n\n${bullets(list.map((c) => `${colorLink(c.code, c.name)}:${fmt(c.byG[g])}点`))}` : "";
}).filter(Boolean).join("\n\n")}

## 数え方

同じキットの欄に、同じ色がラッカー(LP)・アクリル(XF)・スプレー(TS)と種類違いで並んでいることがあります。ここでは番号ごとに数えているので、たとえばLP-55とXF-88は別の色として数えています。色の番号のページ([[/color|色の番号から探す]])では、その色を挙げているキットの一覧を見られます。
`,
	),
	feature(
		"military-miniature-35",
		"1/35 ミリタリーミニチュアシリーズの名簿:全" + mm.length + "点を番号順に",
		`タミヤ 1/35 ミリタリーミニチュアシリーズのうち、公式サイトに製品ページがある${mm.length}点の内訳。いま定番として作られているのは${mmCur.length}点です。`,
		"history",
		["military"],
		`
タミヤの1/35 ミリタリーミニチュアシリーズ(MM)は、戦車・車両・フィギュアをそろえたシリーズです。タミヤ公式サイトで製品ページがあるものは${mm.length}点で、そのうち${mmCur.length}点が公式の一覧で「定番製品」になっています。全点は[[/series/103020|1/35 ミリタリーミニチュアシリーズの一覧]]で番号順に見られます。

## 公式ページの発売日を年代で分けると

${bullets([...mmDecades].sort().map(([d, n]) => `${d}:${n}点`))}

公式ページの発売日は、再販されたキットでは再販の日付になっていることがあります。たとえばシリーズはタミヤ公式の案内では1968年に始まっていますが、No.1「1/35 ドイツ戦車兵セット」の製品ページの日付は${ymJa(mm.find((r) => r.sno === 1) ?? { ym: "", day: "" })}です。そのため、この年代分けは「いま公式ページに載っている日付」で数えたものです。

## 最近の発売

${bullets(mmNew.map((r) => `${kitLink(r)}(No.${r.sno ?? "—"}、${ymJa(r)})`))}

## 読み方

キットのページでは、公式の「使用する主なタミヤカラー」を並べています。名前とつやが同じ他社の色がある場合は、その番号も載せています。
`,
	),
	feature(
		"german-tank-colors",
		"ドイツ戦車の3色:ダークイエロー・ダークグリーン・レッドブラウンを使うキット",
		`XF-60・XF-61・XF-64と、その代わりに使えるとタミヤが案内しているXF-88・XF-89・XF-90。この6色のどれかを挙げているキットは${germanKits.length}点です。`,
		"guide",
		["paint", "military"],
		`
第二次大戦のドイツ戦車の迷彩でよく使われるのが、ダークイエロー・ダークグリーン・レッドブラウンの3色です。タミヤカラーには、以前からある色と、名前に「2(ドイツ陸軍)」がつく色があります。

## 公式の案内

${bullets(GERMAN.map(([a, b]) => {
	const ca = colorCount.get(a);
	const cb = colorCount.get(b);
	const note = altNotes.get(b);
	return `${ca ? colorLink(a, ca.name) : a}(${fmt(ca?.n ?? 0)}点)と ${cb ? colorLink(b, cb.name) : b}(${fmt(cb?.n ?? 0)}点)${note ? `:${b}は公式ページに「${note.replace(/^※/, "")}」と書かれています` : ""}`;
}))}

点数は、その色を「使用する主なタミヤカラー」に挙げているキットの数です。

## 6色のどれかを使うキット(ジャンル別)

${bullets(Object.entries(GLABEL).map(([g, label]) => [label, germanKits.filter((r) => r.g === g).length]).filter(([, n]) => n).map(([l, n]) => `${l}:${n}点`))}

## 他社の塗料に置き換えるなら

名前とつやが同じ他社の色がある場合だけ、色のページに番号を載せています。メーカー公式の対応ではないので、目安です。
`,
	),
	feature(
		"current-or-discontinued",
		"いま作られているキットはどれだけ?「定番」と「生産休止」をジャンル別に数えた",
		`タミヤ公式の製品の状態の一覧で、名簿${fmt(rows.length)}点のうち「定番製品」は${fmt(allCur)}点、「生産休止製品」は${fmt(allStop)}点。ジャンルごとの割合を並べました。`,
		"guide",
		["beginner"],
		`
タミヤは公式サイトで、製品ごとの状態を「定番製品」「生産休止製品」などに分けて公開しています。当サイトの名簿${fmt(rows.length)}点をこの状態で数えると、「定番製品」が${fmt(allCur)}点、「生産休止製品」が${fmt(allStop)}点でした。

## ジャンル別

${bullets(statusRows.map((s) => `${s.label}:${s.n}点のうち定番${s.cur}点(${s.rate}%)、生産休止${s.stop}点${s.other ? `、そのほか${s.other}点` : ""}`))}

${[...statusRows].sort((a, b) => b.rate - a.rate)[0].label}は定番の割合がいちばん高く、${statusRows.filter((s) => s.stop > s.cur).map((s) => s.label).join("・")}は生産休止のほうが多くなっています。

${statusKinds.length ? `## そのほかの状態

定番・生産休止のほかに、公式の一覧には次の状態があります。${statusKinds.join("、")}。` : ""}

## 読むときの注意

- 「生産休止製品」は、タミヤの公式の状態の表記です。お店の在庫や中古の流通とは別です
- 生産休止のキットが、のちに再販されることがあります。そのときは公式ページの発売日が再販の日付に変わります
- 状態は取得した日の時点のものです。キットのページの「状態(公式)」の欄で、キットごとに確かめられます

シリーズごとの定番の数は、[[/series|シリーズ一覧]]の「( )の中の数字」で見られます。シリーズのページでは「定番だけ」に絞り込めます。
`,
	),
	feature(
		"military-miniature-48",
		`1/48 ミリタリーミニチュアシリーズの名簿:全${seriesOf(103040).length}点を番号順に`,
		`タミヤ 1/48 ミリタリーミニチュアシリーズのうち、公式サイトに製品ページがある${seriesOf(103040).length}点の内訳と、よく挙がる色。`,
		"history",
		["military"],
		seriesBody(103040, seriesOf(103040), "タミヤの1/48 ミリタリーミニチュアシリーズは、戦車や車両を1/35より小さい1/48で作るシリーズです。"),
	),
	feature(
		"sports-car-24",
		`1/24 スポーツカーシリーズの名簿:全${seriesOf(101050).length}点を番号順に`,
		`タミヤ 1/24 スポーツカーシリーズのうち、公式サイトに製品ページがある${seriesOf(101050).length}点の内訳と、よく挙がる色。`,
		"history",
		[],
		seriesBody(101050, seriesOf(101050), "タミヤの1/24 スポーツカーシリーズは、国産車や外国車の市販車・レースカーを1/24で作るシリーズです。"),
	),
	feature(
		"aircraft-48",
		`1/48 傑作機シリーズの名簿:全${seriesOf(104030).length}点を番号順に`,
		`タミヤ 1/48 傑作機シリーズのうち、公式サイトに製品ページがある${seriesOf(104030).length}点の内訳と、よく挙がる色。`,
		"history",
		[],
		seriesBody(104030, seriesOf(104030), "タミヤの1/48 傑作機シリーズは、飛行機を1/48で作るシリーズです。"),
	),
	feature(
		"waterline-700",
		`1/700 ウォーターラインシリーズの名簿:全${seriesOf(105030).length}点を番号順に`,
		`タミヤ 1/700 ウォーターラインシリーズのうち、公式サイトに製品ページがある${seriesOf(105030).length}点の内訳。そのうち${seriesOf(105030).filter((r) => r.status === "定番製品").length}点が定番です。`,
		"history",
		[],
		seriesBody(105030, seriesOf(105030), "タミヤの1/700 ウォーターラインシリーズは、艦船を1/700で、喫水線から上だけを作るシリーズです。"),
	),
	feature(
		"nato-colors",
		"NATOグリーン・ブラウン・ブラック:NATOの色を使うキットと、塗料の置き換え",
		`タミヤカラーの「NATO」の名前がつく色を挙げているキットは${usingAny(["XF-67", "XF-68", "XF-69", "LP-58", "LP-59", "LP-60", "TS-61", "TS-62", "TS-63"]).length}点。色ごとの点数と、タミヤ公式の互換表にある置き換えをまとめました。`,
		"guide",
		["paint", "military"],
		`
タミヤカラーには、名前に「NATO」がつく色があります。アクリルのXF-67 NATOグリーン、XF-68 NATOブラウン、XF-69 NATOブラックなどです。名簿のなかで、NATOの名前がつく色を「使用する主なタミヤカラー」に挙げているキットは${usingAny(["XF-67", "XF-68", "XF-69", "LP-58", "LP-59", "LP-60", "TS-61", "TS-62", "TS-63"]).length}点でした。

## 色ごとの点数と、置き換えられる塗料

点数はその色を挙げているキットの数です。置き換えは、姉妹サイト塗り継ぐの対応表のうち、タミヤ公式の互換表にある組み合わせと、名前とつやが同じ他社の色を載せています。他社の色はメーカー公式の対応ではないので、目安です。

${colorBlock(["XF-67", "XF-68", "XF-69", "LP-58", "LP-59", "LP-60", "TS-61", "TS-62", "TS-63"])}

## ジャンル別

${genreSplit(usingAny(["XF-67", "XF-68", "XF-69", "LP-58", "LP-59", "LP-60", "TS-61", "TS-62", "TS-63"]))}

色の番号をクリックすると、その色を挙げているキットの一覧に進めます。
`,
	),
	feature(
		"olive-drab-german-grey",
		"オリーブドラブとジャーマングレイ:よく挙がる2つの車体色",
		`XF-62 オリーブドラブは${colorCount.get("XF-62")?.n ?? 0}点、XF-63 ジャーマングレイは${colorCount.get("XF-63")?.n ?? 0}点のキットで「使用する主なタミヤカラー」に挙がっています。アクリル・ラッカー・スプレーの同じ名前の色の、タミヤ公式の互換表もまとめました。`,
		"guide",
		["paint", "military"],
		`
ミリタリーのキットで多く挙がる色に、オリーブドラブとジャーマングレイがあります。タミヤカラーでは、アクリル(XF)・ラッカー(LP)・スプレー(TS)のそれぞれに、同じ名前の色があります。

## オリーブドラブ

${colorBlock(["XF-62", "LP-28", "TS-5", "TS-28"])}

## ジャーマングレイ

${colorBlock(["XF-63", "LP-27", "TS-4"])}

点数は、その色を「使用する主なタミヤカラー」に挙げているキットの数です。置き換えは、塗り継ぐの対応表のうち、タミヤ公式の互換表にある組み合わせと、名前とつやが同じ他社の色です。他社の色はメーカー公式の対応ではないので、目安です。

## ジャンル別

### オリーブドラブ(4色のどれか)

${genreSplit(usingAny(["XF-62", "LP-28", "TS-5", "TS-28"]))}

### ジャーマングレイ(3色のどれか)

${genreSplit(usingAny(["XF-63", "LP-27", "TS-4"]))}
`,
	),
	feature(
		"new-kits-2026",
		`2026年に発売のタミヤ スケールモデル(${yearKits(2026).length}点)`,
		`タミヤ公式の製品ページで発売日が2026年のスケールモデル${yearKits(2026).length}点を、ジャンル別・発売日順に並べました。再販も含みます。`,
		"history",
		[],
		yearBody(2026),
	),
	feature(
		"new-kits-2025",
		`2025年に発売のタミヤ スケールモデル(${yearKits(2025).length}点)`,
		`タミヤ公式の製品ページで発売日が2025年のスケールモデル${yearKits(2025).length}点を、ジャンル別・発売日順に並べました。再販も含みます。`,
		"history",
		[],
		yearBody(2025),
	),
	feature(
		"warbird-72",
		`1/72 ウォーバードコレクションの名簿:全${seriesOf(104080).length}点を番号順に`,
		`タミヤ 1/72 ウォーバードコレクションのうち、公式サイトに製品ページがある${seriesOf(104080).length}点の内訳。`,
		"history",
		[],
		seriesBody(104080, seriesOf(104080), "タミヤの1/72 ウォーバードコレクションは、飛行機を1/72で作るシリーズです。"),
	),
	feature(
		"motorcycle-12",
		`1/12 オートバイシリーズの名簿:全${seriesOf(102030).length}点を番号順に`,
		`タミヤ 1/12 オートバイシリーズのうち、公式サイトに製品ページがある${seriesOf(102030).length}点の内訳と、よく挙がる色。`,
		"history",
		[],
		seriesBody(102030, seriesOf(102030), "タミヤの1/12 オートバイシリーズは、市販車やレース車両のオートバイを1/12で作るシリーズです。"),
	),
	feature(
		"ship-350",
		`1/350 艦船シリーズの名簿:全${seriesOf(105010).length}点を番号順に`,
		`タミヤ 1/350 艦船シリーズのうち、公式サイトに製品ページがある${seriesOf(105010).length}点の内訳。`,
		"history",
		[],
		seriesBody(105010, seriesOf(105010), "タミヤの1/350 艦船シリーズは、艦船を1/350で作るシリーズです。"),
	),
	feature(
		"military-miniature-35-countries",
		"1/35 ミリタリーミニチュアを国で分けると:製品名の書き出しで数えた",
		`1/35 ミリタリーミニチュアシリーズ${mmAll.length}点を、製品名の最初に書かれた国名で分けました。いちばん多いのは${byCountry[0][0]}の${byCountry[0][1].length}点です。`,
		"history",
		["military"],
		`
タミヤの1/35 ミリタリーミニチュアシリーズは、製品名の多くが「1/35 ドイツ重戦車 タイガーI 後期生産型」のように国名から始まります。公式サイトに製品ページがある${mmAll.length}点を、製品名の最初に書かれた国名で数えました。

## 国名ごとの点数

${bullets(byCountry.map(([c, l]) => `${c}:${l.length}点(うち定番${l.filter((r) => r.status === "定番製品").length}点)`))}
- 国名から始まらないもの:${noCountry.length}点

## 数え方

製品名の書き出しだけで分けています。「西ドイツ」「旧ソビエト」は、製品名の書き方のまま「ドイツ」「ソビエト」とは別に数えました。「WWII」から始まる製品名は、そのあとの国名で数えています。

国名から始まらないものには、情景用の小物セット、砲弾やエッチンググリルのような部品のセット、国名を書かずに車両名から始まるキットなどが入ります。たとえば次のようなものです。

${bullets(noCountry.slice(0, 8).map(kitLink))}

キットの国やどの軍のものかは、製品名に書かれていないことがあるので、ここでは推測で分けていません。全点は[[/series/103020|1/35 ミリタリーミニチュアシリーズの一覧]]で見られます。
`,
	),
	feature(
		"ijn-arsenal-greys",
		"呉・佐世保・舞鶴・横須賀:日本海軍の工廠グレイを使うキット",
		`タミヤカラーの日本海軍の工廠グレイ(ラッカー・アクリル・スプレー)のどれかを「使用する主なタミヤカラー」に挙げているキットは${usingAny(KOSHO).length}点です。`,
		"guide",
		["paint"],
		`
タミヤカラーには、日本海軍の工廠(呉・佐世保・舞鶴・横須賀)の名前がついたグレイがあります。ラッカー(LP)には4つの工廠すべての色があり、アクリル(XF)とスプレー(TS)にも一部があります。

名簿のなかで、これらの色を「使用する主なタミヤカラー」に挙げているキットは${usingAny(KOSHO).length}点でした。艦船だけでなく、飛行機やカー・オートバイのキットにも挙がっています。

## 色ごとの点数と、置き換えられる塗料

点数はその色を挙げているキットの数です。置き換えは、姉妹サイト塗り継ぐの対応表のうち、タミヤ公式の互換表にある組み合わせと、名前とつやが同じ他社の色を載せています。他社の色はメーカー公式の対応ではないので、目安です。

${colorBlock(KOSHO)}

## これらの色を挙げているキット

${bullets(usingAny(KOSHO).map((r) => `${kitLink(r)}:${r.colors.filter((c) => KOSHO.includes(c.code)).map((c) => c.code).join("・")}`))}

艦船のキットのうち、公式ページに「使用する主なタミヤカラー」があるものはまだ少なく、ここに挙がっていない艦船のキットもあります。
`,
	),
	feature(
		"clear-colors-cars",
		"クリヤーレッド・クリヤーオレンジ:カーとオートバイで多く挙がるクリヤー色",
		`X-27 クリヤーレッドは${colorCount.get("X-27")?.n ?? 0}点、X-26 クリヤーオレンジは${colorCount.get("X-26")?.n ?? 0}点のキットで「使用する主なタミヤカラー」に挙がっています。クリヤー色を挙げているキットは${clearKits.length}点です。`,
		"guide",
		["paint"],
		`
タミヤカラーには、透明な色の「クリヤー」の系統があります。名簿のなかで、クリヤーの名前がつく色を「使用する主なタミヤカラー」に挙げているキットは${clearKits.length}点でした。

## アクリル(X)のクリヤー色

${bullets(["X-27", "X-26", "X-23", "X-25", "X-24", "X-22"].map(clearByGenre).filter(Boolean))}

## ラッカー(LP)・スプレー(TS)のクリヤー色

${bullets(["LP-52", "LP-53", "LP-68", "LP-69", "LP-9", "TS-74", "TS-73", "TS-72", "TS-13"].map(clearByGenre).filter(Boolean))}

## ジャンル別

${genreSplit(clearKits)}

クリヤー色を挙げているキットは、カーがいちばん多くなっています。点数は、その色を挙げているキットの数です。

## 他社の塗料に置き換えるなら

色の番号のページから、姉妹サイト塗り継ぐの対応表に進めます。クリヤー色は、塗り重ねる回数や下地の色で見え方が変わるので、名前が同じ色でも同じ仕上がりになるとは限りません。
`,
	),
	...[2024, 2023, 2022].map((y) => feature(
		`new-kits-${y}`,
		`${y}年に発売のタミヤ スケールモデル(${yearKits(y).length}点)`,
		`タミヤ公式の製品ページで発売日が${y}年のスケールモデル${yearKits(y).length}点を、ジャンル別・発売日順に並べました。再販も含みます。`,
		"history",
		[],
		yearBody(y),
	)),
	feature(
		"prices",
		"価格で見るタミヤ スケールモデル:ジャンル別の真ん中の値段と価格帯",
		`タミヤ公式の製品一覧に載っている税込価格で、ジャンルごとの真ん中の値段と価格帯を数えました。いま定番のキット${curKits.length}点の価格帯も並べています。`,
		"guide",
		["beginner"],
		`
タミヤ公式の製品一覧には、キットごとに税込価格が載っています。名簿のキットをジャンルごとに並べ、真ん中の値段(中央値)と、いちばん安いもの・高いものを出しました。

## ジャンル別の真ん中の値段

${bullets(priceRows.map((p) => `${p.label}:${yen(p.med)}(定番だけなら${yen(p.curMed)})、${yen(p.min)}〜${yen(p.max)}`))}

真ん中の値段は、価格を安い順に並べたときにちょうど真ん中に来るキットの価格です。高いキットが少しあっても大きく動きません。

## いま定番のキットの価格帯

公式の状態が「定番製品」のキット${curKits.length}点(ミリタリー・飛行機・艦船・カー・オートバイ)を価格帯で分けました。

${bullets(BANDS.map(([lo, hi, l]) => `${l}:${curKits.filter((r) => r.price >= lo && r.price <= hi).length}点`))}

## いま定番のキットで、価格の安いもの

${bullets([...curKits].sort((a, b) => a.price - b.price).slice(0, 10).map((r) => `${kitLink(r)}:${yen(r.price)}`))}

部品のセットや情景用の小物も入っています。

## 読むときの注意

- 価格は取得した日の公式の一覧のものです。生産休止のキットの価格は、最後の公式の価格で、お店での値段とは別です
- 名簿にはキットのほか、完成品や部品のセットも入っています。いちばん安いもの・高いものは、キットではないことがあります
`,
	),
	feature(
		"color-count",
		"使う色の数で見るタミヤのキット:色数の多いキット・少ないキット",
		`公式の「使用する主なタミヤカラー」のうちアクリル(X・XF)の数で、キット${colorKits.length}点を分けました。いちばん多いのは${acrylicCount([...colorKits].sort((a, b) => acrylicCount(b) - acrylicCount(a))[0])}色です。`,
		"guide",
		["beginner", "paint"],
		`
タミヤ公式の製品ページの「使用する主なタミヤカラー」には、同じ色がラッカー・アクリル・スプレーで重ねて書かれていることがあります。ここでは、アクリル(X・XF)の色だけを数えて、キットごとの色の数を比べました。欄があるキットは${colorKits.length}点です。

## 色の数ごとのキットの数

${bullets(CBANDS.map(([lo, hi, l]) => `${l}:${colorKits.filter((r) => acrylicCount(r) >= lo && acrylicCount(r) <= hi).length}点`))}

## 色の数が多いキット

${bullets([...colorKits].sort((a, b) => acrylicCount(b) - acrylicCount(a)).slice(0, 10).map((r) => `${kitLink(r)}:${acrylicCount(r)}色`))}

## 色の数が少ない、いま定番のキット

${bullets([...colorKits].filter((r) => r.status === "定番製品").sort((a, b) => acrylicCount(a) - acrylicCount(b)).slice(0, 10).map((r) => `${kitLink(r)}:${acrylicCount(r)}色`))}

## 読むときの注意

公式の欄は「主な」色なので、組み立て説明図にはこれより多くの色が書かれていることがあります。色の数が少ないからといって、作るのがやさしいとは限りません。
`,
	),
	feature(
		"detail-up-parts",
		`ディテールアップパーツの名簿:タミヤの${detailKits.length}点をジャンル別に`,
		`タミヤのディテールアップパーツ(エッチングパーツ・砲弾セットなど)のうち、公式サイトに製品ページがある${detailKits.length}点をジャンル別に並べました。`,
		"history",
		[],
		`
タミヤには、キットに足して使う「ディテールアップパーツ」のシリーズがあります。公式の分け方では、カー・オートバイ・ミリタリー・飛行機・艦船のそれぞれにあります。公式サイトに製品ページがあるものは${detailKits.length}点で、そのうち${detailKits.filter((r) => r.status === "定番製品").length}点が定番です。

${countBy(detailKits, (r) => r.cat).map(([cat, n]) => `## ${cat}(${n}点)\n\n${bullets(detailKits.filter((r) => r.cat === cat).map((r) => `${kitLink(r)}(${r.status ? (STATUS_LABEL[r.status] ?? r.status.replace(/製品$/, "")) : "状態の記載なし"})`))}`).join("\n\n")}

## 読むときの注意

どのキットに使えるかは、それぞれの製品ページで確かめてください。製品名に対応するキットが書かれていても、仕様によって使えないことがあります。
`,
	),
	feature(
		"italeri",
		`タミヤが扱うイタレリの名簿:${italeri.length}点をシリーズ別に`,
		`タミヤ公式サイトの「イタレリ」「タミヤイタレリシリーズ」にある${italeri.length}点を、公式のシリーズ名ごとに数えました。`,
		"history",
		[],
		`
タミヤの公式サイトには、イタリアの模型メーカー、イタレリの製品のページがあります。「イタレリ」と「タミヤイタレリシリーズ」に分かれていて、公式サイトに製品ページがあるものは${italeri.length}点でした。

## シリーズ別

${bullets(countBy(italeri, (r) => r.cat).map(([c, n]) => `${c}:${n}点`))}

## 公式の状態

${bullets(countBy(italeri, (r) => r.status || "状態の記載なし").map(([s, n]) => `${STATUS_LABEL[s] ?? s.replace(/製品$/, "")}:${n}点`))}

いまタミヤ公式で「定番製品」になっているイタレリの製品はありませんでした。

## 発売日について

イタレリの製品は、公式ページに発売日が書かれていないものが${italeri.filter((r) => !r.ym).length}点あります。そのため、当サイトの「発売年から探す」には入っていないものがあります。シリーズのページから番号順にたどってください。
`,
	),
	feature(
		"big-scale-12",
		`1/12 ビッグスケールシリーズの名簿:全${seriesOf(101010).length}点`,
		`タミヤ 1/12 ビッグスケールシリーズのうち、公式サイトに製品ページがある${seriesOf(101010).length}点の内訳と、よく挙がる色。`,
		"history",
		[],
		seriesBody(101010, seriesOf(101010), "タミヤの1/12 ビッグスケールシリーズは、自動車を1/12の大きなサイズで作るシリーズです。"),
	),
	feature(
		"scale-limited",
		`タミヤ「スケール限定商品」の名簿:${limited.length}点`,
		`タミヤ公式の「スケール限定商品」にある${limited.length}点。いまの公式の状態は、生産休止が${limited.filter((r) => r.status === "生産休止製品").length}点です。`,
		"history",
		[],
		`
タミヤ公式サイトには「スケール限定商品」という分類があります。公式サイトに製品ページがあるものは${limited.length}点でした。製品名に「付き」「付」が入っているもの(人形やウェザリングマスターなどを付けた製品)が${limited.filter((r) => /付/.test(r.n)).length}点あります。

## 公式の状態

${bullets(countBy(limited, (r) => r.status || "状態の記載なし").map(([s, n]) => `${STATUS_LABEL[s] ?? s.replace(/製品$/, "")}:${n}点`))}

## 一覧(品番順)

${bullets(limited.map((r) => `${kitLink(r)}(${r.ym ? ymJa(r) : "発売日の記載なし"})`))}

限定の製品は、いま手に入るかどうかがキットごとに違います。公式の状態とあわせて、お店でも確かめてください。
`,
	),
	...[2021, 2020, 2019, 2018, 2017].map((y) => feature(
		`new-kits-${y}`,
		`${y}年に発売のタミヤ スケールモデル(${yearKits(y).length}点)`,
		`タミヤ公式の製品ページで発売日が${y}年のスケールモデル${yearKits(y).length}点を、ジャンル別・発売日順に並べました。再販も含みます。`,
		"history",
		[],
		yearBody(y),
	)),
	feature(
		"jgsdf",
		`陸上自衛隊のキットと濃緑色:製品名に「陸上自衛隊」が入る${jgsdfKits.length}点`,
		`タミヤのスケールモデルで製品名に「陸上自衛隊」が入るものは${jgsdfKits.length}点。タミヤカラーの「濃緑色(陸上自衛隊)」を挙げているキットとあわせてまとめました。`,
		"history",
		["military"],
		`
タミヤのスケールモデルのうち、製品名に「陸上自衛隊」が入るものは${jgsdfKits.length}点ありました。そのうち${jgsdfKits.filter((r) => r.status === "定番製品").length}点が、公式の一覧で「定番製品」です。

## 製品名に「陸上自衛隊」が入るキット

${bullets(jgsdfKits.map((r) => `${kitLink(r)}(${STATUS_LABEL[r.status] ?? (r.status || "状態の記載なし").replace(/製品$/, "")}${r.ym ? `、${ymJa(r)}` : ""})`))}

## 濃緑色(陸上自衛隊)

タミヤカラーには、名前に「陸上自衛隊」がつく濃緑色が、アクリル・ラッカー・スプレーにあります。点数は、その色を「使用する主なタミヤカラー」に挙げているキットの数です。

${colorBlock(JGSDF_COLORS)}

## これらの色を挙げているキット

${bullets(usingAny(JGSDF_COLORS).map((r) => `${kitLink(r)}:${r.colors.filter((c) => JGSDF_COLORS.includes(c.code)).map((c) => c.code).join("・")}`))}

製品名で数えているので、名前に「陸上自衛隊」が入っていないキットはここに入っていません。
`,
	),
	feature(
		"japanese-aircraft-colors",
		"明灰白色・濃緑色・暗緑色2など:日本の陸海軍の色名のタミヤカラーを使うキット",
		`タミヤカラーの明灰白色・濃緑色・明灰緑色・暗緑色2・灰緑色・コックピット色(日本海軍)のどれかを挙げているキットは${usingAny(JP_AIR).length}点です。`,
		"guide",
		["paint"],
		`
タミヤカラーには、明灰白色、濃緑色、明灰緑色、暗緑色2、灰緑色、コックピット色(日本海軍)のような色があります。名前に「日本海軍」「日本陸軍」がつくものもあります。アクリル(XF)のほか、ラッカー(LP)やエアーモデルスプレー(AS)にもあります。

名簿のなかで、これらの色のどれかを「使用する主なタミヤカラー」に挙げているキットは${usingAny(JP_AIR).length}点でした。日本の飛行機のキットだけでなく、アメリカやドイツの飛行機、戦車、カーのキットにも挙がっています。

## 色ごとの点数と、置き換えられる塗料

点数は、その色を挙げているキットの数です。置き換えは、姉妹サイト塗り継ぐの対応表のうち、タミヤ公式の互換表にある組み合わせと、名前とつやが同じ他社の色を載せています。他社の色はメーカー公式の対応ではないので、目安です。

${colorBlock(JP_AIR)}

## これらの色を挙げているキット

${bullets(usingAny(JP_AIR).map((r) => `${kitLink(r)}:${r.colors.filter((c) => JP_AIR.includes(c.code)).map((c) => c.code).join("・")}`))}

## 読むときの注意

ここに挙げた色は、名前に「日本陸軍」「日本海軍」が入らないもの(XF-12 明灰白色、XF-13 濃緑色など)も含みます。日本の飛行機のキットでも、公式ページに「使用する主なタミヤカラー」がないものはここに入っていません。
`,
	),
	feature(
		"aircraft-32",
		`1/32 エアークラフトシリーズの名簿:全${seriesOf(104010).length}点`,
		`タミヤ 1/32 エアークラフトシリーズのうち、公式サイトに製品ページがある${seriesOf(104010).length}点の内訳。`,
		"history",
		[],
		seriesBody(104010, seriesOf(104010), "タミヤの1/32 エアークラフトシリーズは、飛行機を1/32の大きなサイズで作るシリーズです。"),
	),
	feature(
		"grand-prix-20",
		`1/20 グランプリコレクションの名簿:全${seriesOf(101030).length}点`,
		`タミヤ 1/20 グランプリコレクションのうち、公式サイトに製品ページがある${seriesOf(101030).length}点の内訳。`,
		"history",
		[],
		seriesBody(101030, seriesOf(101030), "タミヤの1/20 グランプリコレクションは、レーシングカーを1/20で作るシリーズです。"),
	),
	feature(
		"motorcycle-6",
		`1/6 オートバイシリーズの名簿:全${seriesOf(102010).length}点`,
		`タミヤ 1/6 オートバイシリーズのうち、公式サイトに製品ページがある${seriesOf(102010).length}点の内訳。`,
		"history",
		[],
		seriesBody(102010, seriesOf(102010), "タミヤの1/6 オートバイシリーズは、オートバイを1/6の大きなサイズで作るシリーズです。"),
	),
	...[2016, 2015, 2014, 2013, 2012, 2011, 2010].map((y) => feature(
		`new-kits-${y}`,
		`${y}年に発売のタミヤ スケールモデル(${yearKits(y).length}点)`,
		`タミヤ公式の製品ページで発売日が${y}年のスケールモデル${yearKits(y).length}点を、ジャンル別・発売日順に並べました。再販も含みます。`,
		"history",
		[],
		yearBody(y),
	)),
	colorFeature(
		"khaki-field-grey",
		"カーキ・フィールドグレイ・カーキドラブ・オリーブグリーン:4色を使うキット",
		"XF-49 カーキ・XF-65 フィールドグレイ・XF-51 カーキドラブ・XF-58 オリーブグリーンの",
		["XF-49", "XF-65", "XF-51", "XF-58"],
		"タミヤカラーのアクリルには、XF-49 カーキ、XF-65 フィールドグレイ、XF-51 カーキドラブ、XF-58 オリーブグリーンがあります。",
	),
	colorFeature(
		"desert-buff-earth",
		"デザートイエロー・バフ・フラットアース:3色を使うキット",
		"XF-59 デザートイエロー・XF-57 バフ・XF-52 フラットアースの",
		["XF-59", "XF-57", "XF-52"],
		"タミヤカラーのアクリルには、XF-59 デザートイエロー、XF-57 バフ、XF-52 フラットアースがあります。",
	),
	colorFeature(
		"dark-iron-rubber-black",
		"XF-84 ダークアイアン(履帯色)とXF-85 ラバーブラック:2色を使うキット",
		"XF-84 ダークアイアン(履帯色)とXF-85 ラバーブラックの",
		["XF-84", "XF-85"],
		"タミヤカラーのアクリルには、名前に「履帯色」とついたXF-84 ダークアイアンと、XF-85 ラバーブラックがあります。",
	),
	colorFeature(
		"metallic-colors",
		"クロームシルバー・フラットアルミ・メタリックグレイ・ガンメタル:メタリック4色を使うキット",
		"X-11 クロームシルバー・XF-16 フラットアルミ・XF-56 メタリックグレイ・X-10 ガンメタルの",
		["X-11", "XF-16", "XF-56", "X-10"],
		"タミヤカラーのアクリルには、X-11 クロームシルバー、XF-16 フラットアルミ、XF-56 メタリックグレイ、X-10 ガンメタルのような、金属の色があります。どれもジャンルを問わず多くのキットで挙がっている色です。",
	),
	...[2009, 2008, 2007, 2006, 2005].map((y) => feature(
		`new-kits-${y}`,
		`${y}年に発売のタミヤ スケールモデル(${yearKits(y).length}点)`,
		`タミヤ公式の製品ページで発売日が${y}年のスケールモデル${yearKits(y).length}点を、ジャンル別・発売日順に並べました。再販も含みます。`,
		"history",
		[],
		yearBody(y),
	)),
	colorFeature(
		"black-and-white",
		"フラットブラック・セミグロスブラック・ブラック・フラットホワイト・ホワイト:黒と白の5色を使うキット",
		"XF-1 フラットブラック・X-18 セミグロスブラック・X-1 ブラック・XF-2 フラットホワイト・X-2 ホワイトの",
		["XF-1", "X-18", "X-1", "XF-2", "X-2"],
		"タミヤカラーのアクリルの黒と白には、つやの違う色があります。黒はXF-1 フラットブラック(つや消し)、X-18 セミグロスブラック(半光沢)、X-1 ブラック(光沢)、白はXF-2 フラットホワイトとX-2 ホワイトです。",
	),
	colorFeature(
		"blue-colors",
		"名前に「ブルー」がつくタミヤカラー:アクリル10色を使うキット",
		"名前に「ブルー」がつくアクリル10色の",
		["X-4", "XF-8", "X-23", "XF-23", "X-14", "X-13", "XF-50", "X-3", "XF-18", "XF-17"],
		"タミヤカラーのアクリル(X・XF)のうち、名前に「ブルー」がつく色をまとめました。",
	),
	colorFeature(
		"grey-colors",
		"名前に「グレイ」がつくタミヤカラー:アクリルの主な色を使うキット",
		"名前に「グレイ」がつくアクリルの色(メタリックグレイ・ジャーマングレイ・フィールドグレイを除く)の",
		["XF-24", "XF-19", "XF-22", "XF-53", "XF-20", "XF-25", "XF-66", "XF-54", "XF-80"],
		"タミヤカラーのアクリル(XF)のうち、名前に「グレイ」がつく色をまとめました。メタリックグレイ・ジャーマングレイ・フィールドグレイは別の特集で扱っているので、ここでは除いています。",
	),
	colorFeature(
		"red-colors",
		"レッド・フラットレッド・ハルレッド:名前に「レッド」がつくタミヤカラーを使うキット",
		"X-7 レッド・XF-7 フラットレッド・XF-9 ハルレッドの",
		["X-7", "XF-7", "XF-9"],
		"タミヤカラーのアクリルのうち、名前に「レッド」がつく色から、X-7 レッド、XF-7 フラットレッド、XF-9 ハルレッドをまとめました。クリヤーレッドとレッドブラウンは別の特集で扱っています。",
	),
	...[2004, 2003, 2002, 2001, 2000].map((y) => feature(
		`new-kits-${y}`,
		`${y}年に発売のタミヤ スケールモデル(${yearKits(y).length}点)`,
		`タミヤ公式の製品ページで発売日が${y}年のスケールモデル${yearKits(y).length}点を、ジャンル別・発売日順に並べました。再販も含みます。`,
		"history",
		[],
		yearBody(y),
	)),
	colorFeature(
		"yellow-orange-colors",
		"フラットイエロー・レモンイエロー・オレンジ・イエローグリーン:4色を使うキット",
		"XF-3 フラットイエロー・X-8 レモンイエロー・X-6 オレンジ・XF-4 イエローグリーンの",
		["XF-3", "X-8", "X-6", "XF-4"],
		"タミヤカラーのアクリルのうち、名前に「イエロー」「オレンジ」がつく色から4色をまとめました。ダークイエロー・デザートイエロー・クリヤーオレンジは別の特集で扱っています。",
	),
	colorFeature(
		"green-colors",
		"フラットグリーン・グリーン・パークグリーンなど:名前に「グリーン」がつく6色を使うキット",
		"名前に「グリーン」がつくアクリル6色の",
		["XF-5", "X-5", "X-28", "XF-26", "XF-27", "X-15"],
		"タミヤカラーのアクリルのうち、名前に「グリーン」がつく色から6色をまとめました。ダークグリーン・オリーブグリーン・NATOグリーン・クリヤーグリーン・イエローグリーンは別の特集で扱っています。",
	),
	colorFeature(
		"brown-colors",
		"フラットブラウン・デッキタン・ブラウンなど:ブラウン系の6色を使うキット",
		"XF-10 フラットブラウン・XF-55 デッキタン・X-9 ブラウンなどブラウン系6色の",
		["XF-10", "XF-55", "X-9", "X-34", "XF-92", "XF-93"],
		"タミヤカラーのアクリルのうち、名前に「ブラウン」「タン」がつく色から6色をまとめました。レッドブラウン・NATOブラウン・陸上自衛隊の茶色は別の特集で扱っています。",
	),
	colorFeature(
		"gold-titanium-colors",
		"ゴールドリーフ・チタンゴールド・チタンシルバー・ブロンズ:4色を使うキット",
		"X-12 ゴールドリーフ・X-31 チタンゴールド・X-32 チタンシルバー・X-33 ブロンズの",
		["X-12", "X-31", "X-32", "X-33"],
		"タミヤカラーのアクリル(X)には、X-12 ゴールドリーフ、X-31 チタンゴールド、X-32 チタンシルバー、X-33 ブロンズがあります。",
	),
	colorFeature(
		"flat-flesh",
		`XF-15 フラットフレッシュ:挙げているキット${colorCount.get("XF-15")?.n ?? 0}点`,
		"XF-15 フラットフレッシュ",
		["XF-15"],
		"XF-15 フラットフレッシュは、名簿のなかで「使用する主なタミヤカラー」に多く挙がっている色のひとつです。",
	),
	subjectFeature("tank-tiger", "タイガーIのタミヤキット", "タイガーI", /タイガー\s?I(?!I)/, /キングタイガー|F-5E/, ["military"]),
	subjectFeature("tank-king-tiger", "キングタイガーのタミヤキット", "キングタイガー", /キングタイガー/, null, ["military"]),
	subjectFeature("tank-panther", "パンサー戦車のタミヤキット", "パンサー戦車とヤークトパンサー", /パンサー/, /ピンクパンサー/, ["military"]),
	subjectFeature("tank-sherman", "シャーマン戦車のタミヤキット", "シャーマン戦車", /シャーマン/, null, ["military"]),
	subjectFeature("tank-t34", "T-34のタミヤキット", "T-34", /T-?34/, null, ["military"]),
	subjectFeature("aircraft-zero", "零戦のタミヤキット", "零式艦上戦闘機", /零式艦上戦闘機|零戦/, null),
	subjectFeature("aircraft-f14", "F-14 トムキャットのタミヤキット", "F-14 トムキャット", /F-14/, null),
	subjectFeature("aircraft-bf109", "Bf109のタミヤキット", "メッサーシュミット Bf109", /Bf\s?109/, null),
	subjectFeature("aircraft-spitfire", "スピットファイアのタミヤキット", "スピットファイア", /スピットファイア/, null),
	subjectFeature("aircraft-mustang", "P-51 マスタングのタミヤキット", "P-51・F-51 マスタング", /マスタング/, /フォード/),
	subjectFeature("yamato-musashi", "戦艦 大和・武蔵のタミヤキット", "戦艦 大和・武蔵", /大和|武蔵/, null),
	subjectFeature("skyline-gtr", "GT-Rのタミヤキット", "スカイラインGT-R・NISSAN GT-R", /GT-R/, /CLK/),
	subjectFeature("fairlady-z", "フェアレディZのタミヤキット", "フェアレディZ", /フェアレディ/, null),
	subjectFeature("porsche", "ポルシェのタミヤキット", "ポルシェ", /ポルシェ/, /砲塔|戦車/),
	subjectFeature("tank-leopard", "レオパルト戦車のタミヤキット", "レオパルト戦車", /レオパル/, null, ["military"]),
	subjectFeature("tank-abrams", "エイブラムス戦車のタミヤキット", "M1 エイブラムス戦車", /エイブラムス|M1A1 マインプラウ/, null, ["military"]),
	subjectFeature("tank-stug3", "III号突撃砲のタミヤキット", "III号突撃砲", /III号突撃砲/, null, ["military"]),
	subjectFeature("tank-panzer4", "IV号戦車のタミヤキット", "IV号戦車", /IV号戦車/, /装備品/, ["military"]),
	subjectFeature("aircraft-f16", "F-16のタミヤキット", "F-16", /F-16/, null),
	subjectFeature("aircraft-f15", "F-15のタミヤキット", "F-15", /F-15/, null),
	subjectFeature("aircraft-phantom", "F-4 ファントムIIのタミヤキット", "F-4 ファントムII", /ファントム/, null),
	subjectFeature("aircraft-f35", "F-35のタミヤキット", "F-35", /F-35/, null),
	subjectFeature("aircraft-corsair", "F4U コルセアのタミヤキット", "F4U コルセア", /F4U/, null),
	subjectFeature("aircraft-mosquito", "モスキートのタミヤキット", "モスキート", /モスキート/, null),
	subjectFeature("aircraft-fw190", "Fw190のタミヤキット", "フォッケウルフ Fw190", /Fw190/, null),
	subjectFeature("impreza", "インプレッサのタミヤキット", "スバル インプレッサ", /インプレッサ/, null),
	subjectFeature("nsx", "NSXのタミヤキット", "Honda NSX", /NSX/, null),
	subjectFeature("lotus", "ロータスのタミヤキット", "ロータス", /ロータス/, null),
	subjectFeature("ducati", "ドゥカティのタミヤキット", "ドゥカティ", /ドゥカティ/, null),
	subjectFeature("kawasaki", "カワサキのオートバイのタミヤキット", "カワサキのオートバイ", /カワサキ/, null),
	subjectFeature("destroyers", "駆逐艦のタミヤキット", "駆逐艦", /駆逐艦/, /フッド|ディテールアップセット/),
	subjectFeature("aircraft-carriers", "航空母艦のタミヤキット", "航空母艦", /航空母艦|護衛空母|空母いぶき/, null),
	retroFeature("retro-japanese-cars", "昭和の国産車", "昭和の国産車", [["24339",1936,"1936年に発表"],["24340",1964,"S600は1964年に登場"],["10010",1970,"N360は1967年に登場、NIII360は1970年"],["24335",1969,"4ドアのGT-Rは1969年に登場"],["24194",1970,"2ドアハードトップのGT-Rは1970年"],["10009",1970,"1970年に人気を集めたR-2のスポーツタイプ"],["12010",1971,"初代Zは1969年に発表、240Zの国内発売は1971年"],["24360",1971,"240ZGは1971年"],["12051",1971,"初代Zは1969年に発表、1970年代のカスタム車"],["24367",1970,"初代Zは1969年に登場、1970年代のカスタム車"],["24015",1978,"2代目Zは1978年"],["24375",1978,"1978年に登場"]]),
	retroFeature("retro-european-cars", "ヨーロッパの名車", "1930〜70年代のヨーロッパ車", [["24170",1935,"1935年に発表"],["24338",1954,"1954年に登場"],["24366",1954,"1954年に発表"],["10204",1957,"もとのロータス・セブンは1957年に登場"],["24151",1959,"1959年に誕生"],["24130",1959,"ミニは1959年に登場"],["24357",1960,"シリーズIIは1960年に発表"],["24039",1964,"クーパー1275Sは1964年に発表"],["24235",1964,"クーパー1275Sは1964年に登場"],["24173",1964,"1964年に登場"],["24169",1965,"500Fは1965年に発売"],["24138",1966,"1966年型"],["24358",1966,"1966年の車と紹介"],["24188",1960,"1960年代に人気"],["24185",1968,"1960年代後半から70年にかけて活躍"],["24278",1971,"1971年のモンテカルロラリー"],["20066",1977,"928は1977年に登場"]]),
	retroFeature("retro-f1", "1960〜70年代のF1", "1960〜70年代のF1マシン", [["20044",1962,"1962年のマシン"],["20043",1965,"1965年のシーズン用"],["12032",1966,"1966〜67年に活躍"],["12052",1967,"1967年のオランダGPで登場"],["12053",1968,"1968年の第3戦から"],["12054",1971,"1971年のモナコGP"],["12046",1972,"72Dは1972年"],["12049",1973,"M23は1973年に登場"],["12045",1974,"1974年のチャンピオンマシン"],["12036",1975,"1975年に発表、1976年に初戦"],["20058",1976,"1976年に参戦"],["20062",1976,"1976年の日本GP"],["20053",1977,"1977年のモナコGP"],["20006",1977,"1977年の開幕戦で優勝"],["12037",1977,"1977年の第1戦から"],["20065",1977,"1977年に活躍"],["20060",1978,"1978年の第6戦で登場"],["20061",1979,"1979年型"]]),
	retroFeature("retro-racing-cars", "1960〜70年代のスポーツカーレースとラリー", "1960〜70年代のレースカーとラリーカー", [["12041",1967,"910は1967年用のマシン"],["10008",1968,"1968年用のマシン"],["12023",1976,"1976年のチャンピオンマシン"],["12057",1976,"1976年のチャンピオンマシン"],["20070",1976,"1976年の世界チャンピオンマシン"],["20071",1976,"935は1976年のチャンピオン"],["12055",1976,"1976年からのレース用"],["12056",1976,"1976年からのレース用"],["24328",1976,"1976年からのレース用"],["24334",1976,"1976年のドイツ選手権で3勝"],["20069",1976,"1976年に世界ラリー選手権で初戦"],["24008",1977,"1970年代後半の人気マシン"],["20072",1977,"1977年のドイツ選手権用"],["24007",1977,"1977年のドイツのレースで活躍"],["24377",1977,"1977年のドイツ選手権用"],["24379",1977,"1977年のレース用"],["24329",1978,"1978年から参戦"],["24376",1978,"1978年に初戦"]]),
	retroFeature("retro-motorcycles", "1960〜70年代のオートバイ", "1960〜70年代のオートバイ", [["14113",1966,"1966年の世界GP用"],["14127",1966,"1966年の世界GP用"],["16001",1969,"1969年に発売"],["16002",1969,"1969年に登場"],["23210",1970,"1970年3月のレースの車"],["16004",1970,"1970年代に活躍した白バイ"],["16036",1974,"市販のYZ250にモノクロスがついたのは1974年"],["14025",1975,"1975年に登場"],["14001",1978,"1978〜80年のチャンピオンのマシン"],["16031",1978,"ゴリラは1978年に登場"],["14006",1979,"1979年に発売"],["14066",1979,"1979年に発売された車のカスタム仕様"],["16020",1979,"1979年に発売"],["16014",1979,"1979年に発売"],["16019",1979,"1979年に発売"],["16034",1979,"1979年に発表"]]),
	subjectFeature("supra", "スープラのタミヤキット", "トヨタ スープラ", /スープラ/, /エッチングパーツセット|パーツパネル|デカールセット/, [], ["car", "italeri", "special"]),
	subjectFeature("celica", "セリカのタミヤキット", "トヨタ セリカ", /セリカ/, /エッチングパーツセット|パーツパネル|デカールセット/, [], ["car", "italeri", "special"]),
	subjectFeature("toyota-86-brz", "トヨタ86・スバルBRZのタミヤキット", "トヨタ86・GR86とスバルBRZ", /トヨタ 86|TRD 86|GR 86|BRZ/, /エッチングパーツセット|パーツパネル|デカールセット/, [], ["car", "italeri", "special"]),
	subjectFeature("mazda", "マツダ車のタミヤキット", "マツダ車(RX-7・ロードスター・787B)", /マツダ|RX-7|ロードスター|ミアータ/, /エッチングパーツセット|パーツパネル|デカールセット/, [], ["car", "italeri", "special"]),
	subjectFeature("honda-cars", "Hondaの乗用車のタミヤキット", "Hondaの乗用車(NSXとF1を除く)", /Honda|ホンダ|アコード/, /NSX|RA2|マクラーレン|エッチングパーツセット|パーツパネル|デカールセット/, [], ["car", "italeri", "special"]),
	subjectFeature("lexus", "レクサスのタミヤキット", "レクサス(LFAとSC430のレース車)", /レクサス|LFA|SC430|Mobil ?1 SC|CERUMO SC/, /エッチングパーツセット|パーツパネル|デカールセット/, [], ["car", "italeri", "special"]),
	subjectFeature("lancer-evolution", "ランサーエボリューションのタミヤキット", "三菱ランサーエボリューション", /ランサー/, /エッチングパーツセット|パーツパネル|デカールセット/, [], ["car", "italeri", "special"]),
	subjectFeature("mercedes", "メルセデス・ベンツのタミヤキット", "メルセデス・ベンツ", /メルセデス|AMG/, /エッチングパーツセット|パーツパネル|デカールセット/, [], ["car", "italeri", "special"]),
	subjectFeature("volkswagen", "フォルクスワーゲンのタミヤキット", "フォルクスワーゲン", /フォルクスワーゲン/, /エッチングパーツセット|パーツパネル|デカールセット/, [], ["car", "italeri", "special"]),
	subjectFeature("peugeot", "プジョーのタミヤキット", "プジョー", /プジョー/, /エッチングパーツセット|パーツパネル|デカールセット/, [], ["car", "italeri", "special"]),
	subjectFeature("renault-alpine", "ルノー・アルピーヌのタミヤキット", "ルノーとアルピーヌ", /ルノー|アルピーヌ/, /レッドブル|エッチングパーツセット|パーツパネル|デカールセット/, [], ["car", "italeri", "special"]),
	subjectFeature("alfa-romeo", "アルファロメオのタミヤキット", "アルファロメオ", /アルファロメオ/, /エッチングパーツセット|パーツパネル|デカールセット/, [], ["car", "italeri", "special"]),
	subjectFeature("fiat-abarth", "フィアット・アバルトのタミヤキット", "フィアットとアバルト", /フィアット|アバルト/, /CR.42|G.91|508|エッチングパーツセット|パーツパネル|デカールセット/, [], ["car", "italeri", "special"]),
	subjectFeature("lancia", "ランチアのタミヤキット", "ランチア", /ランチア/, /エッチングパーツセット|パーツパネル|デカールセット/, [], ["car", "italeri", "special"]),
	subjectFeature("mini-cooper", "ミニクーパーのタミヤキット", "ミニクーパー", /ミニ ?クーパー/, /エッチングパーツセット|パーツパネル|デカールセット/, [], ["car", "italeri", "special"]),
	subjectFeature("ford-cars", "フォード車のタミヤキット", "フォードの車", /フォード/, /マクラーレン|ウルフ|エッチングパーツセット|パーツパネル|デカールセット/, [], ["car", "italeri", "special"]),
	subjectFeature("mclaren", "マクラーレンのタミヤキット", "マクラーレン(メルセデスのSLRを除く)", /マクラーレン/, /SLR|エッチングパーツセット|パーツパネル|デカールセット/, [], ["car", "italeri", "special"]),
	subjectFeature("rally-cars", "ラリーカーのタミヤキット", "ラリーカー", /WRC|ラリー/, /チャレンジ|メカニック|エッチングパーツセット|パーツパネル|デカールセット/, [], ["car", "italeri", "special"]),
	subjectFeature("endurance-cars", "耐久レースカーのタミヤキット", "耐久レースのマシン(グループCやル・マンなど)", /962C|ポルシェ 956|787B|R89C|88C-V|84C|ザウバー|TS020|TS050|R390|911 GT1/, /エッチングパーツセット|パーツパネル|デカールセット/, [], ["car", "italeri", "special"]),
	subjectFeature("custom-cars", "カスタムカーのタミヤキット", "製品名に「カスタム」が入る車", /カスタム/, /エッチングパーツセット|パーツパネル|デカールセット/, [], ["car", "italeri", "special"]),
	retroFeature("retro-80s-japanese-cars", "1980年代の国産車", "1980年代の国産車", [["24378",1980,"1980年9月に登場"],["24365",1981,"VRターボは1981年6月に追加"],["24021",1981,"1981年7月に登場"],["24374",1981,"6代目スカイラインは1981年8月に登場"],["24033",1982,"1982年のF1マーシャルカー"],["24369",1982,"1982年9月に追加"],["24032",1982,"1982年11月にフルモデルチェンジ"],["24045",1983,"もとのCR-Xは1983年6月に発表"],["24042",1983,"1983年9月に発表"],["24055",1985,"1985年に発売"],["24060",1985,"1985年9月にフルモデルチェンジ"],["24064",1986,"1986年1月にフルモデルチェンジ"],["24062",1986,"1986年2月に登場"],["24078",1988,"1988年5月にフルモデルチェンジ"],["24087",1989,"1989年2月に登場"],["24090",1989,"1989年5月に発売"],["24085",1989,"1989年9月に登場"],["24096",1989,"1989年10月に発表"]]),
	retroFeature("retro-90s-japanese-cars", "1990年代の国産スポーツカーと4WD", "1990年代の国産車", [["24100",1990,"1990年9月に発売"],["24108",1990,"1990年10月に登場"],["24124",1991,"1991年1月にフルモデルチェンジ"],["24110",1991,"1991年10月に登場"],["24116",1991,"1991年10月に発表、北米仕様"],["24123",1993,"1993年に発売"],["24145",1995,"1995年1月に発表"]]),
	retroFeature("retro-80s-european-cars", "1980年代のヨーロッパ車", "1980年代のヨーロッパ車", [["24031",1980,"1980年のジュネーブショーで発表"],["24368",1980,"1980年に登場"],["24029",1981,"1981年に登場"],["24065",1986,"1986年に登場"],["24279",1988,"1988年型"]]),
	retroFeature("retro-90s-touring-cars", "1990年代のツーリングカーとGTレース", "1990年代のツーリングカーとGTレースのマシン", [["24137",1993,"1993年のDTMチャンピオンマシン"],["24140",1994,"1994年のDTM"],["24146",1994,"1994年のDTMチャンピオンマシン"],["24149",1994,"1994年のDTM"],["24157",1995,"1995年のドイツと国際の選手権"],["24176",1996,"1996年の国際選手権で9勝"],["24182",1996,"1996年の国際選手権"],["24174",1996,"1996年の全日本ツーリングカー選手権"],["24180",1996,"1996年の全日本ツーリングカー選手権を制覇"],["24165",1996,"1996年の全日本GT選手権"],["24181",1996,"1996年の全日本GT選手権"]]),
	subjectFeature("yamaha-bikes", "ヤマハのオートバイのタミヤキット", "ヤマハのオートバイ", /ヤマハ/, /TMAX/, [], ["bike"]),
	subjectFeature("honda-bikes", "Hondaのオートバイのタミヤキット", "Hondaのオートバイ", /Honda|ホンダ/, null, [], ["bike"]),
	subjectFeature("suzuki-bikes", "スズキのオートバイのタミヤキット", "スズキのオートバイ", /スズキ|GSX|隼|Γ/, null, [], ["bike"]),
	subjectFeature("monkey-gorilla", "モンキー・ゴリラのタミヤキット", "Hondaのモンキーとゴリラ", /モンキー|ゴリラ/, null, [], ["bike"]),
	subjectFeature("gp-racer-bikes", "GPレーサーのタミヤキット", "ロードレースのGPレーサー", /グランプリレーサー|YZR|NSR|NS500|RGV-Γ|RGB500|RC166|RC213V|GSX-RR|デスモセディチ|ZX-RR|KR500|TZ250/, null, [], ["bike"]),
	subjectFeature("aircraft-p47", "P-47 サンダーボルトのタミヤキット", "P-47 サンダーボルト", /P-47/, null, [], ["aircraft","italeri","special"]),
	subjectFeature("aircraft-ju87", "Ju87 スツーカのタミヤキット", "Ju87 スツーカ", /Ju-?87|スツーカ/, /グランド/, [], ["aircraft","italeri","special"]),
	subjectFeature("aircraft-me262", "Me262のタミヤキット", "メッサーシュミット Me262", /Me262/, null, [], ["aircraft","italeri","special"]),
	subjectFeature("aircraft-hien", "飛燕のタミヤキット", "三式戦闘機 飛燕", /飛燕/, null, [], ["aircraft","italeri","special"]),
	subjectFeature("aircraft-helicopters", "ヘリコプターのタミヤキット", "ヘリコプター", /アパッチ|ハインド|シーホーク|コブラ|AH-6|タイガー H.A.P|ミル$|カイオワ|カモフ|ヒューイ|OH-6|HSS-1|コマンチ|マングスタ|AB-204|H-34|H-21|チヌーク/, null, [], ["aircraft","italeri","special"]),
	subjectFeature("aircraft-seaplanes", "水上機のタミヤキット", "水上機(フロートのついた飛行機)", /水上戦闘機|水上機|水上偵察機|晴嵐/, /張線|南山/, [], ["aircraft","italeri","special"]),
	subjectFeature("aircraft-jets-50s", "F-84・F-100・F-104のタミヤキット", "F-84・F-100・F-104", /F-84|F-100|F-104/, null, [], ["aircraft","italeri","special"]),
	subjectFeature("aircraft-russian", "ロシア・ソ連の飛行機のタミヤキット", "ロシア・ソ連の飛行機", /MiG|ミグ|スホーイ|シーフランカー|イリューシン|カモフ|ハインド|アントノフ|ソビエト攻撃ヘリ/, null, [], ["aircraft","italeri","special"]),
	subjectFeature("iowa-class", "アイオワ級戦艦のタミヤキット", "アメリカ海軍のアイオワ級戦艦", /ミズーリ|ニュージャージー|アイオワ/, null, [], ["ship","italeri","special"]),
	subjectFeature("bismarck-tirpitz", "ビスマルク・テルピッツのタミヤキット", "ドイツ戦艦 ビスマルクとテルピッツ", /ビスマルク|テルピッツ/, null, [], ["ship","italeri","special"]),
	subjectFeature("king-george-v", "キングジョージ5世・プリンス・オブ・ウェールズのタミヤキット", "イギリス戦艦 キングジョージ5世とプリンス・オブ・ウェールズ", /キングジョージ|プリンス・オブ|マレー沖/, null, [], ["ship","italeri","special"]),
	subjectFeature("japanese-cruisers", "日本の巡洋艦のタミヤキット", "日本海軍の巡洋艦", /日本(重|軽|航空)巡洋艦/, null, [], ["ship","italeri","special"]),
	subjectFeature("submarines", "潜水艦のタミヤキット", "潜水艦", /潜水艦|ガトー/, /駆潜艇の/, [], ["ship","italeri","special"]),
	subjectFeature("us-navy-ships", "アメリカ海軍の艦船のタミヤキット", "アメリカ海軍の艦船", /アメリカ(海軍)? ?(戦艦|護衛空母|航空母艦|重巡|駆逐艦|潜水艦|海軍)|アメリカ海軍|アメリカ(戦艦|航空母艦)/, /艦載機/, [], ["ship","special"]),
	subjectFeature("royal-navy-ships", "イギリス海軍の艦船のタミヤキット", "イギリス海軍の艦船", /イギリス(海軍|戦艦)|マレー沖/, null, [], ["ship","special"]),
	subjectFeature("tank-panzer3", "III号戦車のタミヤキット", "III号戦車", /III号戦車/, null, ["military"], ["military","italeri","special"]),
	subjectFeature("tank-panzer2", "II号戦車のタミヤキット", "II号戦車", /(^|[^I])II号戦車/, null, ["military"], ["military","italeri","special"]),
	subjectFeature("tank-kv", "KV戦車のタミヤキット", "ソビエトのKV戦車", /KV-/, null, ["military"], ["military","italeri","special"]),
	subjectFeature("tank-js", "スターリン戦車のタミヤキット", "ソビエトのスターリン戦車", /JS-?[123]|スターリン/, /ショート/, ["military"], ["military","italeri","special"]),
	subjectFeature("tank-cromwell-crusader", "クロムウェル・クルセーダー・コメットのタミヤキット", "イギリスの巡航戦車", /クロムウェル|クルセーダー|コメット|セントー/, null, ["military"], ["military","italeri","special"]),
	subjectFeature("tank-elefant-jagdtiger", "エレファント・ヤークトタイガーのタミヤキット", "エレファントとヤークトタイガー", /エレファント|フェルディナント|ヤークトタイガー/, null, ["military"], ["military","italeri","special"]),
	subjectFeature("tank-marder", "マーダーのタミヤキット", "対戦車自走砲 マーダー", /マーダー/, null, ["military"], ["military","italeri","special"]),
	subjectFeature("tank-hetzer-38t", "38(t)戦車・ヘッツァーのタミヤキット", "38(t)戦車とヘッツァーなどの派生車", /ヘッツァー|38(t)|38t/, null, ["military"], ["military","italeri","special"]),
	subjectFeature("tank-patton", "パットン戦車のタミヤキット", "M47・M48・M60 パットン戦車", /M47|M48|M60 ?|M60A|パットン|スーパーパットン/, /機関銃/, ["military"], ["military","italeri","special"]),
	subjectFeature("tank-m26-pershing", "M26 パーシングのタミヤキット", "M26 パーシング", /パーシング|M26/, null, ["military"], ["military","italeri","special"]),
	subjectFeature("tank-chaffee-stuart", "アメリカの軽戦車のタミヤキット", "アメリカの軽戦車", /スチュアート|M5A1|M41 |チャーフィー|シェリダン/, null, ["military"], ["military","italeri","special"]),
	subjectFeature("tank-m10-m18", "M10・M18など戦車駆逐車のタミヤキット", "アメリカの駆逐戦車", /M10 ?|M18|M36|ヘルキャット/, /M109|F6F|M107|M106/, ["military"], ["military","italeri","special"]),
	subjectFeature("tank-british-modern", "センチュリオン・チーフテン・チャレンジャーのタミヤキット", "戦後のイギリス戦車", /センチュリオン|チーフテン|チャレンジャー/, null, ["military"], ["military","italeri","special"]),
	subjectFeature("tank-russian-modern", "T-55・T-62・T-72のタミヤキット", "戦後のソビエト戦車", /T-?55|T-?62|T-?72|T-?10/, null, ["military"], ["military","italeri","special"]),
	subjectFeature("military-imperial-japan", "日本陸軍の戦車・車両・人形のタミヤキット", "日本陸軍の戦車・車両・人形", /日本陸軍|日本軍|日本戦車|97式|九七式|くろがね/, /海軍|司偵|飛燕|司令部/, ["military"], ["military","italeri","special"]),
	subjectFeature("military-kubelwagen", "キューベルワーゲン・シュビムワーゲンのタミヤキット", "キューベルワーゲンとシュビムワーゲン", /キュー[ベべ]ルワーゲン|シュビムワーゲン/, null, ["military"], ["military","italeri","special"]),
	subjectFeature("military-kettenkrad", "ケッテンクラートのタミヤキット", "ケッテンクラート", /ケッテンクラート/, null, ["military"], ["military","italeri","special"]),
	subjectFeature("military-hanomag", "ハノマークとSd.Kfz.250のタミヤキット", "ハノマークなどドイツの半装軌装甲車(Sd.Kfz.250・251)", /ハノマーク|Sd.?[Kk]fz.? ?25[01]/, null, ["military"], ["military","italeri","special"]),
	subjectFeature("military-armored-cars", "装甲車のタミヤキット", "装甲車(タイヤで走るもの)", /グレイハウンド|プーマ|M20|スタッグハウンド|輪装甲|装甲偵察車|AB ?4[01]|パナール|Sd.Kfz.23|Sd.Kfz.22/, /オートバイ|250/, ["military"], ["military","italeri","special"]),
	subjectFeature("military-trucks", "軍用トラックのタミヤキット", "軍用トラック", /トラック/, /ハーフトラック|自衛隊90|アクセサリー/, ["military"], ["military","italeri","special"]),
	subjectFeature("military-motorcycles", "軍用オートバイのタミヤキット", "軍用オートバイ", /バイク|オートバイ|サイドカー/, null, ["military"], ["military","italeri","special"]),
	subjectFeature("military-88mm", "88mm砲のタミヤキット", "ドイツの88ミリ砲", /88mm|88ミリ/, /用 88mm/, ["military"], ["military","italeri","special"]),
	subjectFeature("military-m113-bradley", "M113・ブラッドレーのタミヤキット", "M113とブラッドレー", /M113|ブラッドレー|M577|M2 ?A2/, null, ["military"], ["military","italeri","special"]),
	subjectFeature("military-anti-aircraft-tanks", "対空戦車・対空自走砲のタミヤキット", "対空戦車と対空自走砲", /対空戦車|対空自走砲|ヴィルベル|メーベル|ゲパルト|クーゲル|オストヴィント|スタッグハウンドAA/, null, ["military"], ["military","italeri","special"]),
	subjectFeature("military-german-infantry", "ドイツ歩兵の人形のタミヤキット", "ドイツの兵士の人形", /ドイツ.*(歩兵|擲弾兵|将校|戦車兵|兵士|クルー|整備)/, /戦車兵付|人形|駆逐|自走|戦車 |戦闘車|3.7cm|キューベル|ケッテン|装備品セット[AB]|タイガー/, ["military"], ["military","italeri","special"]),
	subjectFeature("military-us-infantry", "アメリカ歩兵の人形のタミヤキット", "アメリカの兵士の人形", /アメリカ.*(歩兵|戦車兵|兵士|クルー|MP|整備兵|GI)/, /人形|M4|M3|戦車 |ブラッドレー|装備品/, ["military"], ["military","italeri","special"]),
	subjectFeature("dinosaurs", "恐竜のタミヤキット", "恐竜", /サウルス|ティラノ|トリケラ|プテラ|ラプトル|恐竜/, null, [], ["dino","special"]),
	subjectFeature("jasdf-aircraft", "航空自衛隊のタミヤキット", "航空自衛隊の飛行機", /航空自衛隊/, null, [], ["aircraft","italeri","special"]),
	subjectFeature("porsche-911", "ポルシェ911のタミヤキット", "ポルシェ911", /ポルシェ ?911/, null, [], ["car","italeri","special"]),
	// ---- 選び方の特集
	chooseFeature("choose-under-1000", "1,000円未満で選ぶタミヤのスケールモデル", "定番製品のうち、1,000円未満のキットと人形{n}点をシリーズで分けました。", "いま公式で「定番製品」になっているもののうち、1,000円未満で買えるキットと人形は{n}点です。砲身やエッチングなど、ほかのキットに足すための部品は入れていません。", byCat(priced(0, 1000)), { tags: ["beginner"], seeAlso: ["choose-1000s", "prices"] }),
	chooseFeature("choose-1000s", "1,000円台で選ぶタミヤのスケールモデル", "定番製品のうち、1,000円台のキット{n}点をシリーズで分けました。", "いま公式で「定番製品」になっているもののうち、1,000円台のキットは{n}点です。ほかのキットに足すための部品は入れていません。", byCat(priced(1000, 2000)), { tags: ["beginner"], seeAlso: ["choose-under-1000", "choose-2000s"] }),
	chooseFeature("choose-2000s", "2,000円台で選ぶタミヤのスケールモデル", "定番製品のうち、2,000円台のキット{n}点をシリーズで分けました。", "いま公式で「定番製品」になっているもののうち、2,000円台のキットは{n}点です。ほかのキットに足すための部品は入れていません。", byCat(priced(2000, 3000)), { seeAlso: ["choose-1000s", "prices"] }),
	chooseFeature("choose-over-10000", "1万円以上で選ぶタミヤのスケールモデル", "定番製品のうち、1万円以上のキット{n}点をシリーズで分けました。", "いま公式で「定番製品」になっているもののうち、1万円以上のキットは{n}点です。どのシリーズに集まっているかが分かるように並べました。", byCat(priced(10000, Infinity)), { seeAlso: ["choose-2000s", "prices"] }),
	chooseFeature("choose-tank-scale", "1/35と1/48、どちらで作る?同じ戦車や車両を見比べる", "1/35と1/48の両方に定番キットがある戦車や車両を、車種ごとに価格で見比べます。対象は{n}点です。", "1/35と1/48の両方に定番のキットがある戦車や車両を、車種ごとに並べました。対象は{n}点です。同じ車両なら、1/48の模型の長さは1/35の約73%になります(35÷48)。", scalePairs([["タイガーI", /タイガーI(?!I)/], ["キングタイガー", /キングタイガー/], ["パンサー", /パンサー/, /ヤークト|ベルゲ|ピンク/], ["ヤークトパンサー", /ヤークトパンサー/], ["II号戦車", /(?<!I)II号戦車/], ["III号戦車", /III号戦車/], ["III号突撃砲", /III号突撃砲/], ["IV号戦車", /IV号戦車/], ["ヘッツァー", /ヘッツァー/], ["エレファント", /エレファント/], ["シャーマン", /シャーマン/], ["M10", /M10(?!\d)/], ["スチュアート", /スチュアート/], ["T-34", /T-?34/], ["クロムウェル", /クロムウェル/], ["マチルダ", /マチルダ/], ["レオパルト2", /レオパルト2/], ["エイブラムス", /エイブラムス/], ["10式戦車", /10式戦車/], ["16式機動戦闘車", /16式/], ["キューベルワーゲン", /キューベルワーゲン/], ["シュビムワーゲン", /シュビムワーゲン/], ["ケッテンクラート", /ケッテンクラート/]], [ch35.filter(isVeh), ch48m.filter(isVeh)]), { tags: ["military"], note: "車種は製品名で拾っています。型や年式はスケールによって違うことがあります。", seeAlso: ["military-miniature-35", "military-miniature-48"] }),
	chooseFeature("choose-aircraft-scale", "1/72・1/48・1/32、どれで作る?同じ飛行機を見比べる", "1/72・1/48・1/32のうち2つ以上に定番キットがある飛行機を、機種ごとに価格で見比べます。対象は{n}点です。", "1/72・1/48・1/32のうち、2つ以上のスケールに定番のキットがある飛行機を、機種ごとに並べました。対象は{n}点です。同じ機体なら、1/48の模型の長さは1/72の1.5倍、1/32は1/72の2.25倍です。", scalePairs([["零戦", /零式艦上戦闘機/], ["飛燕", /飛燕/], ["紫電", /紫電/], ["スピットファイア", /スピットファイア/], ["P-51・F-51 マスタング", /マスタング/], ["P-47 サンダーボルト", /サンダーボルト/], ["F4U コルセア", /コルセア/], ["モスキート", /モスキート/], ["Bf109", /Bf109/], ["Fw190", /Fw190/], ["IL-2 シュトルモビク", /シュトルモビク/], ["F-14 トムキャット", /F-14/], ["F-15 イーグル", /F-15/], ["F-16", /F-16/], ["F-4 ファントムII", /ファントム/], ["F-35", /F-35/]], [chA72, chA48, chA32]), { note: "機種は製品名で拾っています。型はスケールによって違うことがあります。", seeAlso: ["warbird-72", "aircraft-48", "aircraft-32"] }),
	chooseFeature("choose-ship-scale", "1/700と1/350、どちらで作る?同じ艦を見比べる", "1/700と1/350の両方に定番キットがある艦や姉妹艦を見比べます。対象は{n}点です。", "1/700と1/350の両方に定番のキットがある艦や姉妹艦を並べました。対象は{n}点です。同じ艦なら、1/350の模型の長さは1/700の2倍です。", scalePairs([["大和・武蔵", /大和|武蔵/], ["最上", /最上/], ["利根・筑摩", /利根|筑摩/], ["雪風・陽炎", /雪風|陽炎/], ["フレッチャー", /フレッチャー/], ["ビスマルク・テルピッツ", /ビスマルク|テルピッツ/], ["キングジョージ5世・プリンス・オブ・ウェールズ", /キングジョージ|プリンス・オブ/], ["アイオワ・ニュージャージー・ミズーリ", /ニュージャージー|ミズーリ|アイオワ/], ["伊-400・伊-401", /伊-?40\d/]], [ch700, ch350]), { note: "艦の名前は製品名で拾っています。仕様の年もキットによって違います。", seeAlso: ["waterline-700", "ship-350"] }),
	chooseFeature("choose-35-military-budget", "予算で選ぶ1/35の戦車と車両", "1/35 ミリタリーミニチュアの定番から、戦車・車両など{n}点を価格帯で分けました。", "1/35 ミリタリーミニチュアシリーズの定番から、人形や情景用の小物を除いた{n}点を、価格の安い順に分けました。", bands(ch35.filter(isVeh), 0, 2000, 3000, 4000, 5000, 7000), { tags: ["military"], seeAlso: ["choose-35-tank-country", "military-miniature-35"] }),
	chooseFeature("choose-48-military-budget", "予算で選ぶ1/48の戦車と車両", "1/48 ミリタリーミニチュアの定番から、戦車・車両など{n}点を価格帯で分けました。", "1/48 ミリタリーミニチュアシリーズの定番から、人形や情景用の小物を除いた{n}点を、価格の安い順に分けました。", bands(ch48m.filter(isVeh), 0, 1500, 2000, 2500, 3000), { tags: ["military"], seeAlso: ["choose-tank-scale", "military-miniature-48"] }),
	chooseFeature("choose-72-aircraft-budget", "予算で選ぶ1/72の飛行機", "1/72 ウォーバードコレクションの定番{n}点を価格帯で分けました。", "1/72 ウォーバードコレクションの定番{n}点を、価格の安い順に分けました。", bands(chA72, 0, 1500, 1800, 2000, 4000), { seeAlso: ["choose-aircraft-scale", "warbird-72"] }),
	chooseFeature("choose-48-aircraft-budget", "予算で選ぶ1/48の飛行機", "1/48 傑作機シリーズの定番{n}点を価格帯で分けました。", "1/48 傑作機シリーズの定番{n}点を、価格の安い順に分けました。", bands(chA48, 0, 2500, 3500, 5000, 7000, 9000), { seeAlso: ["choose-aircraft-scale", "aircraft-48"] }),
	chooseFeature("choose-32-aircraft-budget", "予算で選ぶ1/32の飛行機", "1/32 エアークラフトシリーズの定番{n}点を価格帯で分けました。", "1/32 エアークラフトシリーズの定番{n}点を、価格の安い順に分けました。", bands(chA32, 0, 10000, 12000, 15000, 20000), { seeAlso: ["choose-aircraft-scale", "aircraft-32"] }),
	chooseFeature("choose-700-ship-budget", "予算で選ぶ1/700の艦船", "1/700 ウォーターラインシリーズの定番{n}点を価格帯で分けました。", "タミヤの1/700 ウォーターラインシリーズの定番{n}点を、価格の安い順に分けました。", bands(ch700, 0, 1000, 1500, 2000, 3000, 4000), { seeAlso: ["choose-ship-type", "waterline-700"] }),
	chooseFeature("choose-24-car-budget", "予算で選ぶ1/24のカーモデル", "1/24 スポーツカーシリーズの定番{n}点を価格帯で分けました。", "1/24 スポーツカーシリーズの定番{n}点を、価格の安い順に分けました。", bands(ch24, 0, 2500, 3000, 3500, 4000, 5000), { seeAlso: ["choose-24-car-maker", "sports-car-24"] }),
	chooseFeature("choose-12-bike-budget", "予算で選ぶ1/12のオートバイ", "1/12 オートバイシリーズの定番{n}点を価格帯で分けました。", "1/12 オートバイシリーズの定番{n}点を、価格の安い順に分けました。", bands(chB12, 0, 3000, 3500, 4000, 5000), { seeAlso: ["choose-bike-maker", "motorcycle-12"] }),
	chooseFeature("choose-35-tank-country", "国で選ぶ1/35の戦車:定番だけを並べる", "1/35 ミリタリーミニチュアの定番の戦車・自走砲など{n}点を、国で分けて価格順に並べました。", "1/35 ミリタリーミニチュアシリーズの定番から、製品名に「戦車」「突撃砲」「自走砲」などが入る{n}点を、製品名の書き出しの国で分けました。", chCountry(ch35.filter(isTank), NATION), { tags: ["military"], note: "製品名が国名で始まらないものは入っていません。", seeAlso: ["choose-35-military-budget", "military-miniature-35-countries"] }),
	chooseFeature("choose-figures-35", "国で選ぶ1/35の人形:定番の歩兵・戦車兵セット", "1/35 ミリタリーミニチュアの定番の人形{n}点を、国で分けて価格順に並べました。", "戦車や車両といっしょに飾れる、同じ1/35の人形です。定番の{n}点を、製品名の書き出しの国で分けました。", chCountry(ch35.filter((r) => FIG.test(r.n) && !TANKRE.test(r.n.replace(/戦車兵|戦車部隊|戦車搭乗/g, "")) && !/装甲|乗用車|輸送車|トラック|自走榴弾砲/.test(r.n)), NATION), { tags: ["military"], note: "製品名が国名で始まらないものは入っていません。車両に人形が付いているキットも入っていません。", seeAlso: ["choose-scenery", "military-german-infantry"] }),
	chooseFeature("choose-scenery", "情景づくりで選ぶタミヤの小物:土のう・レンガ・ドラムカンなど", "土のうやレンガ、ジェリカン、装備品など、情景に使える定番の小物{n}点をスケールで分けました。", "情景(ジオラマ)に置く小物のキットです。定番の{n}点をスケールで分けました。模型と小物のスケールをそろえて選べます。", ["1/35", "1/48", "1/700"].map((sc) => [sc, chAll.filter((r) => r.scale === sc && SCENE.test(r.n) && !/ディテールアップ/.test(r.cat))]), { seeAlso: ["choose-figures-35"] }),
	chooseFeature("choose-tank-parts", "戦車に足す部品の選び方:砲身・グリル・コーティング・履帯", "タミヤの戦車キットに足せる定番の部品{n}点を、種類で分けました。", "戦車のキットに足せる、タミヤの部品です。定番の{n}点を種類で分けました。どの戦車用かは製品名に書かれています。", [["金属の砲身", milPart(/メタル砲身/)], ["エッチンググリル・エッチングパーツ", milPart(/エッチンググリル|エッチングパーツ/)], ["コーティングシート・コーティングブレード", milPart(/コーティング(シート|ブレード)/)], ["履帯", milPart(/履帯セット|キャタピラ/)], ["砲弾", milPart(/砲弾セット/)]], { tags: ["military"], note: "対応するキットは、買う前に公式の製品ページでも確かめてください。", seeAlso: ["detail-up-parts"] }),
	chooseFeature("choose-24-car-maker", "メーカーで選ぶ1/24のカーモデル:定番だけを並べる", "1/24 スポーツカーシリーズの定番{n}点を、製品名から分かる自動車メーカーで分けました。", "1/24 スポーツカーシリーズの定番から、製品名で自動車メーカーが分かる{n}点を分けました。", [["トヨタ・レクサス", /トヨタ|レクサス|セリカ|スープラ/], ["ニッサン", /ニッサン|NISSAN|ニスモ|スカイライン|フェアレディ/i], ["Honda", /Honda|ホンダ/], ["マツダ", /マツダ|ユーノス|アンフィニ|RX-7/], ["スバル", /スバル|SUBARU/], ["三菱", /三菱|ランサー/], ["ポルシェ", /ポルシェ/], ["メルセデス", /メルセデス/], ["BMW", /BMW/], ["フォルクスワーゲン", /フォルクスワーゲン/], ["フェラーリ", /フェラーリ/], ["ミニ", /ミニ ?クーパー/], ["フォード", /フォード/], ["ロータス", /ロータス/], ["プジョー", /プジョー/], ["アルピーヌ・ルノー", /アルピーヌ|ルノー/], ["アルファロメオ", /アルファ/], ["フィアット", /フィアット/]].map(([h, re]) => [h, ch24.filter((r) => re.test(r.n))]), { note: "メーカーは製品名で拾っています。2つのメーカーの名前が入る車は、両方に載ることがあります。", seeAlso: ["choose-24-car-budget", "sports-car-24"] }),
	chooseFeature("choose-bike-maker", "メーカーで選ぶタミヤのオートバイ:1/12と1/6", "オートバイの定番{n}点を、メーカーとスケールで分けました。", "1/12と1/6のオートバイの定番から、製品名でメーカーが分かる{n}点を分けました。", [["Honda", /Honda|ホンダ/], ["ヤマハ", /ヤマハ/], ["スズキ", /スズキ|GSX/], ["カワサキ", /カワサキ/], ["ドゥカティ", /ドゥカティ/], ["BMW", /BMW/]].flatMap(([h, re]) => ["1/12", "1/6"].map((sc) => [`${h}(${sc})`, chKits.filter((r) => r.g === "bike" && r.scale === sc && re.test(r.n))])), { seeAlso: ["choose-12-bike-budget", "motorcycle-6"] }),
	chooseFeature("choose-ship-type", "艦の種類で選ぶタミヤの艦船:戦艦・空母・巡洋艦・駆逐艦・潜水艦", "1/700と1/350の定番から、製品名で艦の種類が分かる{n}点を分けました。", "1/700と1/350の定番から、製品名に艦の種類が入っている{n}点を、種類とスケールで分けました。", twoScales([["戦艦", /(?<!洋)戦艦/], ["巡洋戦艦", /巡洋戦艦/], ["航空母艦", /航空母艦|空母/], ["巡洋艦", /巡洋艦/], ["駆逐艦", /駆逐艦/], ["潜水艦", /潜水艦/], ["護衛艦", /護衛艦/]], (r, re) => re.test(r.n)), { note: "製品名に種類が書かれていない艦は入っていません。2つの種類の艦がセットになったものは、両方に載ります。", seeAlso: ["choose-700-ship-budget", "choose-ship-scale"] }),
	chooseFeature("choose-ship-country", "国で選ぶタミヤの艦船:1/700と1/350の定番", "1/700と1/350の定番から、製品名で国が分かる{n}点を分けました。", "1/700と1/350の定番から、製品名の書き出しで国が分かる{n}点を分けました。", twoScales([["日本", /^(日本|海上自衛隊)/], ["アメリカ", /^アメリカ/], ["イギリス", /^イギリス/], ["ドイツ", /^ドイツ/], ["オーストラリア", /^オーストラリア/]], (r, re) => re.test(bareName(r))), { note: "製品名が国名で始まらない艦は入っていません。", seeAlso: ["choose-ship-type"] }),
	chooseFeature("choose-few-colors", "使う色の少なさで選ぶ:アクリルの色が5色以下のキット", "公式の「使用する主なタミヤカラー」で、アクリル(X・XF)が5色以下の定番キット{n}点を集めました。", "公式ページの「使用する主なタミヤカラー」で、アクリル塗料(X・XF)が1〜5色のものを集めました。定番の{n}点です。そろえる塗料の数を先に知りたいときの目安になります。", byCat(chKits.filter((r) => acr(r) >= 1 && acr(r) <= 5)), { tags: ["beginner", "paint"], line: (r) => chLine(r, `アクリル${acr(r)}色`), note: "数えているのはアクリルのX・XFだけです。ラッカー(LP)やスプレーは数えていません。説明書では、ほかの色も使うことがあります。", seeAlso: ["color-count"] }),
	chooseFeature("choose-tank-color", "使う色で選ぶ1/35の戦車と車両", "オリーブドラブ、ジャーマングレイ、NATOグリーンなど、公式が挙げる色で1/35の定番{n}点を分けました。", "手持ちの塗料から次のキットを選ぶための一覧です。1/35の定番の戦車と車両のうち、公式ページの「使用する主なタミヤカラー」に次の色が入っている{n}点を分けました。", [["XF-62", "XF-62"], ["XF-63", "XF-63"], ["XF-60", "XF-60", "XF-88"], ["XF-67", "XF-67"], ["XF-73", "XF-73"], ["XF-59", "XF-59"]].filter(([c]) => colorCount.get(c)).map(([c, ...cs]) => [`${cs.join("・")} ${colorCount.get(c).name}`, ch35.filter((r) => isVeh(r) && hasC(r, ...cs))]), { tags: ["military", "paint"], note: "挙げられた色が車体の色とは限りません(小物に使う色のこともあります)。1つのキットが複数の色に載ることがあります。", seeAlso: ["olive-drab-german-grey", "german-tank-colors", "nato-colors"] }),
	chooseFeature("choose-display-case", "ディスプレイケースで選ぶ:公式ページで案内されているキット", "公式の製品ページでタミヤのディスプレイケースが案内されている定番キット{n}点を、ケースごとに分けました。", "公式の製品ページには、完成品を飾るケースが案内されているものがあります。定番のキット{n}点を、案内されているケースごとに分けました。", cases.map((c) => [c, chKits.filter((r) => r.tools.some((t) => t.name === c))]), { note: "ケースの案内がある製品ページだけを数えています。案内がないキットがケースに入らない、という意味ではありません。大きさは公式ページで確かめてください。", seeAlso: ["choose-finishing"] }),
	chooseFeature("choose-finishing", "仕上げの道具で選ぶ:公式ページで案内されている工具と仕上げ材", "公式の製品ページで案内されている工具・接着剤・仕上げ材ごとに、定番キット{n}点を分けました。", "公式の製品ページには、工具や仕上げ材が案内されているものがあります。定番のキット{n}点を、案内されている道具ごとに分けました。先に道具をそろえたいときの目安になります。", TOOLCUT.map(([h, re]) => [h, chKits.filter((r) => hasTool(r, re))]), { note: "道具の案内がある製品ページだけを数えています。1つのキットが複数の道具に載ります。", seeAlso: ["choose-display-case"] }),
	chooseFeature("choose-dinosaur", "恐竜キットの選び方:1体のキット・情景セット・クリックロック", "恐竜の定番キット{n}点を、クリックロック、情景セット、そのほかに分けました。", "タミヤの恐竜の定番{n}点を、製品名とシリーズで分けました。", [["クリックロックのシリーズ", chKits.filter((r) => /クリックロック 1\/35 恐竜/.test(r.cat))], ["情景セット", chKits.filter((r) => r.g === "dino" && /情景セット/.test(r.n))], ["そのほかのキット", chKits.filter((r) => r.g === "dino" && !/情景セット/.test(r.n))]], { tags: ["beginner"], seeAlso: ["dinosaurs"] }),
	// ---- 使う色の見比べ
	compareFeature("compare-tiger", "タイガーI", "military", /タイガーI(?!I)/),
	compareFeature("compare-king-tiger", "キングタイガー", "military", /キングタイガー/),
	compareFeature("compare-panther", "パンサー戦車", "military", /パンサー/, /ヤークト|ベルゲ|ピンク/),
	compareFeature("compare-panzer4", "IV号戦車", "military", /IV号戦車/),
	compareFeature("compare-marder", "マーダー", "military", /マーダー/),
	compareFeature("compare-sherman", "シャーマン戦車", "military", /シャーマン/),
	compareFeature("compare-us-tank-destroyers", "M10・M18・M36", "military", /M10駆逐|M10 IIC|M18 |M36/),
	compareFeature("compare-soviet-heavy", "KV・スターリン戦車", "military", /KV-|JS-?[23] |スターリン/),
	compareFeature("compare-british-ww2", "マチルダ・バレンタイン・チャーチル・コメットなどのイギリス戦車", "military", /クロムウェル|コメット|チャーチル|マチルダ|バレンタイン|クルセーダー/),
	compareFeature("compare-abrams", "エイブラムス戦車", "military", /エイブラムス/),
	compareFeature("compare-leopard", "レオパルト戦車", "military", /レオパル/),
	compareFeature("compare-jgsdf", "陸上自衛隊の車両", "military", /陸上自衛隊/, /隊員|偵察セット/),
	compareFeature("compare-figures", "歩兵・戦車兵の人形", "military", /歩兵|戦車兵/, /歩兵戦/),
	compareFeature("compare-bf109", "Bf109", "aircraft", /Bf109/),
	compareFeature("compare-f14", "F-14 トムキャット", "aircraft", /F-14/),
	compareFeature("compare-f16", "F-16", "aircraft", /F-16/),
	compareFeature("compare-f35", "F-35", "aircraft", /F-35/),
	compareFeature("compare-destroyers", "駆逐艦", "ship", /駆逐艦/),
	compareFeature("compare-fairlady-z", "フェアレディZ", "car", /フェアレディ/),
	compareFeature("compare-gtr", "GT-R", "car", /GT-R/),
	compareFeature("compare-porsche", "ポルシェ", "car", /ポルシェ/),
	compareFeature("compare-ducati", "ドゥカティ", "bike", /ドゥカティ/),
	compareFeature("compare-honda-bikes", "Hondaのオートバイ", "bike", /Honda/),
	compareFeature("compare-yamaha-bikes", "ヤマハのオートバイ", "bike", /ヤマハ/),
	// ---- 最初にそろえる色
	starterFeature("starter-german-35", "1/35のドイツの戦車・車両", (r) => r.catId === 103020 && /^ドイツ(?!連邦)/.test(bareName(r)) && !FIG.test(r.n)),
	starterFeature("starter-us-35", "1/35のアメリカの戦車・車両", (r) => r.catId === 103020 && /^アメリカ/.test(bareName(r)) && !FIG.test(r.n)),
	starterFeature("starter-british-35", "1/35のイギリスの戦車・車両", (r) => r.catId === 103020 && /^イギリス/.test(bareName(r)) && (!FIG.test(r.n) || /歩兵戦車/.test(r.n))),
	starterFeature("starter-soviet-35", "1/35のソビエトの戦車・車両", (r) => r.catId === 103020 && /^(旧)?ソビエト/.test(bareName(r)) && !FIG.test(r.n)),
	starterFeature("starter-military-48", "1/48の戦車・車両", (r) => /^1\/48 ミリタリーミニチュア/.test(r.cat) && (!FIG.test(r.n) || /歩兵戦車/.test(r.n))),
	starterFeature("starter-figures", "ミリタリーの人形", (r) => r.g === "military" && FIG.test(r.n) && !/歩兵戦/.test(r.n)),
	starterFeature("starter-aircraft-48", "1/48の飛行機", (r) => /^1\/48 傑作機/.test(r.cat)),
	starterFeature("starter-ships", "艦船", (r) => r.g === "ship"),
	starterFeature("starter-cars-24", "1/24のカーモデル", (r) => /^1\/24 スポーツカー/.test(r.cat)),
	starterFeature("starter-bikes-12", "1/12のオートバイ", (r) => /^1\/12 オートバイ/.test(r.cat)),
	// ---- スプレー(TS・AS)とラッカー(LP)
	colorFeature("ts-military", "ダークイエロー・ダークグリーンなど:戦車で多く挙がるタミヤスプレー7色を使うキット", "タミヤスプレーの7色の", ["TS-1", "TS-2", "TS-3", "TS-4", "TS-5", "TS-28", "TS-46"], "ミリタリーのキットで多く挙がっている、缶スプレー(TS)の7色です。"),
	colorFeature("ts-nato-jgsdf", "NATO色と陸上自衛隊色のタミヤスプレー:6色を使うキット", "タミヤスプレーの6色の", ["TS-61", "TS-62", "TS-63", "TS-70", "TS-90", "TS-91"], "NATO色と陸上自衛隊色の名前がついた、缶スプレー(TS)の6色です。"),
	colorFeature("ts-black-white", "黒と白のタミヤスプレー:ブラック・ピュアーホワイトなど8色を使うキット", "タミヤスプレーの8色の", ["TS-14", "TS-29", "TS-6", "TS-40", "TS-26", "TS-7", "TS-27", "TS-45"], "缶スプレー(TS)のうち、黒と白の8色です。"),
	colorFeature("ts-red-yellow", "赤と黄色のタミヤスプレー:イタリアンレッドなど8色を使うキット", "タミヤスプレーの8色の", ["TS-8", "TS-49", "TS-39", "TS-86", "TS-95", "TS-16", "TS-34", "TS-47"], "缶スプレー(TS)のうち、赤と黄色の8色です。"),
	colorFeature("ts-metallic", "銀・金・ガンメタルのタミヤスプレー:9色を使うキット", "タミヤスプレーの9色の", ["TS-17", "TS-30", "TS-76", "TS-83", "TS-38", "TS-42", "TS-21", "TS-87", "TS-88"], "缶スプレー(TS)のうち、銀・金・ガンメタルなどの9色です。"),
	colorFeature("ts-blue", "青のタミヤスプレー:名前に「ブルー」がつく8色を使うキット", "タミヤスプレーの8色の", ["TS-15", "TS-50", "TS-51", "TS-55", "TS-64", "TS-89", "TS-19", "TS-23"], "缶スプレー(TS)のうち、名前に「ブルー」がつく主な8色です。"),
	colorFeature("as-jets", "エアーモデルスプレーのゴーストグレイなど:6色を使うキット", "エアーモデルスプレーの6色の", ["AS-16", "AS-25", "AS-26", "AS-27", "AS-28", "AS-33"], "飛行機用の缶スプレー(AS)のうち、ライトグレイやゴーストグレイなどの6色です。"),
	colorFeature("as-ww2", "エアーモデルスプレーのグリーン・グレイ・ブルー:11色を使うキット", "エアーモデルスプレーの11色の", ["AS-3", "AS-4", "AS-5", "AS-6", "AS-7", "AS-8", "AS-9", "AS-10", "AS-12", "AS-18", "AS-24"], "飛行機用の缶スプレー(AS)のうち、グリーン・グレイ・ブルー・シルバーなどの11色です。"),
	colorFeature("lp-basic", "ラッカー塗料LPの黒・白・銀:8色を使うキット", "ラッカー塗料LPの8色の", ["LP-1", "LP-2", "LP-3", "LP-4", "LP-5", "LP-11", "LP-38", "LP-61"], "びん入りのラッカー塗料(LP)のうち、黒・白・銀などの8色です。"),
	colorFeature("lp-military", "ラッカー塗料LPのミリタリー色:9色を使うキット", "ラッカー塗料LPの9色の", ["LP-27", "LP-28", "LP-29", "LP-30", "LP-54", "LP-55", "LP-56", "LP-57", "LP-65"], "びん入りのラッカー塗料(LP)のうち、ミリタリーのキットで多く挙がる9色です。"),
	colorFeature("lp-clear", "ラッカー塗料LPのクリヤー色とスモーク:5色を使うキット", "ラッカー塗料LPの5色の", ["LP-52", "LP-53", "LP-67", "LP-68", "LP-69"], "びん入りのラッカー塗料(LP)のうち、クリヤー色とスモークの5色です。"),
	// ---- いま持っている塗料で次に作れるキット
	nextFeature("next-tiger-early", "35216"),
	nextFeature("next-king-tiger", "35164"),
	nextFeature("next-panther-d", "35345"),
	nextFeature("next-panzer4-f", "35374"),
	nextFeature("next-marder1", "35370"),
	nextFeature("next-sherman", "35190"),
	nextFeature("next-easy-eight", "35346"),
	nextFeature("next-m10", "35350"),
	nextFeature("next-chaffee-stuart", "35360"),
	nextFeature("next-kv1", "35372"),
	nextFeature("next-t55", "35257"),
	nextFeature("next-comet", "35380"),
	nextFeature("next-abrams", "35326"),
	nextFeature("next-leopard2", "35387"),
	nextFeature("next-type10", "35329"),
	nextFeature("next-type16", "35383"),
	nextFeature("next-kettenkrad", "35377"),
	nextFeature("next-zero52", "61103"),
	nextFeature("next-hien", "61115"),
	nextFeature("next-bf109g6", "61117"),
	nextFeature("next-spitfire1", "61119"),
	nextFeature("next-f14a", "61114"),
	nextFeature("next-f16cj", "61098"),
	nextFeature("next-f35a", "61124"),
	nextFeature("next-240zg", "24360"),
	nextFeature("next-hakosuka", "24194"),
	nextFeature("next-gr86", "24361"),
	nextFeature("next-cbr1000rrr", "14138"),
	nextFeature("next-ninja-h2r", "14131"),
	// ---- 生産休止の一覧
	discontinuedFeature("discontinued-35", "1/35 ミリタリーミニチュア", (r) => r.catId === 103020),
	discontinuedFeature("discontinued-48-military", "1/48 ミリタリーミニチュア", (r) => r.catId === 103040),
	discontinuedFeature("discontinued-24-cars", "1/24 スポーツカー", (r) => r.catId === 101050),
	discontinuedFeature("discontinued-12-cars", "1/12 ビッグスケールの車", (r) => r.catId === 101010),
	discontinuedFeature("discontinued-20-f1", "1/20 グランプリコレクション", (r) => r.catId === 101030),
	discontinuedFeature("discontinued-12-bikes", "1/12 オートバイ", (r) => r.catId === 102030),
	discontinuedFeature("discontinued-6-bikes", "1/6 オートバイ", (r) => r.catId === 102010),
	discontinuedFeature("discontinued-72-aircraft", "1/72 ウォーバードコレクション", (r) => r.catId === 104080),
	discontinuedFeature("discontinued-48-aircraft", "1/48 傑作機", (r) => r.catId === 104030),
	discontinuedFeature("discontinued-100-aircraft", "1/100 コンバットプレーン", (r) => r.catId === 104050),
	discontinuedFeature("discontinued-350-ships", "1/350 艦船", (r) => r.catId === 105010),
	// ---- 道具と仕上げ材
	toolFeature("tool-panel-line", "スミ入れ塗料", /スミ入れ/, "色ごとの点数とあわせて並べました"),
	toolFeature("tool-weathering-master", "ウェザリングマスター", /ウェザリング ?マスター/, "種類ごとの点数とあわせて並べました"),
	toolFeature("tool-weathering-stick", "ウェザリングスティック", /ウェザリングスティック/, "種類ごとの点数とあわせて並べました"),
	toolFeature("tool-drills", "ピンバイスとドリル刃", /ピンバイス|ドリル刃/, "太さごとの点数とあわせて並べました"),
	toolFeature("tool-glue", "接着剤", /接着剤|セメント|クラフトボンド/, "種類ごとの点数とあわせて並べました"),
	toolFeature("tool-polish", "コンパウンドとつや出し用品", /コンパウンド|モデリングワックス|つや出し/, "種類ごとの点数とあわせて並べました"),
	toolFeature("tool-etching", "エッチング用の工具とメタルプライマー", /エッチング(ヤスリ|バサミ|ベンダー)|メタルプライマー/, "種類ごとの点数とあわせて並べました"),
	toolFeature("tool-decal", "マークフィットとデカールピンセット", /マークフィット|デカールピンセット/, "種類ごとの点数とあわせて並べました"),
	// ---- 最初にそろえる色(追加)
	starterFeature("starter-jgsdf", "陸上自衛隊の車両", (r) => r.g === "military" && /陸上自衛隊/.test(r.n) && !FIG.test(r.n)),
	starterFeature("starter-toyota-nissan", "トヨタ・ニッサンの車", (r) => r.g === "car" && /トヨタ|ニッサン|NISSAN/i.test(r.n)),
	starterFeature("starter-race-cars", "車のレースモデル(1/12・1/20)", (r) => r.g === "car" && (r.scale === "1/12" || r.scale === "1/20")),
	// ---- 題材別(まだどの記事にもなかったキットを中心に)
	subjectFeature("military-french", "フランスの戦車・車両・人形", "フランスの戦車・車両・人形", /フランス|B1 bis|ソミュア|AMX|ルクレール|シトロエン/, /フランス戦線|エッチング/, [], ["military"]),
	subjectFeature("military-italian", "イタリアの戦車と自走砲", "イタリアの戦車と自走砲", /イタリア(中?戦車|突撃砲|自走砲|軍)|セモベンテ|カーロ・?アルマート/, null, [], ["military"]),
	subjectFeature("military-churchill-matilda", "チャーチル・マチルダ・バレンタイン", "チャーチル・マチルダ・バレンタイン", /チャーチル|マチルダ|バレンタイン/, /エッチング/, [], ["military"]),
	subjectFeature("military-su", "SU-76・SU-85・SU-122などソビエトの自走砲", "ソビエトの自走砲", /SU-?\d/, null, [], ["military"]),
	subjectFeature("military-bt", "BT-7とBT-42", "BT-7とBT-42", /BT-\d/, null, [], ["military"]),
	subjectFeature("military-hummel-nashorn", "ナースホルン・フンメル・ヴェスペ", "ナースホルン・フンメル・ヴェスペ", /ナースホルン|フンメル|ヴェスペ/, null, [], ["military"]),
	subjectFeature("military-brummbar-sturmtiger", "ブルムベア・ストームタイガー", "ブルムベア・ストームタイガー", /ブルムベア|ストームタイガー/, null, [], ["military"]),
	subjectFeature("military-jagdpanzer4", "IV号駆逐戦車とIV号突撃砲", "IV号駆逐戦車とIV号突撃砲", /IV号駆逐戦車|IV号突撃砲/, null, [], ["military"]),
	subjectFeature("military-anti-tank-guns", "対戦車砲", "対戦車砲", /対戦車砲/, /自走/, [], ["military"]),
	subjectFeature("military-flak", "ドイツの対空機関砲と高射機関砲", "ドイツの対空機関砲と高射機関砲", /ドイツ.*(対空機関砲|高射機関砲|4連高射砲|高射砲兵)/, null, [], ["military"]),
	subjectFeature("military-howitzers", "25ポンド砲・155mm砲などの大砲と自走榴弾砲", "大砲と自走榴弾砲", /25ポンド砲|155mm|自走榴弾砲/, null, [], ["military"]),
	subjectFeature("military-german-halftracks", "ドイツの8トン・18トンハーフトラック", "ドイツの8トン・18トンハーフトラック", /ドイツ.*(8トン|18トン)/, null, [], ["military"]),
	subjectFeature("military-staff-cars", "大型軍用乗用車とスタッフカー", "大型軍用乗用車とスタッフカー", /シュタイヤー ?1500|ホルヒ|スタッフカー|コマンドワーゲン/, null, [], ["military"]),
	subjectFeature("military-british-vehicles", "ブレンガンキャリヤー・ティリー・SASなどイギリスの車両", "ブレンガンキャリヤー・ティリー・SASなど", /ブレンガン|ティリー|S\.A\.S|L\.?R\.?D\.?G|ダイムラー|クォード|イギリス.*野戦救急車/, null, [], ["military"]),
	subjectFeature("military-jeeps", "M151・ハマー・ガマゴートなどアメリカの車両", "M151・ハマー・ガマゴートなど", /ジープ|M151|ハマー|ガマゴート|現用多用途装輪車|フォード GPA/, /S\.A\.S/, [], ["military"]),
	subjectFeature("military-africa", "製品名に「アフリカ」とあるキット", "製品名に「アフリカ」とあるもの", /アフリカ/, null, [], ["military"]),
	subjectFeature("military-soviet-infantry", "ソビエト歩兵・戦車兵の人形", "ソビエト歩兵・戦車兵の人形", /(ソビエト|ロシア).*(歩兵|戦車兵|戦車チーム|野戦指揮官)/, /歩兵戦/, [], ["military"]),
	subjectFeature("military-british-infantry", "イギリス歩兵の人形", "イギリス歩兵の人形", /イギリス.*(歩兵|空挺兵|戦車兵)/, /歩兵戦車|歩兵戦闘車/, [], ["military"]),
	subjectFeature("military-officers", "将軍・指揮官の人形", "将軍・指揮官の人形", /指揮官|ゼネラル|ジェネラル|将校|元帥/, /指揮官車/, [], ["military"]),
	subjectFeature("military-animals-bikes", "動物・馬・自転車が入ったキット", "動物・馬・自転車が入ったキット", /動物|乗馬|自転車/, null, [], ["military"]),
	subjectFeature("military-tractors", "トラクター・ブルドーザー・牽引車", "トラクター・ブルドーザー・牽引車", /トラクター|ブルドーザー|牽引車/, null, [], ["military"]),
	subjectFeature("military-wwi", "製品名に「WWI」とあるキット", "製品名に「WWI」とあるもの", /WWI(?!I)/, null, [], ["military"]),
	subjectFeature("aircraft-hellcat-wildcat", "ヘルキャット・ワイルドキャット・バッファロー", "ヘルキャット・ワイルドキャット・バッファロー", /ヘルキャット|ワイルドキャット|マートレット|バッファロー/, null, [], ["aircraft", "italeri"]),
	subjectFeature("aircraft-skyraider", "スカイレイダー", "スカイレイダー", /スカイレイダー/, null, [], ["aircraft", "italeri"]),
	subjectFeature("aircraft-lancaster", "ランカスター", "ランカスター", /ランカスター/, null, [], ["aircraft", "italeri"]),
	subjectFeature("aircraft-beaufighter", "ボーファイター", "ボーファイター", /ボーファイター/, null, [], ["aircraft", "italeri"]),
	subjectFeature("aircraft-swordfish", "ソードフィッシュ", "ソードフィッシュ", /ソードフィッシュ/, /張線/, [], ["aircraft", "italeri"]),
	subjectFeature("aircraft-dornier-335", "ドルニエDo335", "ドルニエDo335", /Do335/, null, [], ["aircraft", "italeri"]),
	subjectFeature("aircraft-gekko", "月光", "月光", /月光/, null, [], ["aircraft"]),
	subjectFeature("aircraft-hayate-raiden-shiden", "疾風・雷電・紫電", "疾風・雷電・紫電", /疾風|雷電|紫電/, null, [], ["aircraft"]),
	subjectFeature("aircraft-betty", "一式陸上攻撃機と百式司令部偵察機", "一式陸上攻撃機と百式司令部偵察機", /一式陸上攻撃機|百式司/, null, [], ["aircraft"]),
	subjectFeature("aircraft-meteor", "ミーティア", "ミーティア", /ミーティア/, null, [], ["aircraft", "italeri"]),
	subjectFeature("aircraft-hornet", "F/A-18 ホーネット", "F/A-18 ホーネット", /F\/A-18/, null, [], ["aircraft", "italeri"]),
	subjectFeature("aircraft-f22-f117", "F-22・YF-22・YF-23・F-117", "F-22・YF-22・YF-23・F-117", /F-117|F-22|YF-2[23]/, null, [], ["aircraft", "italeri"]),
	subjectFeature("aircraft-mirage-rafale", "ミラージュ・ラファールなどフランスの飛行機", "フランスの飛行機", /ミラージュ|ラファール|デヴォアティーヌ/, null, [], ["aircraft", "italeri"]),
	subjectFeature("aircraft-harrier", "ハリアー", "ハリアー", /ハリアー/, /サハリアーナ/, [], ["aircraft", "italeri"]),
	subjectFeature("aircraft-skyhawk-intruder", "スカイホーク・イントルーダー・スカイレイ・コルセアII", "スカイホーク・イントルーダー・スカイレイ・コルセアII", /スカイホーク|イントルーダー|スカイレイ(?!ダー)|コルセアII/, null, [], ["aircraft", "italeri"]),
	subjectFeature("aircraft-airliners-shuttle", "旅客機とスペースシャトル", "旅客機とスペースシャトル", /エンブラエル|スペースシャトル/, null, [], ["aircraft"]),
	subjectFeature("aircraft-german-others", "He219・Ju88・He162・Bf110・Hs129", "He219・Ju88・He162・Bf110・Hs129", /He219|Ju88|He162|Bf110|Hs129/, null, [], ["aircraft", "italeri"]),
	subjectFeature("german-navy-ships", "ドイツ海軍の艦船", "ドイツ海軍の艦船", /ドイツ|Uボート|ビスマルク|ティルピッツ|テルピッツ/, null, [], ["ship"]),
	subjectFeature("jmsdf-ships", "海上自衛隊の艦船", "海上自衛隊の艦船", /海上自衛隊/, null, [], ["ship"]),
	subjectFeature("ship-diorama", "艦船の情景セットと搭載機・兵装セット", "艦船の情景セットと搭載機・兵装セット", /情景|搭載機|艦載機|兵装セット|小艦艇|艦載艇/, null, [], ["ship"]),
	subjectFeature("landcruiser-4wd", "ランドクルーザー・パジェロなどの4WD", "ランドクルーザー・パジェロなど", /ランドクルーザー|パジェロ|ハイラックス|RAV4/, null, [], ["car"]),
	subjectFeature("car-figures", "車とオートバイにそえる人形", "車とオートバイにそえる人形", /フレンズ|モータースポーツチーム|メカニック|ライダー|フィギュアセット/, null, [], ["car", "bike"]),
	// ---- 一緒に使う色
	...["XF-60", "XF-61", "XF-64", "XF-62", "XF-63", "XF-59", "XF-52", "XF-49", "XF-57", "XF-65", "XF-58", "XF-51", "XF-84", "XF-85", "XF-56", "XF-16", "XF-15", "XF-19", "XF-24", "XF-53", "XF-55", "XF-67", "XF-88", "X-10", "X-11", "X-12", "X-18", "X-27", "X-31", "X-32"].map((c) => withFeature(`with-${c.toLowerCase()}`, c)),
	// ---- いま持っている塗料で次に作れるキット(追加)
	nextFeature("next-tiger-late", "35146"),
	nextFeature("next-panther-g-late", "35176"),
	nextFeature("next-panzer4-j", "35181"),
	nextFeature("next-jagdtiger", "35295"),
	nextFeature("next-elefant", "35325"),
	nextFeature("next-nashorn", "35335"),
	nextFeature("next-hummel", "35367"),
	nextFeature("next-wespe", "35358"),
	nextFeature("next-38t", "35369"),
	nextFeature("next-panzer1", "35388"),
	nextFeature("next-kv2", "35375"),
	nextFeature("next-js2", "35289"),
	nextFeature("next-bt7", "35327"),
	nextFeature("next-t34-85-48", "32599"),
	nextFeature("next-pershing", "35254"),
	nextFeature("next-hellcat-m18", "35376"),
	nextFeature("next-m36", "35390"),
	nextFeature("next-sheridan", "35365"),
	nextFeature("next-bradley", "35264"),
	nextFeature("next-m113", "35265"),
	nextFeature("next-challenger2", "35274"),
	nextFeature("next-valentine", "35352"),
	nextFeature("next-somua", "35344"),
	nextFeature("next-leclerc", "35362"),
	nextFeature("next-type90", "35208"),
	nextFeature("next-lav", "35368"),
	nextFeature("next-dragon-wagon", "35230"),
	nextFeature("next-type10-48", "32588"),
	nextFeature("next-ks600", "35384"),
	nextFeature("next-corsair-32", "60327"),
	nextFeature("next-f15j", "61030"),
	nextFeature("next-me262", "61087"),
	nextFeature("next-il2", "61113"),
	nextFeature("next-p38", "61120"),
	nextFeature("next-f4b", "61121"),
	nextFeature("next-wildcat", "61126"),
	nextFeature("next-hien-72", "60789"),
	nextFeature("next-kagero", "78032"),
	nextFeature("next-mini-cooper", "24039"),
	nextFeature("next-gtr-r32", "24341"),
	nextFeature("next-roadster", "24342"),
	nextFeature("next-nsx", "24344"),
	nextFeature("next-ford-gt", "24346"),
	nextFeature("next-gr-supra", "24351"),
	nextFeature("next-lotus-europa", "24358"),
	nextFeature("next-brz", "24362"),
	nextFeature("next-s600", "24340"),
	nextFeature("next-panigale", "14129"),
	nextFeature("next-rc213v", "14130"),
	nextFeature("next-gsx-rr", "14139"),
	nextFeature("next-nsr500", "14121"),
	nextFeature("next-monkey125", "14134"),
	nextFeature("next-africa-twin", "16042"),
	// ---- 2点を作るときの色
	pairFeature("pair-tiger-panther", "タイガーIとパンサー", "35146", "35176"),
	pairFeature("pair-tiger-kingtiger", "タイガーIとキングタイガー", "35146", "35252"),
	pairFeature("pair-panzer4-infantry", "IV号戦車G型とドイツ歩兵", "35378", "35371"),
	pairFeature("pair-tiger-tankmen", "タイガーIとドイツ戦車兵", "35146", "35354"),
	pairFeature("pair-panzer4-70-infantry", "IV号駆逐戦車とドイツ歩兵", "35381", "35382"),
	pairFeature("pair-ks600-mg", "サイドカーKS600とドイツ機関銃チーム", "35384", "35386"),
	pairFeature("pair-m18-us-tankmen", "M18ヘルキャットとアメリカ戦車兵", "35376", "35347"),
	pairFeature("pair-m36-us-scouts", "M36とアメリカ歩兵偵察セット", "35390", "35379"),
	pairFeature("pair-kv2-bt7", "KV-2とBT-7", "35375", "35327"),
	pairFeature("pair-type10-type16", "10式戦車と16式機動戦闘車", "35329", "35383"),
	pairFeature("pair-type10-lav", "10式戦車と軽装甲機動車", "35329", "35368"),
	pairFeature("pair-abrams-leopard2", "エイブラムスとレオパルト2", "35269", "35271"),
	pairFeature("pair-french-tanks", "ソミュアS35とR35", "35344", "35373"),
	pairFeature("pair-zero-corsair", "零戦二二型とコルセア", "61108", "60327"),
	pairFeature("pair-zero-wildcat", "零戦二二型とワイルドキャット", "61108", "61126"),
	pairFeature("pair-spitfire-bf109", "スピットファイアMk.IとBf109E", "61119", "61050"),
	pairFeature("pair-f14-f4", "F-14AとF-4B", "61114", "61121"),
	pairFeature("pair-hien-zero", "飛燕と零戦二二型", "61115", "61108"),
	pairFeature("pair-f35a-f35b", "F-35AとF-35B", "61124", "61125"),
	pairFeature("pair-gr86-gr-supra", "GR86とGRスープラ", "24361", "24351"),
	pairFeature("pair-gr86-brz", "GR86とBRZ", "24361", "24362"),
	pairFeature("pair-240zg-hakosuka", "240ZGとスカイライン2000GT-R", "24360", "24194"),
	pairFeature("pair-z-old-new", "240ZGとフェアレディZ(RZ34)", "24360", "24363"),
	pairFeature("pair-lotus", "スーパー7とロータス ヨーロッパ", "24357", "24358"),
	pairFeature("pair-ninja-panigale", "Ninja H2 CARBONとパニガーレS", "14136", "14129"),
	pairFeature("pair-rc213v-gsxrr", "RC213VとGSX-RR", "14130", "14139"),
	pairFeature("pair-monkey-dax", "モンキー125とダックス125", "14134", "14142"),
	// ---- 使う色の見比べ(追加)
	compareFeature("compare-jagdpanther-elefant", "ヤークトパンサー・エレファント・ヤークトタイガー", "military", /エレファント|ヤーク/),
	compareFeature("compare-soviet-medium", "T-34・BT-7", "military", /T-?34|BT-/),
	compareFeature("compare-french", "フランスの戦車と車両", "military", /フランス|ソミュア/),
	compareFeature("compare-german-infantry", "ドイツ歩兵・戦車兵の人形", "military", /ドイツ.*(歩兵|機関銃|戦車兵)/),
	compareFeature("compare-us-light-tanks", "スチュアート・パーシング", "military", /スチュアート|パーシング/),
	compareFeature("compare-german-spg", "ナースホルン・フンメル・ヴェスペ", "military", /ナースホルン|フンメル|ヴェスペ/),
	compareFeature("compare-jp-aircraft", "日本の戦闘機", "aircraft", /飛燕|零式艦上戦闘機|疾風/, /くろがね/),
	compareFeature("compare-toyota", "トヨタ車", "car", /トヨタ/, /ハイエース/),
	compareFeature("compare-honda-cars", "Hondaの車", "car", /Honda/),
	compareFeature("compare-mazda", "マツダ車", "car", /マツダ/),
	compareFeature("compare-mercedes", "メルセデス", "car", /メルセデス/),
	compareFeature("compare-ford", "フォード車", "car", /フォード/),
	compareFeature("compare-lotus", "ロータス", "car", /ロータス/),
	compareFeature("compare-supra", "スープラ", "car", /スープラ/),
	// ---- 一緒に使う色(追加)
	...["XF-1", "XF-2", "XF-7", "XF-10", "XF-3", "XF-5", "XF-22", "XF-6", "XF-8", "XF-69", "XF-89", "XF-90", "XF-50", "X-1", "X-2", "X-5", "X-6", "X-7", "X-8", "X-13", "X-14", "X-23", "X-25", "X-26"].map((c) => withFeature(`with-${c.toLowerCase()}`, c)),
	// ---- よく使うラッカー塗料・スプレー
	kindStarter("lp-starter-german", "ドイツの戦車と車両", "lp", (r) => r.g === "military" && /^ドイツ(?!連邦)/.test(bareName(r)) && !FIG.test(r.n)),
	kindStarter("lp-starter-us", "アメリカの戦車と車両", "lp", (r) => r.g === "military" && /^アメリカ/.test(bareName(r)) && !FIG.test(r.n)),
	kindStarter("lp-starter-aircraft", "飛行機", "lp", (r) => r.g === "aircraft"),
	kindStarter("lp-starter-cars", "カーモデル", "lp", (r) => r.g === "car"),
	kindStarter("lp-starter-bikes", "オートバイ", "lp", (r) => r.g === "bike"),
	kindStarter("spray-starter-military", "ミリタリー", "spray", (r) => r.g === "military"),
	kindStarter("spray-starter-aircraft", "飛行機", "spray", (r) => r.g === "aircraft"),
	kindStarter("spray-starter-cars", "カーモデル", "spray", (r) => r.g === "car"),
	kindStarter("spray-starter-bikes", "オートバイ", "spray", (r) => r.g === "bike"),
	// ---- よく使う10色
	basicFeature("basic10-german-35", "1/35のドイツの戦車と車両", (r) => r.catId === 103020 && /^ドイツ(?!連邦)/.test(bareName(r)) && !FIG.test(r.n)),
	basicFeature("basic10-us-35", "1/35のアメリカの戦車と車両", (r) => r.catId === 103020 && /^アメリカ/.test(bareName(r)) && !FIG.test(r.n)),
	basicFeature("basic10-military-48", "1/48の戦車と車両", (r) => r.catId === 103040 && (!FIG.test(r.n) || /歩兵戦車/.test(r.n))),
	basicFeature("basic10-aircraft-48", "1/48の飛行機", (r) => r.catId === 104030),
	basicFeature("basic10-cars-24", "1/24のカーモデル", (r) => r.catId === 101050),
	basicFeature("basic10-bikes-12", "1/12のオートバイ", (r) => r.catId === 102030),
	// ---- 国別の名簿
	countryFeature("list-german-35", "1/35 ミリタリーミニチュアのドイツのキット", 103020, /^ドイツ/),
	countryFeature("list-us-35", "1/35 ミリタリーミニチュアのアメリカのキット", 103020, /^アメリカ/),
	countryFeature("list-british-35", "1/35 ミリタリーミニチュアのイギリスのキット", 103020, /^イギリス/),
	countryFeature("list-soviet-35", "1/35 ミリタリーミニチュアのソビエト・ロシアのキット", 103020, /^((旧)?ソビエト|ロシア)/),
	countryFeature("list-japan-35", "1/35 ミリタリーミニチュアの日本のキット", 103020, /^(日本|陸上自衛隊)/),
	countryFeature("list-german-48", "1/48 ミリタリーミニチュアのドイツのキット", 103040, /^ドイツ/),
	countryFeature("list-us-48", "1/48 ミリタリーミニチュアのアメリカのキット", 103040, /^アメリカ/),
	countryFeature("list-british-48", "1/48 ミリタリーミニチュアのイギリスのキット", 103040, /^イギリス/),
	countryFeature("list-soviet-48", "1/48 ミリタリーミニチュアのソビエト・ロシアのキット", 103040, /^((旧)?ソビエト|ロシア)/),
	countryFeature("list-us-700", "1/700 ウォーターラインのアメリカの艦", 105030, /^アメリカ/),
	countryFeature("list-british-700", "1/700 ウォーターラインのイギリスの艦", 105030, /^イギリス/),
	countryFeature("list-japan-700", "1/700 ウォーターラインの日本の艦", 105030, /^日本/),
	// ---- ラッカー塗料で次に作れるキット
	...[["tiger-late", "35146"], ["king-tiger", "35164"], ["panther-g-late", "35176"], ["panzer4-j", "35181"], ["panzer4-f", "35374"], ["marder1", "35370"], ["hummel", "35367"], ["kettenkrad", "35377"], ["sherman", "35190"], ["abrams", "35269"], ["bradley", "35264"], ["leopard2", "35271"], ["challenger2", "35274"], ["leclerc", "35362"], ["type90", "35208"], ["lav", "35368"], ["t55-48", "32598"], ["bf109e", "61063"], ["me262", "61087"], ["f16cj", "61098"], ["f14a", "61114"], ["f14d", "61118"], ["spitfire1", "61119"], ["f4b", "61121"], ["240zg", "24360"], ["gr86", "24361"], ["rz34", "24363"], ["porsche-gt3rs", "24370"], ["prelude", "24373"], ["senna", "24355"], ["lotus-europa", "24358"], ["cbr1000rrr", "14138"], ["superleggera", "14140"], ["cb1000f", "14144"]].map(([s, it]) => lpNextFeature(`lp-next-${s}`, it)),
	// ---- LPの色と一緒に使う色
	...["LP-1", "LP-2", "LP-3", "LP-4", "LP-5", "LP-11", "LP-19", "LP-27", "LP-28", "LP-30", "LP-38", "LP-52", "LP-53", "LP-54", "LP-55", "LP-56", "LP-57", "LP-61", "LP-62", "LP-63", "LP-65", "LP-66", "LP-73", "LP-74", "LP-75"].map((c) => lpWithFeature(`with-${c.toLowerCase()}`, c)),
	// ---- 缶スプレー1色ごと
	...["TS-1", "TS-2", "TS-3", "TS-4", "TS-5", "TS-6", "TS-8", "TS-14", "TS-17", "TS-21", "TS-26", "TS-28", "TS-29", "TS-30", "TS-38", "TS-40", "TS-45", "TS-46", "TS-47", "TS-61", "TS-63", "TS-76", "AS-12", "AS-26"].map((c) => sprayFeature(`can-${c.toLowerCase()}`, c)),
	// ---- 名簿の記事がなかったシリーズ
	shelfFeature("shelf-mm48-finished", "1/48 MMコレクション(完成品)", (r) => r.catId === 103045, "完成品のシリーズです。"),
	shelfFeature("shelf-mm35-figure-finished", "1/35 MM フィギュアコレクション(完成品)", (r) => r.catId === 103025, "完成品のシリーズです。"),
	shelfFeature("shelf-masterwork-cars", "マスターワークコレクションのカーモデル(完成品)", (r) => /マスターワーク/.test(r.cat) && r.g === "car", "完成品のシリーズです。"),
	shelfFeature("shelf-masterwork-bikes", "マスターワークコレクションのオートバイ(完成品)", (r) => /マスターワーク/.test(r.cat) && r.g === "bike", "完成品のシリーズです。"),
	shelfFeature("shelf-masterwork-aircraft", "マスターワークコレクションの飛行機", (r) => /マスターワーク/.test(r.cat) && r.g === "aircraft", "完成品と半完成品のシリーズです。"),
	shelfFeature("shelf-military-collection", "ミリタリーコレクション", (r) => r.catId === 103060),
	shelfFeature("shelf-big-tank-16", "1/16 ビッグタンクシリーズ", (r) => r.cat === "1/16 ビッグタンクシリーズ"),
	shelfFeature("shelf-figure-16", "1/16 ワールドフィギュアシリーズ", (r) => r.cat === "1/16 ワールドフィギュアシリーズ"),
	shelfFeature("shelf-tank-25", "1/25 戦車シリーズ", (r) => r.catId === 103090),
	shelfFeature("shelf-propeller-action", "1/48 プロペラアクションシリーズ", (r) => r.catId === 104035),
	shelfFeature("shelf-combat-plane-100", "1/100 コンバットプレーンシリーズ", (r) => r.catId === 104050),
	shelfFeature("shelf-special-project", "スケール特別企画", (r) => r.cat === "スケール特別企画"),
	shelfFeature("shelf-parts-panel", "パーツパネルコレクション", (r) => r.cat === "パーツパネルコレクション"),
	shelfFeature("shelf-tank-35-single", "1/35 戦車シリーズ(シングル)", (r) => r.catId === 103010),
	shelfFeature("shelf-mini-tank-48", "1/48 走るミニタンクシリーズ", (r) => r.catId === 103080),
	shelfFeature("shelf-italeri-35", "イタレリの1/35ミリタリー", (r) => r.cat === "イタレリ 1/35ミリタリー", "タミヤが扱うイタレリのキットです。"),
	shelfFeature("shelf-italeri-72-aircraft", "イタレリの1/72飛行機", (r) => /イタレリ 1\/72(飛行機|航空機)/.test(r.cat), "タミヤが扱うイタレリのキットです。"),
	shelfFeature("shelf-italeri-48-aircraft", "イタレリの1/48飛行機", (r) => r.cat === "イタレリ 1/48飛行機", "タミヤが扱うイタレリのキットです。"),
	shelfFeature("shelf-tamiya-italeri", "タミヤイタレリシリーズ", (r) => r.cat === "タミヤイタレリシリーズ"),
	shelfFeature("shelf-parts-car", "カーモデル用のディテールアップパーツ", (r) => r.catId === 101060),
	shelfFeature("shelf-parts-bike", "オートバイ用のディテールアップパーツ", (r) => r.catId === 102050),
	shelfFeature("shelf-parts-military", "ミリタリー用のディテールアップパーツ", (r) => r.catId === 103070),
	shelfFeature("shelf-parts-aircraft", "飛行機用のディテールアップパーツ", (r) => /ディテールアップパーツ\(飛行機/.test(r.cat)),
	shelfFeature("shelf-parts-ship", "艦船用のディテールアップパーツ", (r) => r.catId === 105040),
	// ---- 2点を作るときの色(追加)
	pairFeature("pair-tiger-early-late", "タイガーIの初期型と後期型", "35216", "35146"),
	pairFeature("pair-panther-d-g", "パンサーD型とG後期型", "35345", "35176"),
	pairFeature("pair-panzer4-f-g", "IV号戦車F型とG型", "35374", "35378"),
	pairFeature("pair-panzer4-h-j", "IV号戦車H型とJ型", "35209", "35181"),
	pairFeature("pair-70v-70a", "IV号駆逐戦車の(V)と(A)", "35340", "35381"),
	pairFeature("pair-marder1-3m", "マーダーIとマーダーIIIM", "35370", "35364"),
	pairFeature("pair-hummel-nashorn", "フンメルとナースホルン", "35367", "35335"),
	pairFeature("pair-wespe-hummel", "ヴェスペとフンメル", "35358", "35367"),
	pairFeature("pair-elefant-jagdtiger", "エレファントとヤークトタイガー", "35325", "35295"),
	pairFeature("pair-38t-panzer1", "38(t)戦車とI号戦車", "35369", "35388"),
	pairFeature("pair-kettenkrad-infantry", "ケッテンクラートとドイツ歩兵", "35377", "35382"),
	pairFeature("pair-pak38-infantry", "Pak38とドイツ歩兵", "35392", "35371"),
	pairFeature("pair-schwimmwagen-ks600", "シュビムワーゲンとサイドカーKS600", "35393", "35384"),
	pairFeature("pair-kv1-kv2", "KV-1とKV-2", "35372", "35375"),
	pairFeature("pair-su76-kv1", "SU-76MとKV-1", "35348", "35372"),
	pairFeature("pair-sherman-m10", "イージーエイトとM10", "35346", "35350"),
	pairFeature("pair-m10-achilles", "M10とアキリーズ", "35350", "35366"),
	pairFeature("pair-m18-m36", "M18とM36", "35376", "35390"),
	pairFeature("pair-stuart-scoutcar", "スチュアートとM3A1スカウトカー", "35360", "35363"),
	pairFeature("pair-sheridan-m151", "シェリダンとM151A1", "35365", "35334"),
	pairFeature("pair-bradley-m113", "ブラッドレーとM113", "35264", "35265"),
	pairFeature("pair-abrams-bradley", "エイブラムスとブラッドレー", "35269", "35264"),
	pairFeature("pair-archer-valentine", "アーチャーとバレンタイン", "35356", "35352"),
	pairFeature("pair-comet-achilles", "コメットとアキリーズ", "35380", "35366"),
	pairFeature("pair-type90-type10", "90式戦車と10式戦車", "35208", "35329"),
	pairFeature("pair-leopard2-leclerc", "レオパルト2とルクレール", "35271", "35362"),
	pairFeature("pair-challenger2-abrams", "チャレンジャー2とエイブラムス", "35274", "35269"),
	pairFeature("pair-t55-t3485-48", "1/48のT-55とT-34-85", "32598", "32599"),
	pairFeature("pair-f14a-f14d", "F-14AとF-14D", "61114", "61118"),
	pairFeature("pair-f16cj-f16n", "F-16CJとF-16C/N", "61098", "61106"),
	pairFeature("pair-f35b-f35c", "F-35BとF-35C", "61125", "61127"),
	pairFeature("pair-bf109e-g", "Bf109EとBf109G-6", "61063", "61117"),
	pairFeature("pair-bf109g-p38", "Bf109G-6とP-38", "61117", "61120"),
	pairFeature("pair-me262-bf109g", "Me262とBf109G-6", "61087", "61117"),
	pairFeature("pair-zero-22-52", "零戦二二型と五二型", "61108", "61103"),
	pairFeature("pair-il2-bf109g", "IL-2とBf109G-6", "61113", "61117"),
	pairFeature("pair-hakosuka-r32", "スカイライン2000GT-RとR32", "24194", "24341"),
	pairFeature("pair-roadster-s2000", "ロードスターとS2000", "24342", "24245"),
	pairFeature("pair-nsx-supra", "NSXとGRスープラ", "24344", "24351"),
	pairFeature("pair-fordgt-senna", "フォードGTとマクラーレン セナ", "24346", "24355"),
	pairFeature("pair-mustang-amg", "マスタングGT4とAMG GT3", "24354", "24345"),
	pairFeature("pair-porsche-934-gt3rs", "ポルシェ934と911 GT3 RS", "24328", "24370"),
	pairFeature("pair-s600-toyoda", "S600とトヨダAA型", "24340", "24339"),
	pairFeature("pair-cbr-r1m", "CBR1000RR-RとYZF-R1M", "14138", "14133"),
	pairFeature("pair-h2r-h2carbon", "Ninja H2RとH2 CARBON", "14131", "14136"),
	pairFeature("pair-nsr500-rc213v", "NSR500とRC213V", "14121", "14130"),
	// ---- 次に作れるキット(残りの定番キット)
	...["12031", "14066", "14132", "14133", "14135", "14136", "14137", "14140", "14142", "24145", "24186", "24235", "24245", "24247", "24279", "24281", "24323", "24324", "24328", "24335", "24338", "24339", "24345", "24348", "24349", "24353", "24354", "24355", "24356", "24357", "24364", "24367", "32547", "32587", "32589", "32590", "32591", "32592", "32593", "32594", "32595", "32596", "32597", "32598", "32600", "32601", "32602", "32603", "32604", "32605", "32606", "32607", "35108", "35160", "35161", "35169", "35170", "35194", "35209", "35218", "35227", "35247", "35248", "35252", "35269", "35271", "35321", "35330", "35331", "35334", "35336", "35339", "35340", "35341", "35343", "35347", "35348", "35351", "35356", "35357", "35359", "35363", "35364", "35366", "35371", "35373", "35378", "35381", "35382", "35386", "35392", "35393", "35394", "60790", "60792", "60793", "60794", "60795", "61050", "61063", "61101", "61106", "61108", "61118", "61122", "61123", "61125", "61127", "61128"].map((it) => nextFeature(`next-${it}`, it)),
	...["12031", "14133", "14136", "14139", "24346", "24351", "24354", "24356", "24357", "24362", "24364", "32597", "32599", "35160", "35161", "35169", "35170", "35194", "35209", "35216", "35218", "35230", "35248", "35252", "35254", "35265", "35295", "35325", "35364", "35366", "35369", "35372", "35378", "60792", "60794", "61101", "61124", "61125", "61127", "78032"].map((it) => lpNextFeature(`lp-next-${it}`, it)),
	// ---- 一緒に使う色(残り)
	...["X-9", "X-3", "X-19", "X-4", "X-21", "XF-66", "XF-20", "X-28", "XF-23", "XF-9", "XF-54", "XF-26", "XF-4", "XF-25", "XF-68"].map((c) => withFeature(`with-${c.toLowerCase()}`, c)),
	...["LP-79", "LP-8", "LP-70", "LP-34", "LP-59", "LP-37"].map((c) => lpWithFeature(`with-${c.toLowerCase()}`, c)),
	// ---- 缶スプレーで次にそろうキット
	...["12031", "14129", "14130", "14132", "14133", "14134", "14135", "14136", "14138", "14139", "14140", "14142", "14144", "16042", "24145", "24229", "24245", "24323", "24324", "24338", "24341", "24345", "24348", "24349", "24351", "24355", "24357", "24358", "24360", "24361", "24362", "24363", "24370", "24373", "35164", "35252", "35264", "35265", "35269", "35362", "60327", "60795", "61087", "61098", "61101", "61106", "61108", "61114", "61118", "61121", "61122", "61126"].map((it) => sprayNextFeature(`spray-next-${it}`, it)),
	// ---- 2点を作るときの色(残り)
	pairFeature("pair-86-brz", "トヨタ86とスバルBRZ", "24323", "24324"),
	pairFeature("pair-mini-morris-austin", "モーリスとオースチンのミニクーパー1275S", "24039", "24235"),
	pairFeature("pair-cb750f-custom", "CB750FとCB750F・カスタムチューン", "14006", "14066"),
	pairFeature("pair-panigale-tricolore-v4", "パニガーレS トリコローレとスーパーレッジェーラV4", "14132", "14140"),
	pairFeature("pair-porsche-gt1-gt2", "ポルシェ911 GT1と911 GT2", "24186", "24247"),
	pairFeature("pair-porsche-turbo-gt3", "ポルシェ911ターボ'88と911 GT3", "24279", "24229"),
	pairFeature("pair-street-custom", "240Zとスカイライン2000GT-Rのストリートカスタム", "24367", "24335"),
	pairFeature("pair-z-heritage-rz34", "フェアレディZ Heritage editionとRZ34", "24348", "24363"),
	pairFeature("pair-roadster-rf", "ロードスターとロードスターRF", "24342", "24353"),
	pairFeature("pair-300sl-amg-gt3", "メルセデス・ベンツ300SLとAMG GT3", "24338", "24345"),
	pairFeature("pair-leopard2a7v-35-48", "1/35と1/48のレオパルト2 A7V", "35387", "32607"),
	pairFeature("pair-type10-type16-48", "1/48の10式戦車と16式機動戦闘車", "32588", "32596"),
	pairFeature("pair-type10-lav-48", "1/48の10式戦車と軽装甲機動車", "32588", "32590"),
	pairFeature("pair-abrams-tusk-iraq", "エイブラムスのTUSK IIとイラク戦仕様", "35326", "35269"),
	pairFeature("pair-kingtiger-henschel-porsche", "キングタイガーのヘンシェル砲塔とポルシェ砲塔", "35164", "35169"),
	pairFeature("pair-tiger-mid-africa", "タイガーIの中期生産型と極初期生産型(アフリカ仕様)", "35194", "35227"),
	pairFeature("pair-panther-g-early-late", "パンサーGの初期型と後期型", "35170", "35176"),
	pairFeature("pair-t62-t72", "T-62AとT72M1", "35108", "35160"),
	pairFeature("pair-js2-js3", "JS-2とJS3", "35289", "35211"),
	pairFeature("pair-cargo-dragon-wagon", "2 1/2トンカーゴトラックとドラゴン・ワゴン", "35218", "35230"),
	pairFeature("pair-m42-m40", "M42ダスターとM40ビッグショット", "35161", "35351"),
	pairFeature("pair-f35a-f35b-72", "1/72のF-35AとF-35B", "60792", "60793"),
	pairFeature("pair-f35b-f35c-72", "1/72のF-35BとF-35C", "60793", "60794"),
	pairFeature("pair-f14a-late-f14d", "F-14A(後期型)発艦セットとF-14D", "61122", "61118"),
	pairFeature("pair-bf109g6-late-p38j", "Bf109 G-6後期生産型とP-38J", "61128", "61123"),
	pairFeature("pair-f15j-f16c", "F-15JとF-16C", "61030", "61101"),
	pairFeature("pair-hien-bf109-72", "1/72の飛燕とBf109 G-6", "60789", "60790"),
	pairFeature("pair-elefant-nashorn-48", "1/48のエレファントとナースホルン", "32589", "32600"),
	pairFeature("pair-tiger-panther-48", "1/48のタイガーIとパンサーD型", "32603", "32597"),
	pairFeature("pair-m5a1-m8-48", "1/48のM5A1スチュアートとM8自走榴弾砲", "32606", "32604"),
	// ---- よく使う色・生産休止・見比べ(追加)
	basicFeature("basic10-soviet-35", "1/35のソビエト・ロシアの戦車と車両", (r) => r.catId === 103020 && /^((旧)?ソビエト|ロシア)/.test(bareName(r)) && !FIG.test(r.n)),
	basicFeature("basic10-figures-35", "1/35の人形", (r) => r.catId === 103020 && FIG.test(r.n) && !/歩兵戦車|付き/.test(r.n)),
	basicFeature("basic10-ships-700", "1/700の艦船", (r) => r.catId === 105030),
	starterFeature("starter-ships-700", "1/700の艦船", (r) => r.catId === 105030),
	starterFeature("starter-cars-12", "1/12のカーモデル", (r) => r.catId === 101010),
	starterFeature("starter-german-figures", "ドイツの人形", (r) => r.g === "military" && FIG.test(r.n) && /ドイツ/.test(r.n)),
	kindStarter("lp-starter-soviet", "ソビエト・ロシアの戦車と車両", "lp", (r) => r.g === "military" && /^((旧)?ソビエト|ロシア)/.test(bareName(r)) && !FIG.test(r.n)),
	kindStarter("lp-starter-aircraft-48", "1/48の飛行機", "lp", (r) => r.catId === 104030),
	discontinuedFeature("discontinued-32-aircraft", "1/32 エアークラフト", (r) => r.catId === 104010),
	discontinuedFeature("discontinued-italeri", "イタレリのキット", (r) => r.g === "italeri" && !/カタログ/.test(r.cat)),
	discontinuedFeature("discontinued-parts", "ディテールアップパーツ", (r) => /ディテールアップ/.test(r.cat)),
	discontinuedFeature("discontinued-masterwork", "マスターワークコレクション", (r) => /マスターワーク/.test(r.cat)),
	discontinuedFeature("discontinued-mm48-finished", "1/48 MMコレクション(完成品)", (r) => r.catId === 103045),
	discontinuedFeature("discontinued-special", "スケール限定商品", (r) => r.cat === "スケール限定商品"),
	compareFeature("compare-nissan", "ニッサン車", "car", /ニッサン|NISSAN|日産/),
	compareFeature("compare-subaru", "スバル車", "car", /スバル|SUBARU/),
	compareFeature("compare-mini", "ミニクーパー", "car", /ミニ ?クーパー/),
	compareFeature("compare-t55-t72", "T-55・T-62・T-72", "military", /T-?(55|62|72)/),
	compareFeature("compare-matilda-valentine", "マチルダ・バレンタイン", "military", /マチルダ|バレンタイン/),
	compareFeature("compare-us-figures", "アメリカの人形", "military", /アメリカ.*(歩兵|兵士|戦車兵)/),
	// ---- 2点を作るときの色(さらに追加)
	pairFeature("pair-48-tankcrew-infantry", "1/48のドイツ戦車兵野戦整備セットとドイツ歩兵セット", "32547", "32602"),
	pairFeature("pair-48-sturmtiger-tiger", "1/48のストームタイガーとタイガーI初期生産型", "32591", "32603"),
	pairFeature("pair-48-ss100-infantry", "1/48のSS-100とドイツ歩兵セット", "32593", "32602"),
	pairFeature("pair-48-armoured-car-churchill", "1/48のイギリス7トン装甲車とチャーチル クロコダイル", "32587", "32594"),
	pairFeature("pair-48-ambulance-armoured-car", "1/48のイギリス野戦救急車と7トン装甲車", "32605", "32587"),
	pairFeature("pair-48-abrams-easy8", "1/48のエイブラムスとイージーエイト", "32592", "32595"),
	pairFeature("pair-48-abrams-challenger2", "1/48のエイブラムスとチャレンジャー2", "32592", "32601"),
	pairFeature("pair-sherman-early-easy8-korea", "シャーマン初期型とイージーエイト(朝鮮戦争)", "35190", "35359"),
	pairFeature("pair-pershing-easy8-korea", "パーシングとイージーエイト(朝鮮戦争)", "35254", "35359"),
	pairFeature("pair-marder3-brummbar", "マーダーIIIとブルムベア後期型", "35248", "35353"),
	pairFeature("pair-field-kitchen-afrika", "ドイツ野戦炊事セットとアフリカ軍団空軍砲兵セット", "35247", "35343"),
	pairFeature("pair-simca-rso", "シムカ5とRSO/01", "35321", "35394"),
	pairFeature("pair-goliath-infantry", "ゴリアテセットとドイツ歩兵", "35357", "35371"),
	pairFeature("pair-gamagoat-cargo", "ガマゴートと2 1/2トンカーゴトラック", "35330", "35218"),
	pairFeature("pair-gpa-cargo", "フォードGPAと2 1/2トンカーゴトラック", "35336", "35218"),
	pairFeature("pair-type1-officers", "一式砲戦車と日本陸軍将校セット", "35331", "35341"),
	pairFeature("pair-t55-t62", "T-55AとT-62A", "35257", "35108"),
	pairFeature("pair-abrams-tusk-leopard2a7v", "エイブラムスTUSK IIとレオパルト2 A7V", "35326", "35387"),
	pairFeature("pair-f14d-72-48", "1/72と1/48のF-14D", "60795", "61118"),
	pairFeature("pair-bf109g6-48-72", "1/48と1/72のBf109 G-6", "61128", "60790"),
	pairFeature("pair-p38-p38j", "P-38F/GとP-38J", "61120", "61123"),
	pairFeature("pair-f35a-72-48", "1/72と1/48のF-35A", "60792", "61124"),
	pairFeature("pair-porsche-gt1-gt3rs", "ポルシェ911 GT1と911 GT3 RS", "24186", "24370"),
	pairFeature("pair-impreza-wrc-brz", "インプレッサWRCとBRZ(ZD8)", "24281", "24362"),
	pairFeature("pair-ts050-911gt1", "TS050 HYBRIDとポルシェ911 GT1", "24349", "24186"),
	pairFeature("pair-t50-senna", "GMA T.50とマクラーレン セナ", "24364", "24355"),
	pairFeature("pair-240z-custom-240zg", "240Zストリートカスタムと240ZG", "24367", "24360"),
	pairFeature("pair-hakosuka-custom-original", "スカイライン2000GT-Rのストリートカスタムとノーマル", "24335", "24194"),
	pairFeature("pair-mini-12-24", "1/12と1/24のミニクーパー", "12031", "24039"),
	pairFeature("pair-kagero-hammann", "陽炎とハムマン", "78032", "31911"),
	pairFeature("pair-ibuki-mogami", "空母いぶきと護衛艦もがみ", "25413", "31037"),
	// ---- 道具:ディスプレイケース
	toolFeature("tool-display-case", "ディスプレイケース", /ディスプレイケース/, "大きさごとの点数とあわせて並べました"),
	// ---- 挙がるキットが少なめの色(8点以上)
	...["X-16", "XF-27", "XF-71"].map((c) => withFeature(`with-${c.toLowerCase()}`, c, 8)),
	...["LP-21", "LP-7", "LP-48", "LP-72", "LP-60", "LP-20", "LP-36", "LP-58", "LP-29"].map((c) => lpWithFeature(`with-${c.toLowerCase()}`, c, 8)),
	...["TS-15", "TS-49", "TS-51", "TS-34", "TS-73", "TS-65", "TS-42", "TS-50", "AS-5", "TS-62", "AS-16", "TS-90", "TS-91"].map((c) => sprayFeature(`can-${c.toLowerCase()}`, c, 7)),
	// ---- 次に作るなら(色が少なめの定番キット)
	...["14006", "24229", "24363", "31037", "31911", "35211", "35353", "35354", "35379"].map((it) => nextFeature(`next-${it}`, it, 7)),
	...["24348", "24349", "24353", "32596", "35227", "35257", "35289", "35363", "35365", "60790", "61117", "61122"].map((it) => lpNextFeature(`lp-next-${it}`, it, 6)),
	...["14006", "14100", "14121", "14131", "24039", "24194", "24235", "24247", "24346", "24353", "24354", "25413", "32511", "32518", "32589", "32591", "32593", "35169", "35170", "35176", "35190", "35271", "35295", "35325", "35335", "35340", "35345", "35353", "35364", "35369", "35387", "60793", "61119", "61120"].map((it) => sprayNextFeature(`spray-next-${it}`, it, 3)),
	// ---- 発売の年代ごと
	feature(`new-kits-1999`, `1999年に発売のタミヤ スケールモデル(${yearKits(1999).length}点)`, `タミヤ公式の製品ページで発売日が1999年のスケールモデル${yearKits(1999).length}点を、ジャンル別・発売日順に並べました。再販も含みます。`, "history", [], yearBody(1999)),
	feature(`new-kits-1998`, `1998年に発売のタミヤ スケールモデル(${yearKits(1998).length}点)`, `タミヤ公式の製品ページで発売日が1998年のスケールモデル${yearKits(1998).length}点を、ジャンル別・発売日順に並べました。再販も含みます。`, "history", [], yearBody(1998)),
	feature(`new-kits-1997`, `1997年に発売のタミヤ スケールモデル(${yearKits(1997).length}点)`, `タミヤ公式の製品ページで発売日が1997年のスケールモデル${yearKits(1997).length}点を、ジャンル別・発売日順に並べました。再販も含みます。`, "history", [], yearBody(1997)),
	feature(`new-kits-1996`, `1996年に発売のタミヤ スケールモデル(${yearKits(1996).length}点)`, `タミヤ公式の製品ページで発売日が1996年のスケールモデル${yearKits(1996).length}点を、ジャンル別・発売日順に並べました。再販も含みます。`, "history", [], yearBody(1996)),
	feature(`new-kits-1995`, `1995年に発売のタミヤ スケールモデル(${yearKits(1995).length}点)`, `タミヤ公式の製品ページで発売日が1995年のスケールモデル${yearKits(1995).length}点を、ジャンル別・発売日順に並べました。再販も含みます。`, "history", [], yearBody(1995)),
	feature(`new-kits-1994`, `1994年に発売のタミヤ スケールモデル(${yearKits(1994).length}点)`, `タミヤ公式の製品ページで発売日が1994年のスケールモデル${yearKits(1994).length}点を、ジャンル別・発売日順に並べました。再販も含みます。`, "history", [], yearBody(1994)),
	feature(`new-kits-1993`, `1993年に発売のタミヤ スケールモデル(${yearKits(1993).length}点)`, `タミヤ公式の製品ページで発売日が1993年のスケールモデル${yearKits(1993).length}点を、ジャンル別・発売日順に並べました。再販も含みます。`, "history", [], yearBody(1993)),
	decadeFeature("new-kits-1970s", "タミヤ スケールモデル", () => true, 1970, 1979),
	decadeFeature("new-kits-1980s", "タミヤ スケールモデル", () => true, 1980, 1989),
	decadeFeature("new-kits-1990-1992", "タミヤ スケールモデル", () => true, 1990, 1992),
	decadeFeature("decade-mm35-1970s", "1/35 ミリタリーミニチュアシリーズ", (r) => r.catId === 103020, 1970, 1979),
	decadeFeature("decade-mm35-1980s", "1/35 ミリタリーミニチュアシリーズ", (r) => r.catId === 103020, 1980, 1989),
	decadeFeature("decade-mm35-1990s", "1/35 ミリタリーミニチュアシリーズ", (r) => r.catId === 103020, 1990, 1999),
	decadeFeature("decade-mm35-2000s", "1/35 ミリタリーミニチュアシリーズ", (r) => r.catId === 103020, 2000, 2009),
	decadeFeature("decade-mm35-2010s", "1/35 ミリタリーミニチュアシリーズ", (r) => r.catId === 103020, 2010, 2019),
	decadeFeature("decade-mm35-2020s", "1/35 ミリタリーミニチュアシリーズ", (r) => r.catId === 103020, 2020, 2029),
	decadeFeature("decade-car24-1980s", "1/24 スポーツカーシリーズ", (r) => r.catId === 101050, 1980, 1989),
	decadeFeature("decade-car24-1990s", "1/24 スポーツカーシリーズ", (r) => r.catId === 101050, 1990, 1999),
	decadeFeature("decade-car24-2000s", "1/24 スポーツカーシリーズ", (r) => r.catId === 101050, 2000, 2009),
	decadeFeature("decade-car24-2010s", "1/24 スポーツカーシリーズ", (r) => r.catId === 101050, 2010, 2019),
	decadeFeature("decade-car24-2020s", "1/24 スポーツカーシリーズ", (r) => r.catId === 101050, 2020, 2029),
	decadeFeature("decade-bike12-1980s", "1/12 オートバイシリーズ", (r) => r.catId === 102030, 1980, 1989),
	decadeFeature("decade-bike12-1990s", "1/12 オートバイシリーズ", (r) => r.catId === 102030, 1990, 1999),
	decadeFeature("decade-bike12-2000s", "1/12 オートバイシリーズ", (r) => r.catId === 102030, 2000, 2009),
	decadeFeature("decade-bike12-2010s", "1/12 オートバイシリーズ", (r) => r.catId === 102030, 2010, 2019),
	decadeFeature("decade-bike12-2020s", "1/12 オートバイシリーズ", (r) => r.catId === 102030, 2020, 2029),
	decadeFeature("decade-wl700-1970s", "1/700 ウォーターラインシリーズ", (r) => r.catId === 105030, 1970, 1979),
	decadeFeature("decade-wl700-1990s", "1/700 ウォーターラインシリーズ", (r) => r.catId === 105030, 1990, 1999),
	decadeFeature("decade-wl700-2000s", "1/700 ウォーターラインシリーズ", (r) => r.catId === 105030, 2000, 2009),
	decadeFeature("decade-wl700-2010s", "1/700 ウォーターラインシリーズ", (r) => r.catId === 105030, 2010, 2019),
	decadeFeature("decade-mm48-2000s", "1/48 ミリタリーミニチュアシリーズ", (r) => r.catId === 103040, 2000, 2009),
	decadeFeature("decade-mm48-2010s", "1/48 ミリタリーミニチュアシリーズ", (r) => r.catId === 103040, 2010, 2019),
	decadeFeature("decade-mm48-2020s", "1/48 ミリタリーミニチュアシリーズ", (r) => r.catId === 103040, 2020, 2029),
	decadeFeature("decade-wb72-1990s", "1/72 ウォーバードコレクション", (r) => r.catId === 104080, 1990, 1999),
	decadeFeature("decade-wb72-2000s", "1/72 ウォーバードコレクション", (r) => r.catId === 104080, 2000, 2009),
	decadeFeature("decade-wb72-2010s", "1/72 ウォーバードコレクション", (r) => r.catId === 104080, 2010, 2019),
	decadeFeature("decade-ac48-1990s", "1/48 傑作機シリーズ", (r) => r.catId === 104030, 1990, 1999),
	decadeFeature("decade-ac48-2000s", "1/48 傑作機シリーズ", (r) => r.catId === 104030, 2000, 2009),
	decadeFeature("decade-ac48-2010s", "1/48 傑作機シリーズ", (r) => r.catId === 104030, 2010, 2019),
	decadeFeature("decade-ac48-2020s", "1/48 傑作機シリーズ", (r) => r.catId === 104030, 2020, 2029),
	decadeFeature("decade-limited-2010s", "スケール限定商品", (r) => r.catId === 1076, 2010, 2019),
	decadeFeature("decade-limited-2020s", "スケール限定商品", (r) => r.catId === 1076, 2020, 2029),
	decadeFeature("decade-mm48-finished-2000s", "1/48 MMコレクション(完成品)", (r) => r.catId === 103045, 2000, 2009),
	decadeFeature("decade-mm48-finished-2010s", "1/48 MMコレクション(完成品)", (r) => r.catId === 103045, 2010, 2019),
	// ---- 名簿で記事がなかった題材
	subjectFeature("military-accessory-sets", "情景・装備のアクセサリーセットのタミヤキット", "土のう・ジェリカン・小火器などのアクセサリーセット", /(土のう|ジェリカン|バリケード|レンガ|道標|テント|小火器|装備品|アクセサリー)(パーツ)?セット/, null, ["military"], ["military", "italeri", "special"]),
	subjectFeature("military-tank-crews", "戦車兵・戦車乗員のタミヤキット", "戦車兵・戦車乗員の人形", /戦車兵|戦車乗員/, /戦車兵付/, ["military"], ["military", "italeri", "special"]),
	subjectFeature("military-amphibious", "水陸両用車と上陸用舟艇のタミヤキット", "水陸両用車と上陸用舟艇", /水陸両用|上陸用舟艇|LVT|DUKW|AAV/, null, ["military"], ["military", "italeri", "special"]),
	subjectFeature("military-israel", "イスラエル軍の戦車のタミヤキット", "イスラエル軍の戦車", /イスラエル|メルカバ|ティラン/, null, ["military"], ["military", "italeri", "special"]),
	subjectFeature("military-m109", "M109・M107自走砲のタミヤキット", "M109とM107の自走砲", /M109|M107/, null, ["military"], ["military", "italeri", "special"]),
	subjectFeature("aircraft-italian", "イタリアの飛行機のタミヤキット", "イタリアの飛行機(マッキ・フィアット・レジアーネ)", /マッキ|フィアット ?CR|G\.91|レジアーネ/, null, [], ["aircraft", "italeri", "special"]),
	subjectFeature("aircraft-bombers", "爆撃機・陸上攻撃機のタミヤキット", "爆撃機と陸上攻撃機", /B-52|B-25|XB-70|スターリング|ランカスター|一式陸上攻撃機|Ju-?188|Ju ?86/, null, [], ["aircraft", "italeri", "special"]),
	subjectFeature("aircraft-euro-jets", "ヨーロッパのジェット機のタミヤキット", "ヨーロッパのジェット機(トーネード・ジャギュア・ホークなど)", /トーネード|ユーロファイター|タイフーン|グリペン|ジャギュア|ジャガー GR|ホーク (T1A|Mk)|Bae ホーク|G\.91/, null, [], ["aircraft", "italeri", "special"]),
	subjectFeature("tyrrell", "タイレルのF1のタミヤキット", "タイレル(ティレル)のF1", /タイレル|ティレル/, null, [], ["car", "special"]),
	subjectFeature("citroen", "シトロエンの車のタミヤキット", "シトロエンの車", /シトロ/, null, []),
	// ---- 使う色を見比べる(残り)
	compareFeature("compare-celica", "セリカ", "car", /セリカ/, /エッチングパーツセット|パーツパネル|デカールセット/),
	compareFeature("compare-endurance-cars", "耐久レースのマシン", "car", /962C|ポルシェ 956|787B|R89C|88C-V|84C|ザウバー|TS020|TS050|R390|911 GT1/, /エッチングパーツセット|パーツパネル|デカールセット/),
	compareFeature("compare-custom-cars", "カスタムカー", "car", /カスタム/, /エッチングパーツセット|パーツパネル|デカールセット/),
	compareFeature("compare-86-brz", "トヨタ86・GR86・BRZ", "car", /トヨタ 86|TRD 86|GR 86|BRZ/, /エッチングパーツセット|パーツパネル|デカールセット/),
	compareFeature("compare-gp-racers", "グランプリレーサー(オートバイ)", "bike", /グランプリレーサー|YZR|NSR|NS500|RGV-Γ|RGB500|RC166|RC213V|GSX-RR|デスモセディチ|ZX-RR|KR500|TZ250/),
	compareFeature("compare-africa", "製品名に「アフリカ」が入る車両や人形", "military", /アフリカ/),
	compareFeature("compare-jeeps", "ジープと小型の軍用車", "military", /ジープ|M151|ハマー|ガマゴート|現用多用途装輪車|フォード GPA/, /S\.A\.S/),
	compareFeature("compare-staff-cars", "スタッフカー", "military", /シュタイヤー ?1500|ホルヒ|スタッフカー|コマンドワーゲン/),
	compareFeature("compare-howitzers", "榴弾砲と自走榴弾砲", "military", /25ポンド砲|155mm|自走榴弾砲/),
];

// 特集リンクの題名を入れる
const titleOf = new Map(features.map((f) => [f.slug, f.title]));
for (const { span, slug } of postLinks) {
	if (!titleOf.has(slug)) throw new Error(`存在しない特集: ${slug}`);
	span.text = `「${titleOf.get(slug)}」`;
}

export const aboutPage = (() => {
	const { content } = doc(`
「彩り継ぐ」は、タミヤのスケールモデルを、公式の製品ページで確かめた発売日・状態・使う色とあわせて探せる名簿サイトです。色の番号から、その色を使うキットを探すこともできます。

## 名簿の出典

名簿は、タミヤ公式サイト(tamiya.com)の次の情報から作っています。

- ジャンル別の製品一覧:品番・製品名・シリーズ・税込価格
- 各キットの製品ページ:シリーズの番号・英語名・発売日・「使用する主なタミヤカラー」
- 公式の製品の状態の一覧:「定番製品」「生産休止製品」などの区別

いま${fmt(rows.length)}点を載せています。{updated}時点の情報です。

## 他社の塗料の番号

一部の色には、Mr.カラー・水性ホビーカラー・ガイアカラーの番号を載せています。番号があるのは${fmt(colorCount.size)}色のうち${[...colorCount.keys()].filter((c) => strongMatches(c).some((m) => m.b !== "tamiya")).length}色です。姉妹サイト「塗り継ぐ」(paint.napoblog.com)の対応表にある、名前とつやが同じ色です。メーカー公式の対応ではないので、目安としてお使いください。

## 載せていないもの

製品の写真と説明文は載せていません。公式サイトに製品ページのないキットは名簿に入っていません。再販されたキットは、公式ページに再販の日付が書かれていることがあり、最初の発売年とは限りません。「生産休止」は公式の状態の表記で、店頭の在庫とは別です。

## 情報について

誤りに気づいたら、ぜひ教えてください。当サイトはファンによる非公式のサイトで、株式会社タミヤとは関係ありません。「タミヤ」「TAMIYA」は株式会社タミヤの商標です。
`.replace("{updated}", new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10)));
	return { id: "about", slug: "about", status: "published", data: { title: "このサイトについて", content } };
})();
