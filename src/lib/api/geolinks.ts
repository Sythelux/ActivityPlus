/**
 * Map-link parsing (issue #67, "Rendering other map links"). People share
 * Google Maps links far more than OSM ones (confirmed in the `#cafe` hashtag
 * sample, `docs/research/places-local.md` §3), so a post's only location
 * signal is often a Google/Apple/OsmAnd link or a bare `geo:` URI, never an
 * OSM one. This module recognises coordinates in those links so they can be
 * reverse-geocoded into the same OSM place our own 📍 posts use
 * (`places.ts`'s `reverseGeocode`), independent of which map app the author
 * happened to use.
 *
 * Prior art: the GeoShare Android app (`page.ooooo.geoshare`,
 * github.com/jakubvalenta/geoshare, GPL-3.0) solves the same problem and is
 * cited in the research doc for the general approach and the list of URL
 * shapes to support. Activity+ is MIT-licensed, so nothing here is copied
 * from it: these are clean-room parsers against the documented, observable
 * URL conventions themselves (which are facts about how each service
 * structures a link, not copyrightable expression), re-derived and tested
 * independently. `geo:` is an open IETF standard (RFC 5870), not any one
 * app's invention.
 *
 * Organic Maps / MAPS.ME short links (`omaps.app/<code>/<Name>`, `ge0://…`)
 * carry their coordinates inside the code (the published "ge0" URL format:
 * a zoom character, then up to 9 base64url characters interleaving lat/lon
 * bits), so they decode offline; their trailing path segment is the place
 * name, kept as a label. Telegram's location share is exactly this: a name
 * line, an address line, a bare `lat, lon` line and an `omaps.app` link.
 *
 * Deliberately NOT supported: Google short links (`maps.app.goo.gl/…`) have
 * no coordinates in the URL and resolving them needs a server-side fetch
 * (Google sends no CORS headers). They fall back to a plain link chip.
 */

export interface GeoCoordinates {
	latitude: number;
	longitude: number;
}

function valid(lat: number, lon: number): GeoCoordinates | null {
	return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
		? { latitude: lat, longitude: lon }
		: null;
}

/** `geo:51.34,12.37` / `geo:51.34,12.37,10` / `geo:51.34,12.37;u=35` (RFC 5870). */
function parseGeoUri(url: string): GeoCoordinates | null {
	const match = url.match(/^geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i);
	if (!match) return null;
	return valid(Number(match[1]), Number(match[2]));
}

