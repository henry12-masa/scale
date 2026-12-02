import type { APIRoute } from "astro";
import { colorUrl, loadCatalogIndex, loadColors, loadSearch } from "../lib/catalog";

// EmDash のサイトマップに入らない名簿のページ(シリーズ・年・色・キット)
export const GET: APIRoute = async ({ url }) => {
	const [index, search, colors] = await Promise.all([loadCatalogIndex(url.origin), loadSearch(url.origin), loadColors(url.origin)]);
	const paths = ["/series", "/year", "/color"];
	for (const s of index?.series ?? []) paths.push(`/series/${s.id}`);
	for (const [y] of index?.years ?? []) paths.push(`/year/${y}`);
	for (const code of Object.keys(colors ?? {})) paths.push(colorUrl(code));
	for (const [it] of search ?? []) paths.push(`/kit/${it}`);
	const lastmod = index?.updated ?? "";
	const body =
		`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
		paths.map((p) => `  <url><loc>${url.origin}${p}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`).join("\n") +
		`\n</urlset>\n`;
	return new Response(body, {
		headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
	});
};
