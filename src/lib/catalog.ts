import { env } from "cloudflare:workers";

/** 名簿の1件(scripts/build-catalog.mjs の slim) */
export interface Kit {
	/** タミヤの品番(ITEM No.) */
	it: string;
	n: string;
	/** ジャンル slug */
	g: string;
	/** シリーズ名(公式の表記) */
	cat: string;
	/** シリーズの id(公式の genre_item。共通の id のシリーズは "1030-xxxxx") */
	sid: string;
	/** シリーズの中の番号(No.146 なら 146) */
	sno: number | null;
	scale: string;
	/** 公式ページの発売日 "YYYY-MM" か "YYYY" か "" */
	ym: string;
	/** "YYYY-MM-DD" か "" */
	day: string;
	/** 税込価格(公式の一覧) */
	price: number | null;
	/** 公式の状態(定番製品・生産休止製品・特別販売製品など) */
	st: string;
	/** 使用する主なタミヤカラーの数 */
	nc: number;
}

export interface OtherPaint {
	b: string;
	n: string;
	name: string;
	why: "official" | "standard" | "name";
}

export interface PaintInfo {
	name: string;
	finish: string;
	fam: string;
	status: string;
	other: OtherPaint[];
}

export interface KitColor {
	code: string;
	name: string;
	group: string;
	item: string;
	note: string;
	paint: PaintInfo | null;
}

export interface KitDetail extends Kit {
	en: string;
	dateText: string;
	colors: KitColor[];
	tools: Array<{ name: string; item: string }>;
	prev: { it: string; n: string; sno: number | null } | null;
	next: { it: string; n: string; sno: number | null } | null;
}

export interface SeriesInfo {
	id: string;
	label: string;
	g: string;
	count: number;
	current: number;
	from: string;
	to: string;
}

export interface CatalogIndex {
	updated: string;
	total: number;
	current: number;
	withColors: number;
	colorCount: number;
	/** 他社の塗料の番号が1つでもある色の数 */
	otherCount: number;
	genres: Array<{ slug: string; label: string; count: number }>;
	series: SeriesInfo[];
	years: Array<[number, number]>;
	/** [番号, 名前, 使っているキットの数] */
	topColors: Array<[string, string, number]>;
	paintUpdated: string;
}

export interface ColorEntry {
	code: string;
	name: string;
	item: string;
	kits: string[];
	paint: PaintInfo | null;
}

/** public/catalog-data/ のJSONを、Workerのバンドルに含めずに静的アセットから読む */
async function readAsset<T>(path: string, origin: string): Promise<T | null> {
	const assets = (env as unknown as { ASSETS?: { fetch: (r: Request) => Promise<Response> } }).ASSETS;
	const url = new URL(`/catalog-data/${path}`, origin);
	const res = assets ? await assets.fetch(new Request(url)) : await fetch(url);
	if (!res.ok) return null;
	return (await res.json()) as T;
}

export const loadCatalogIndex = (origin: string) => readAsset<CatalogIndex>("index.json", origin);
export const loadSeries = (id: string, origin: string) => readAsset<Kit[]>(`series/${encodeURIComponent(id)}.json`, origin);
export const loadYear = (y: number, origin: string) => readAsset<Kit[]>(`year/${y}.json`, origin);
export const loadKit = (it: string, origin: string) => readAsset<KitDetail>(`kit/${encodeURIComponent(it)}.json`, origin);
export const loadColors = (origin: string) => readAsset<Record<string, ColorEntry>>("colors.json", origin);
/** 検索用 [品番, 製品名, 英語名, 発売, ジャンル, シリーズid] */
export const loadSearch = (origin: string) => readAsset<Array<[string, string, string, string, string, string]>>("search.json", origin);

/** タミヤ公式の製品ページ */
export const officialUrl = (it: string) => `https://www.tamiya.com/japan/products/${it}/index.html`;
/** 塗り継ぐ(姉妹サイト)の塗料のページ */
export const PAINT_SITE = "https://paint.napoblog.com";
export const paintSiteUrl = (b: string, n: string) => `${PAINT_SITE}/paint/${b}/${encodeURIComponent(n)}`;
export const BRAND_LABEL: Record<string, string> = { mrcolor: "Mr.カラー", hobby: "水性ホビーカラー", gaia: "ガイアカラー", tamiya: "タミヤ" };
export const WHY_LABEL: Record<string, string> = { official: "公式", standard: "規格色", name: "名前" };
/** 塗料の系統の目印の色(塗り継ぐと同じ。実際の色ではなく系統の目印) */
export const FAMILY_DOT: Record<string, string> = {
	white: "#F5F3EE", gray: "#8E9296", black: "#1E1E20", red: "#B8262E", pink: "#EC8FB0", orange: "#E87A2C", yellow: "#F0C419",
	brown: "#7A5232", skin: "#E8C4A2", green: "#4D7A3A", blue: "#2F5E9E", purple: "#6F4B91", metal: "#B9BCC0", clear: "#D8E6EE", other: "#C9C3B8",
};

export const GENRE_SHORT: Record<string, string> = {
	military: "ミリタリー",
	aircraft: "飛行機",
	ship: "艦船",
	car: "カー",
	bike: "オートバイ",
	dino: "恐竜",
	italeri: "イタレリ",
	special: "限定・特別企画",
};

/** 発売の表示: "1989年12月" / "2025年8月9日" / "1975年" */
export function releaseLabel(k: { ym: string; day: string }) {
	if (!k.ym) return "—";
	if (k.day) return `${k.ym.slice(0, 4)}年${Number(k.day.slice(5, 7))}月${Number(k.day.slice(8, 10))}日`;
	if (k.ym.length === 4) return `${k.ym}年`;
	return `${k.ym.slice(0, 4)}年${Number(k.ym.slice(5, 7))}月`;
}

export function priceLabel(k: { price: number | null }) {
	if (k.price == null) return "—";
	return `${k.price.toLocaleString("ja-JP")}円`;
}

/** 公式の状態を短く */
export function statusLabel(st: string) {
	if (!st) return "";
	if (st === "定番製品") return "定番";
	if (st === "生産休止製品") return "生産休止";
	return st.replace(/製品$/, "");
}

/** 色の番号のURL用 */
export const colorUrl = (code: string) => `/color/${encodeURIComponent(code)}`;

/** 検索用: 全角半角・大文字小文字・空白・ひらがなとカタカナの違いを無視して比べる */
export function normalizeForSearch(s: string) {
	return s
		.normalize("NFKC")
		.toLowerCase()
		.replace(/\s+/g, "")
		.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
}

export function thisYear() {
	return Number(new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 4));
}