/** Google Maps: `/@lat,lon,zoom`, `?q=lat,lon`, `?ll=lat,lon`, or the embedded `!3dlat!4dlon` blob. */
function parseGoogleMaps(url: string): GeoCoordinates | null {
	const at = url.match(/\/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
	if (at) return valid(Number(at[1]), Number(at[2]));

	const blob = url.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
	if (blob) return valid(Number(blob[1]), Number(blob[2]));

	let params: URLSearchParams;
	try {
		params = new URL(url).searchParams;
	} catch {
		return null;
	}
	for (const key of ['q', 'll']) {
		const value = params.get(key);
		const coordMatch = value?.match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
		if (coordMatch) return valid(Number(coordMatch[1]), Number(coordMatch[2]));
	}
	return null;
}

/** Apple Maps: `?ll=lat,lon` or `?q=lat,lon` (same shape as Google's query params). */
function parseAppleMaps(url: string): GeoCoordinates | null {
	let params: URLSearchParams;
	try {
		params = new URL(url).searchParams;
	} catch {
		return null;
	}
	for (const key of ['ll', 'q']) {
		const value = params.get(key);
		const coordMatch = value?.match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
		if (coordMatch) return valid(Number(coordMatch[1]), Number(coordMatch[2]));
	}
	return null;
}

const GE0_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const GE0_COORD_BITS = 30;
const GE0_MAX_POINT_CHARS = 10;

/**
 * Decode a ge0 code (`w4MJRgMgR5`: zoom char + ≤9 coordinate chars). Each
 * coordinate char holds 3 latitude bits (bits 5,3,1) and 3 longitude bits
 * (bits 4,2,0), most significant first; the decoded point is the centre of
 * the square the truncated bits describe.
 */
export function decodeGe0(code: string): GeoCoordinates | null {
	const chars = code.slice(1, GE0_MAX_POINT_CHARS);
	if (chars.length === 0) return null;
	let lat = 0;
	let lon = 0;
	let shift = GE0_COORD_BITS - 3;
	for (const ch of chars) {
		const a = GE0_ALPHABET.indexOf(ch);
		if (a < 0) return null;
		lat += ((((a >> 5) & 1) << 2) | (((a >> 3) & 1) << 1) | ((a >> 1) & 1)) * 2 ** shift;
		lon += ((((a >> 4) & 1) << 2) | (((a >> 2) & 1) << 1) | (a & 1)) * 2 ** shift;
		shift -= 3;
	}
	const middle = 2 ** (3 * (GE0_MAX_POINT_CHARS - chars.length) - 1);
	const max = 2 ** GE0_COORD_BITS - 1;
	return valid(((lat + middle) / max) * 180 - 90, ((lon + middle) / (max + 1)) * 360 - 180);
}

/** `https://omaps.app/<code>/<Name>`, `ge0.me/…`, `ge0://<code>/<Name>`: code + optional underscore name. */
function parseGe0Link(url: string): { coordinates: GeoCoordinates; label: string | null } | null {
	const match = url.match(/^(?:ge0:\/\/|https?:\/\/(?:www\.)?(?:omaps\.app|ge0\.me)\/)([A-Za-z0-9_-]{2,10})(?:\/([^?#]*))?/i);
	if (!match) return null;
	const coordinates = decodeGe0(match[1]!);
	if (!coordinates) return null;
	let label: string | null = null;
	if (match[2]) {
		try {
			label = decodeURIComponent(match[2]).replace(/_/g, ' ').trim() || null;
		} catch {
			label = null;
		}
	}
	return { coordinates, label };
}

/** openstreetmap.org without an object id: `?mlat=…&mlon=…` (marker) or `#map=zoom/lat/lon`. */
function parseOsmMapView(url: string): GeoCoordinates | null {
	let parsed: URL;
	try {
		parsed = new URL(url);
	} catch {
		return null;
	}
	const mlat = parsed.searchParams.get('mlat');
	const mlon = parsed.searchParams.get('mlon');
	if (mlat !== null && mlon !== null) return valid(Number(mlat), Number(mlon));
	const hash = parsed.hash.match(/map=\d+(?:\.\d+)?\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/);
	return hash ? valid(Number(hash[1]), Number(hash[2])) : null;
}

/** OsmAnd: `?lat=51.34&lon=12.37`. */
function parseOsmAnd(url: string): GeoCoordinates | null {
	let params: URLSearchParams;
	try {
		params = new URL(url).searchParams;
	} catch {
		return null;
	}
	const lat = params.get('lat');
	const lon = params.get('lon');
	if (lat === null || lon === null) return null;
	return valid(Number(lat), Number(lon));
}

const HOST_PARSERS: ReadonlyArray<{ test: (host: string) => boolean; parse: (url: string) => GeoCoordinates | null }> = [
	{ test: (h) => /(^|\.)google\.[a-z.]+$/i.test(h) || h === 'maps.google.com', parse: parseGoogleMaps },
	{ test: (h) => /(^|\.)apple\.com$/i.test(h), parse: parseAppleMaps },
	{ test: (h) => /(^|\.)osmand\.net$/i.test(h), parse: parseOsmAnd },
	{ test: (h) => /(^|\.)(openstreetmap\.org|osm\.org)$/i.test(h), parse: parseOsmMapView }
];

/**
 * Extract coordinates from any recognised map link: a bare `geo:` URI, or an
 * `http(s)` URL from Google Maps, Apple Maps or OsmAnd. `null` for anything
 * else (including OSM links, those are handled by `detectOsmLink` instead,
 * since they carry a stable OSM id and don't need reverse-geocoding).
 */
export function parseMapLinkCoordinates(url: string): GeoCoordinates | null {
	const trimmed = url.trim();
	if (/^geo:/i.test(trimmed)) return parseGeoUri(trimmed);
	const ge0 = parseGe0Link(trimmed);
	if (ge0) return ge0.coordinates;

	let host: string;
	try {
		host = new URL(trimmed).host.toLowerCase();
	} catch {
		return null;
	}
	for (const { test, parse } of HOST_PARSERS) {
		if (test(host)) return parse(trimmed);
	}
	return null;
}

export type OsmType = 'node' | 'way' | 'relation';

export interface OsmObjectRef {
	osmType: OsmType;
	osmId: string;
}

const OSM_URL_RE = /^(?:https?:\/\/)?(?:www\.)?(?:openstreetmap\.org|osm\.org)\/(node|way|relation)\/(\d+)/i;

/** `openstreetmap.org/node/123` / `osm.org/way/456` → `{ osmType, osmId }`, or `null`. */
export function parseOsmUrl(url: string): OsmObjectRef | null {
	const match = url.trim().match(OSM_URL_RE);
	return match ? { osmType: match[1]!.toLowerCase() as OsmType, osmId: match[2]! } : null;
}

/** The canonical OSM object URL Activity+ writes into its own 📍 posts. */
export function osmObjectUrl(ref: OsmObjectRef): string {
	return `https://www.openstreetmap.org/${ref.osmType}/${ref.osmId}`;
}

/** The places.pub identifier for an OSM object, see `places.ts` for why it's an identifier only, never fetched. */
export function placesPubUrl(ref: OsmObjectRef): string {
	return `https://places.pub/${ref.osmType}/${ref.osmId}`;
}

/** One recognised location link found in a status, however it got there. */
export type DetectedPlaceLink =
	| ({ kind: 'osm' } & OsmObjectRef)
	| { kind: 'coordinates'; coordinates: GeoCoordinates; label: string | null }
	| { kind: 'mention'; text: string };

/**
 * `<br>`/paragraph breaks → newlines, then strip remaining tags. Needed
 * before line-based text parsing (`detectBarePlaceMention`), stripping tags
 * first would lose the line boundary a `<br>` carries, merging an unrelated
 * following line (e.g. a date) into the same "line" as the 📍 mention.
 */
function toPlainLines(html: string): string[] {
	return html
		.replace(/<br\s*\/?>/gi, '\n')
		.replace(/<\/p>/gi, '\n')
		.replace(/<[^>]+>/g, '')
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean);
}

const PIN_EMOJI = '📍';

/**
 * A bare `📍 <text>` line with no link at all (seen in the wild on real posts
 * during development, a venue name plus a city hashtag, no OSM link), same
 * pin convention as our own composer's share text but without an OSM link to
 * key off. Genuinely ambiguous (it's free text, not an id), so the caller
 * must treat it as a low-confidence Nominatim text search, never an asserted
 * match, see `PlaceCard.svelte`'s `'mention'` handling.
 */
function detectBarePlaceMention(html: string): string | null {
	for (const line of toPlainLines(html)) {
		if (!line.startsWith(PIN_EMOJI)) continue;
		const text = line.slice(PIN_EMOJI.length).trim();
		if (text) return text;
	}
	return null;
}

/** A whole line that is just `lat, lon` (Telegram / copy-from-map-app style), 4+ decimals each. */
const BARE_COORDS_RE = /^(-?\d{1,2}\.\d{4,}),\s*(-?\d{1,3}\.\d{4,})$/;

/**
 * Scan rendered status HTML for the first recognised place signal, most to
 * least confident:
 *
 * 1. an OSM object link (a stable id);
 * 2. another map link's coordinates (Google / Apple / OsmAnd / Organic Maps /
 *    OSM map view / `geo:`), with the Organic Maps link's name as a label;
 * 3. a bare `lat, lon` line (Telegram location shares), labelled with the
 *    post's first line when that isn't itself the coordinates or a link;
 * 4. a bare `📍 text` line with no link at all (a soft/fuzzy match,
 *    resolved later via a live Nominatim text search).
 */
export function detectPlaceLink(contentHtml: string): DetectedPlaceLink | null {
	const hrefs = [...contentHtml.matchAll(/href="([^"]+)"/gi)].map((m) => m[1]!.replace(/&amp;/g, '&'));
	for (const href of hrefs) {
		const osm = parseOsmUrl(href);
		if (osm) return { kind: 'osm', ...osm };
	}
	for (const href of hrefs) {
		const ge0 = parseGe0Link(href);
		if (ge0) return { kind: 'coordinates', ...ge0 };
		const coords = parseMapLinkCoordinates(href);
		if (coords) return { kind: 'coordinates', coordinates: coords, label: null };
	}
	const lines = toPlainLines(contentHtml);
	for (const line of lines) {
		const match = line.match(BARE_COORDS_RE);
		const coords = match ? valid(Number(match[1]), Number(match[2])) : null;
		if (!coords) continue;
		const first = lines[0]!;
		const label = first !== line && !/^https?:\/\//i.test(first) ? first.replace(/^📍\s*/, '') : null;
		return { kind: 'coordinates', coordinates: coords, label };
	}
	const mention = detectBarePlaceMention(contentHtml);
	if (mention) return { kind: 'mention', text: mention };
	return null;
}
