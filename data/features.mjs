// 特集記事と「このサイトについて」。
// 本文の書き方: "## 見出し" は h2、"> " は引用、それ以外は段落。
//   "### 見出し" は h3、"- " で始まる行だけの段落は箇条書き。
//   [[post:slug]]          特集へのリンク(題名が入る)
//   [[/path|表示する文字]]  サイト内のページへのリンク(/kit/35146、/color/XF-60 など)
// 数字は名簿(data/catalog/roster.mjs)から計算して入れる。名簿で確かめられないことは書かない。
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
const kitLink = (r) => `[[/kit/${r.it}|${r.n}]]`;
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

同じキットの欄に、同じ色がラッカー(LP)・アクリル(XF)・スプレー(TS)と種類違いで並んでいることがあります。ここでは番号ごとに数えているので、たとえばLP-55とXF-88は別の色として数えています。色の番号のページ([[/color|色の番号から探す]])では、その色を挙げているキットの一覧と、他社の塗料の対応番号を見られます。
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

キットのページでは、公式の「使用する主なタミヤカラー」と、その色の他社の塗料の番号(姉妹サイト塗り継ぐの対応表)を並べています。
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

それぞれの色のページに、Mr.カラー・水性ホビーカラー・ガイアカラーの対応番号を、姉妹サイト塗り継ぐの対応表から載せています。公式に対応が示されているもの、同じ規格の番号のもの、同じ名前とつやの基本色のものを分けて書いています。
`,
	),
];

// 特集リンクの題名を入れる
const titleOf = new Map(features.map((f) => [f.slug, f.title]));
for (const { span, slug } of postLinks) {
	if (!titleOf.has(slug)) throw new Error(`存在しない特集: ${slug}`);
	span.text = `「${titleOf.get(slug)}」`;
}

export const aboutPage = (() => {
	const { content } = doc(`
「彩り継ぐ」は、タミヤのスケールモデルを、公式の製品ページで確かめた発売日・状態・使う色とあわせて探せる名簿サイトです。キットで使う色から、他社の塗料の番号までたどれるようにしています。

## 名簿の出典

名簿は、タミヤ公式サイト(tamiya.com)の次の情報から作っています。

- ジャンル別の製品一覧:品番・製品名・シリーズ・税込価格
- 各キットの製品ページ:シリーズの番号・英語名・発売日・「使用する主なタミヤカラー」
- 公式の製品の状態の一覧:「定番製品」「生産休止製品」などの区別

いま${fmt(rows.length)}点を載せています。{updated}時点の情報です。

## 他社の塗料の番号

キットや色のページにある Mr.カラー・水性ホビーカラー・ガイアカラーの番号は、姉妹サイト「塗り継ぐ」(paint.napoblog.com)の対応表から引いています。メーカーが示している対応、同じ規格の番号を名乗る色、同じ名前とつやの基本色を分けて書いています。

## 載せていないもの

製品の写真と説明文は載せていません。公式サイトに製品ページのないキットは名簿に入っていません。再販されたキットは、公式ページに再販の日付が書かれていることがあり、最初の発売年とは限りません。「生産休止」は公式の状態の表記で、店頭の在庫とは別です。

## 情報について

誤りに気づいたら、ぜひ教えてください。当サイトはファンによる非公式のサイトで、株式会社タミヤとは関係ありません。「タミヤ」「TAMIYA」は株式会社タミヤの商標です。
`.replace("{updated}", new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10)));
	return { id: "about", slug: "about", status: "published", data: { title: "このサイトについて", content } };
})();
