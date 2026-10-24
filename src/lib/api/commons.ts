/**
 * Wikimedia Commons pictures for a place (the mid-2013 place page's cover
 * photo and Photos card; decision 2026-10-23: post media + Commons). OSM
 * links a place to Commons through its `wikimedia_commons` tag (`File:…` or
 * `Category:…`) or through `wikidata` (P18 = image, P373 = Commons
 * category). The MediaWiki and Wikidata APIs answer with CORS for
 * `origin=*`, so this runs in the browser. Background priority: pictures are
 * decoration and must never cost the budget a visible page needs.
 */
import { gateFetch } from './http';

export interface CommonsImage {
	/** `File:Brandenburger Tor abends.jpg` */
	title: string;
	/** Scaled thumbnail URL (`iiurlwidth`). */
	thumbUrl: string;
	/** Viewer-size URL: a 1600px rendition, or the original when it is smaller. */
	largeUrl: string;
	/** The file's Commons page, for attribution / "open". */
	pageUrl: string;
}

const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
const WIKIDATA_API = 'https://www.wikidata.org/w/api.php';
// v2: images only (audio/video files in a category used to slip in).
const CACHE_PREFIX = 'commons3:';
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

async function getJson(url: string): Promise<unknown> {
	const res = await gateFetch(url, { priority: 'background', headers: { Accept: 'application/json' } });
	if (!res.ok) throw new Error(`Commons responded ${res.status}`);
	return res.json();
}

interface ImageInfoPage {
	title?: string;
	imageinfo?: Array<{ thumburl?: string; descriptionurl?: string; mime?: string; url?: string; width?: number }>;
}

function toImages(data: unknown): CommonsImage[] {
	const pages = (data as { query?: { pages?: Record<string, ImageInfoPage> } }).query?.pages ?? {};
	return Object.values(pages).flatMap((p) => {
		const info = p.imageinfo?.[0];
		return p.title && info?.thumburl && info.descriptionurl && info.mime?.startsWith('image/')
			? [{ title: p.title, thumbUrl: info.thumburl, largeUrl: largeUrl(info), pageUrl: info.descriptionurl }]
			: [];
	});
}

const VIEWER_WIDTH = 1600;

/** Commons thumb URLs carry the width as `/{n}px-`; swap it for the viewer size unless the original is smaller. */
function largeUrl(info: { thumburl?: string; url?: string; width?: number }): string {
	if (info.width && info.width <= VIEWER_WIDTH && info.url) return info.url;
	return info.thumburl!.replace(/\/\d+px-/, `/${VIEWER_WIDTH}px-`);
}

/** One file's thumbnail. */
async function fileImages(file: string, width: number): Promise<CommonsImage[]> {
	const title = file.startsWith('File:') ? file : `File:${file}`;
	const url = `${COMMONS_API}?action=query&format=json&origin=*&prop=imageinfo&iiprop=url%7Cmime%7Csize&iiurlwidth=${width}&titles=${encodeURIComponent(title)}`;
	return toImages(await getJson(url));
}

/** Up to `limit` files from a Commons category. */
async function categoryImages(category: string, width: number, limit: number): Promise<CommonsImage[]> {
	const title = category.startsWith('Category:') ? category : `Category:${category}`;
	const url =
		`${COMMONS_API}?action=query&format=json&origin=*&generator=categorymembers&gcmtype=file&gcmlimit=${limit}` +
		`&gcmtitle=${encodeURIComponent(title)}&prop=imageinfo&iiprop=url%7Cmime%7Csize&iiurlwidth=${width}`;
	return toImages(await getJson(url));
}

/** Wikidata P18 (image) and P373 (Commons category) for an item. */
async function wikidataCommons(qid: string): Promise<{ image: string | null; category: string | null }> {
	const url = `${WIKIDATA_API}?action=wbgetclaims&format=json&origin=*&entity=${encodeURIComponent(qid)}`;
	const data = (await getJson(url)) as { claims?: Record<string, Array<{ mainsnak?: { datavalue?: { value?: unknown } } }>> };
	const first = (prop: string) => {
		const value = data.claims?.[prop]?.[0]?.mainsnak?.datavalue?.value;
		return typeof value === 'string' ? value : null;
	};
	return { image: first('P18'), category: first('P373') };
}

function readCache(key: string): CommonsImage[] | null {
	if (typeof sessionStorage === 'undefined') return null;
	try {
		const raw = sessionStorage.getItem(CACHE_PREFIX + key);
		if (!raw) return null;
		const { images, ts } = JSON.parse(raw) as { images: CommonsImage[]; ts: number };
		return Date.now() - ts > CACHE_TTL_MS ? null : images;
	} catch {
		return null;
	}
}

function writeCache(key: string, images: CommonsImage[]): void {
	if (typeof sessionStorage === 'undefined') return;
	try {
		sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ images, ts: Date.now() }));
	} catch {
		// ignore quota
	}
}

/**
 * Pictures for a place: the lead image first (the `File:` tag or Wikidata
 * P18), then category members, deduped, at most `limit`. `[]` when the place
 * has no Commons link or every request fails, never throws.
 */
export async function placeCommonsImages(
	tags: { commons: string | null; wikidata: string | null },
	{ width = 640, limit = 8 }: { width?: number; limit?: number } = {}
): Promise<CommonsImage[]> {
	const key = `${tags.commons ?? ''}|${tags.wikidata ?? ''}|${width}|${limit}`;
	if (!tags.commons && !tags.wikidata) return [];
	const cached = readCache(key);
	if (cached) return cached;
	try {
		let file = tags.commons?.startsWith('File:') ? tags.commons : null;
		let category = tags.commons?.startsWith('Category:') ? tags.commons : null;
		if ((!file || !category) && tags.wikidata) {
			const wd = await wikidataCommons(tags.wikidata);
			file ??= wd.image;
			category ??= wd.category;
		}
		const lead = file ? await fileImages(file, width) : [];
		const more = category ? await categoryImages(category, width, limit) : [];
		const seen = new Set<string>();
		const images = [...lead, ...more].filter((img) => !seen.has(img.title) && seen.add(img.title)).slice(0, limit);
		writeCache(key, images);
		return images;
	} catch {
		return [];
	}
}
