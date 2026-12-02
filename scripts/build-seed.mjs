// data/ 以下の製品データと特集記事から seed/seed.json を生成する。
// 使い方: node scripts/build-seed.mjs
// seed は「空のデータベース」にだけ適用される。作り直すときは data.db を消してから dev を起動する。
import { writeFileSync } from "node:fs";
import { features, aboutPage } from "../data/features.mjs";

const terms = (obj) => Object.entries(obj).map(([slug, label]) => ({ slug, label }));

const seed = {
	$schema: "https://emdashcms.com/seed.schema.json",
	version: "1",
	meta: {
		name: "彩り継ぐ",
		description: "タミヤのスケールモデルを、公式の発売日・状態・使う色とあわせて探せる名簿サイト",
		author: "彩り継ぐ編集部",
	},
	settings: {
		title: "彩り継ぐ",
		tagline: "タミヤのスケールモデルを、公式の製品ページで確かめた発売日・状態・使う色とあわせて探せる名簿。キットの色から、Mr.カラーやガイアカラーの番号までたどれます。",
	},
	collections: [
		{
			slug: "posts",
			label: "特集",
			labelSingular: "特集",
			urlPattern: "/posts/{slug}",
			supports: ["drafts", "revisions", "preview", "scheduling", "search", "seo"],
			fields: [
				{ slug: "title", label: "タイトル", type: "string", required: true, searchable: true },
				{ slug: "featured_image", label: "アイキャッチ", type: "image" },
				{ slug: "content", label: "本文", type: "portableText", searchable: true },
				{ slug: "excerpt", label: "抜粋", type: "text" },
			],
		},
		{
			slug: "pages",
			label: "固定ページ",
			labelSingular: "固定ページ",
			urlPattern: "/pages/{slug}",
			supports: ["drafts", "revisions", "preview", "search", "seo"],
			fields: [
				{ slug: "title", label: "タイトル", type: "string", required: true, searchable: true },
				{ slug: "content", label: "本文", type: "portableText", searchable: true },
			],
		},
	],
	taxonomies: [
		{
			name: "category", label: "特集カテゴリ", labelSingular: "特集カテゴリ", hierarchical: true, collections: ["posts"],
			terms: [
				{ slug: "guide", label: "色と塗料のガイド" },
					{ slug: "history", label: "シリーズの記録" },
							],
		},
		{
			name: "tag", label: "タグ", labelSingular: "タグ", hierarchical: false, collections: ["posts"],
			terms: [
				{ slug: "beginner", label: "はじめての人へ" },
				{ slug: "paint", label: "塗料" },
				{ slug: "military", label: "ミリタリー" },
			],
		},
	],
	bylines: [{ id: "byline-editorial", slug: "editorial", displayName: "彩り継ぐ編集部" }],
	menus: [
		{
			name: "primary",
			label: "メインメニュー",
			items: [
				{ type: "custom", label: "シリーズ", url: "/series" },
				{ type: "custom", label: "発売年", url: "/year" },
				{ type: "custom", label: "色の番号", url: "/color" },
				{ type: "custom", label: "特集", url: "/posts" },
				{ type: "custom", label: "このサイトについて", url: "/pages/about" },
			],
		},
	],
	widgetAreas: [
		{
			name: "sidebar",
			label: "サイドバー",
			description: "特集記事ページに表示",
			widgets: [
				{ type: "component", componentId: "core:search", title: "検索" },
				{ type: "component", componentId: "core:categories", title: "特集カテゴリ" },
				{ type: "component", componentId: "core:recent-posts", title: "新しい特集", props: { count: 5, showDate: false } },
			],
		},
		{
			name: "footer",
			label: "フッター",
			description: "フッターに表示",
			widgets: [
				{
					type: "content",
					title: "編集方針",
					content: [
						{
							_type: "block", _key: "f0", style: "normal",
							children: [{
								_type: "span", _key: "f1",
								text: "名簿はタミヤ公式サイトの製品一覧・製品ページで確かめた内容だけを載せ、推測で埋めません。当サイトはファンによる非公式のサイトで、株式会社タミヤとは関係ありません。「タミヤ」「TAMIYA」は株式会社タミヤの商標です。",
							}],
						},
					],
				},
			],
		},
	],
	content: {
		posts: features.map((f) => ({
			id: `post-${f.slug}`,
			slug: f.slug,
			status: "published",
			data: { title: f.title, excerpt: f.excerpt, content: f.content },
			bylines: [{ byline: "byline-editorial" }],
			taxonomies: { category: [f.category], tag: f.tags },
		})),
		pages: [aboutPage],
	},
};

writeFileSync(new URL("../seed/seed.json", import.meta.url), JSON.stringify(seed, null, "\t") + "\n");

console.log(`seed/seed.json を生成: 特集${features.length}本`);
