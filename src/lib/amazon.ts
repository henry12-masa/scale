/**
 * Amazonアソシエイトのトラッキングid。
 * プラモ系サイト(塗り継ぐ・組み継ぐ・走り継ぐ・操り継ぐ・連ね継ぐ)と同じ thiery-puramo-22(2026-11-25作成)。
 */
export const AMAZON_TAG = "thiery-puramo-22";

export function amazonSearchUrl(query: string) {
	return `https://www.amazon.co.jp/s?k=${encodeURIComponent(query)}&tag=${AMAZON_TAG}`;
}

export interface AmazonLink {
	label: string;
	url: string;
}

/** 製品名から検索語を作る:括弧の中の注記を外す */
export function cleanName(name: string) {
	return name
		.replace(/[(（][^)）]*[)）]/g, "")
		.replace(/\s+/g, " ")
		.trim();
}

/** 1キットのAmazon検索リンク(品番を入れて探しやすくする) */
export function amazonForKit(k: { it: string; n: string }): string {
	return amazonSearchUrl(`タミヤ ${k.it} ${cleanName(k.n)}`);
}

/** タミヤカラー1色のAmazon検索リンク */
export function amazonForColor(code: string, name: string): string {
	return amazonSearchUrl(`タミヤカラー ${code} ${name}`);
}

/** 一覧ページで出す道具(検索リンクだけ。商品の良し悪しは書かない) */
export const TOOLS: AmazonLink[] = [
	{ label: "タミヤ 薄刃ニッパーをAmazonで探す", url: amazonSearchUrl("タミヤ 薄刃ニッパー") },
	{ label: "タミヤセメント(流し込みタイプ)をAmazonで探す", url: amazonSearchUrl("タミヤセメント 流し込みタイプ") },
	{ label: "タミヤ スミ入れ塗料をAmazonで探す", url: amazonSearchUrl("タミヤ スミ入れ塗料") },
	{ label: "タミヤ ウェザリングマスターをAmazonで探す", url: amazonSearchUrl("タミヤ ウェザリングマスター") },
];
