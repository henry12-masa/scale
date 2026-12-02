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

type PtBlock = { markDefs?: Array<{ _key: string; _type: string; href?: string }>; children?: Array<{ text?: string; marks?: string[] }> };

/**
 * 特集の本文(Portable Text)のリンクから、Amazonの検索リンクを作る。
 * /kit/品番 → そのキット、/color/番号 → そのタミヤカラー。それぞれ先に出てきた順に最大 max 件。
 */
export function amazonFromPost(content: unknown, max = 3): AmazonLink[] {
	const kits: AmazonLink[] = [];
	const colors: AmazonLink[] = [];
	const seen = new Set<string>();
	for (const b of (Array.isArray(content) ? content : []) as PtBlock[]) {
		for (const c of b.children ?? []) {
			for (const m of c.marks ?? []) {
				const href = b.markDefs?.find((d) => d._key === m && d._type === "link")?.href ?? "";
				const text = (c.text ?? "").trim();
				if (!text || seen.has(href)) continue;
				const kit = href.match(/^\/kit\/([\w-]+)$/);
				const color = href.match(/^\/color\/([A-Z]{1,2}-\d+)$/);
				if (kit && kits.length < max) {
					seen.add(href);
					kits.push({ label: `「${text}」をAmazonで探す`, url: amazonForKit({ it: kit[1], n: text }) });
				} else if (color && colors.length < max) {
					seen.add(href);
					const name = text.replace(/^[A-Z]{1,2}-\d+\s*/, "");
					colors.push({ label: `タミヤカラー ${color[1]} ${name}をAmazonで探す`, url: amazonForColor(color[1], name) });
				}
			}
		}
	}
	return [...colors, ...kits];
}

/** 一覧ページで出す道具(検索リンクだけ。商品の良し悪しは書かない) */
export const TOOLS: AmazonLink[] = [
	{ label: "タミヤ 薄刃ニッパーをAmazonで探す", url: amazonSearchUrl("タミヤ 薄刃ニッパー") },
	{ label: "タミヤセメント(流し込みタイプ)をAmazonで探す", url: amazonSearchUrl("タミヤセメント 流し込みタイプ") },
	{ label: "タミヤ スミ入れ塗料をAmazonで探す", url: amazonSearchUrl("タミヤ スミ入れ塗料") },
	{ label: "タミヤ ウェザリングマスターをAmazonで探す", url: amazonSearchUrl("タミヤ ウェザリングマスター") },
];
