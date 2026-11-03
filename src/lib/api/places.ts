/**
 * Nominatim-backed place lookups. Nominatim is the "Maps search
 * provider" (Settings → Providers → Maps, `settings.mapsSearchProvider`,
 * off by default like every other provider in this app (Jitsi, Keyoxide,
 * streams, event servers): CORS is open, confirmed live against
 * `nominatim.openstreetmap.org`, no auth needed.
 *
 * Usage policy (<https://operations.osmfoundation.org/policies/nominatim/>):
 * at most **1 request/second**, no search-as-you-type autocomplete, and
 * identify the application. A browser `fetch` cannot set a custom
 * `User-Agent` (blocked by the platform), so identification relies on the
 * `Referer` header the browser sends automatically; the policy explicitly
 * accepts that. `paced()` below enforces the 1 req/s ceiling globally
 * (per tab), independent of `gateFetch`'s per-origin concurrency queue
 * (which allows bursts of 4, too fast for Nominatim on its own).
 *
 * `places.pub` is used only as an
 * **identifier scheme** (`placesPubUrl` in `geolinks.ts`): every request
 * against it 500'd when tested live, so its data is never fetched; all
 * actual place data comes from Nominatim, keyed by the same OSM
 * node/way/relation id places.pub uses.
 */
import { gateFetch, noteBudgetHeaders } from './http';
import { osmObjectUrl, type DetectedPlaceLink, type OsmObjectRef, type OsmType } from './geolinks';
import { placePinLine } from './placeReviews';

export interface PlaceSearchResult {
	osmType: OsmType;
	osmId: string;
	name: string;
	displayName: string;
	latitude: number;
	longitude: number;
	category: string | null;
	type: string | null;
	/** City / town / village (Nominatim `addressdetails`), for the short `📍 Name, City` line. */
	locality: string | null;
}

export interface PlaceDetails {
	osmType: OsmType;
	osmId: string;
	name: string;
	/** A single formatted line, Nominatim's `display_name` minus the name itself. */
	address: string | null;
	latitude: number;
	longitude: number;
	category: string | null;
	type: string | null;
	/** City / town / village. */
	locality: string | null;
	/** From Nominatim `extratags` (OSM tags); `null` when the place doesn't have them. */
	phone: string | null;
	website: string | null;
	/** Raw OSM `opening_hours`, parsed by `$lib/places/hours`. */
	openingHours: string | null;
	/** `wikimedia_commons` tag (`File:…` / `Category:…`). */
	commons: string | null;
	/** Wikidata item id (`Q82425`). */
	wikidata: string | null;
	description: string | null;
}

// --- 1 req/s global pacer ---

let queueTail: Promise<void> = Promise.resolve();

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Run `fn` no sooner than 1s after the previously paced call started. Never rejects the queue itself. */
function paced<T>(fn: () => Promise<T>): Promise<T> {
	const previous = queueTail;
	let release: () => void;
	queueTail = new Promise((resolve) => {
		release = resolve;
	});
	return previous
		.then(fn)
		.finally(async () => {
			await sleep(1000);
			release();
		});
}

function nominatimBase(searchProvider: string): string {
	return `https://${searchProvider.replace(/^https?:\/\//i, '').replace(/\/+$/, '')}`;
}

interface NominatimPlace {
	osm_type?: string;
	osm_id?: number;
	lat?: string;
	lon?: string;
	name?: string;
	display_name?: string;
	category?: string;
	type?: string;
	address?: Record<string, string>;
	extratags?: Record<string, string>;
}

/** The OSM tags the place page shows (contact, hours, Commons links). */
function extrasFrom(place: NominatimPlace) {
	const t = place.extratags ?? {};
	return {
		phone: t.phone ?? t['contact:phone'] ?? null,
		website: t.website ?? t['contact:website'] ?? t.url ?? null,
		openingHours: t.opening_hours ?? null,
		commons: t.wikimedia_commons ?? null,
		wikidata: t.wikidata ?? null,
		description: t.description ?? null
	};
}

/** The settlement a place sits in, most specific first. */
function localityFrom(place: NominatimPlace): string | null {
	const a = place.address;
	return a?.city ?? a?.town ?? a?.village ?? a?.municipality ?? a?.hamlet ?? null;
}

const OSM_TYPE_PREFIX: Record<OsmType, string> = { node: 'N', way: 'W', relation: 'R' };

function mapResult(place: NominatimPlace): PlaceSearchResult | null {
	const osmType = place.osm_type as OsmType | undefined;
	if (osmType !== 'node' && osmType !== 'way' && osmType !== 'relation') return null;
	if (place.osm_id === undefined || place.lat === undefined || place.lon === undefined) return null;
	const lat = Number(place.lat);
	const lon = Number(place.lon);
	if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
	return {
		osmType,
		osmId: String(place.osm_id),
		name: place.name || place.display_name?.split(',')[0] || 'Unnamed place',
		displayName: place.display_name ?? '',
		latitude: lat,
		longitude: lon,
		category: place.category ?? null,
		type: place.type ?? null,
		locality: localityFrom(place)
	};
}

/** Countries that write the house number before the street (`303 16th Street Mall`). */
const NUMBER_FIRST = new Set(['us', 'ca', 'gb', 'ie', 'au', 'nz', 'fr', 'in', 'za', 'ph', 'sg', 'my', 'lu']);
/** Countries that write the postcode after the town (`Denver, CO 80202`, `London SW1A 1AA`). */
const POSTCODE_LAST = new Set(['us', 'ca', 'gb', 'ie', 'au', 'nz', 'in', 'za', 'ph', 'sg', 'my']);

/**
 * A short postal line from Nominatim `addressdetails`, the way the place
 * page frames show it (`303 16th Street Mall, Denver, CO 80202`;
 * `Mehringdamm 36, 10961 Berlin` in German order). `null` without a road,
 * so the caller falls back to `display_name`.
 */
export function formatPostalAddress(address: Record<string, string> | undefined): string | null {
	if (!address) return null;
	const road = address.road ?? address.pedestrian ?? address.footway ?? address.square ?? address.place;
	if (!road) return null;
	const cc = (address.country_code ?? '').toLowerCase();
	const number = address.house_number;
	const street = number ? (NUMBER_FIRST.has(cc) ? `${number} ${road}` : `${road} ${number}`) : road;
	const town = address.city ?? address.town ?? address.village ?? address.municipality ?? address.hamlet;
	const postcode = address.postcode;
	let locality: string | undefined;
	if (POSTCODE_LAST.has(cc)) {
		const state = cc === 'us' || cc === 'ca' || cc === 'au' ? address['ISO3166-2-lvl4']?.split('-')[1] : undefined;
		const tail = [state, postcode].filter(Boolean).join(' ');
		locality = [town, tail].filter(Boolean).join(', ') || undefined;
	} else {
		locality = [postcode, town].filter(Boolean).join(' ') || undefined;
	}
	return [street, locality].filter(Boolean).join(', ');
}

/** Formatted address: the short postal line when possible, else `display_name` minus the name. */
function addressFrom(place: NominatimPlace): string | null {
	const postal = formatPostalAddress(place.address);
	if (postal) return postal;
	if (!place.display_name) return null;
	const parts = place.display_name.split(', ');
	if (place.name && parts[0] === place.name) parts.shift();
	return parts.join(', ') || null;
}

async function fetchJson(url: string, signal?: AbortSignal): Promise<unknown> {
	const res = await gateFetch(url, {
		priority: 'view',
		headers: { Accept: 'application/json' },
		signal
	});
	noteBudgetHeaders(res);
	if (!res.ok) throw new Error(`Nominatim responded ${res.status}`);
	return res.json();
}

/**
 * Free-text search. Per the usage policy this must be triggered on submit
 * (Enter / a button), never as the user types; callers must not call this
 * per keystroke. `signal` cancels a superseded search at the gate.
 */
export async function searchPlaces(
	searchProvider: string,
	query: string,
	limit = 8,
	signal?: AbortSignal
): Promise<PlaceSearchResult[]> {
	const trimmed = query.trim();
	if (!trimmed) return [];
	return paced(async () => {
		const url = `${nominatimBase(searchProvider)}/search?q=${encodeURIComponent(trimmed)}&format=jsonv2&addressdetails=1&limit=${limit}`;
		const data = (await fetchJson(url, signal)) as NominatimPlace[];
		return data.map(mapResult).filter((r): r is PlaceSearchResult => r !== null);
	});
}

// v3: + locality / extratags / short postal address (2026-10-23); older entries are simply not read.
const LOOKUP_CACHE_PREFIX = 'place3:';
const LOOKUP_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface LookupCacheEntry {
	place: PlaceDetails;
	ts: number;
}

function cacheKey(ref: OsmObjectRef): string {
	return `${LOOKUP_CACHE_PREFIX}${ref.osmType}:${ref.osmId}`;
}

function readLookupCache(ref: OsmObjectRef): PlaceDetails | null {
	if (typeof sessionStorage === 'undefined') return null;
	try {
		const raw = sessionStorage.getItem(cacheKey(ref));
		if (!raw) return null;
		const parsed = JSON.parse(raw) as LookupCacheEntry;
		if (Date.now() - parsed.ts > LOOKUP_CACHE_TTL_MS) {
			sessionStorage.removeItem(cacheKey(ref));
			return null;
		}
		return parsed.place;
	} catch {
		return null;
	}
}

function writeLookupCache(ref: OsmObjectRef, place: PlaceDetails): void {
	if (typeof sessionStorage === 'undefined') return;
	try {
		sessionStorage.setItem(cacheKey(ref), JSON.stringify({ place, ts: Date.now() } satisfies LookupCacheEntry));
	} catch {
		// ignore quota
	}
}

/** Look up one OSM object's details by id, cached 24h per id (place data rarely changes). */
export async function lookupPlace(searchProvider: string, ref: OsmObjectRef): Promise<PlaceDetails | null> {
	const cached = readLookupCache(ref);
	if (cached) return cached;

	return paced(async () => {
		const osmIds = `${OSM_TYPE_PREFIX[ref.osmType]}${ref.osmId}`;
		const url = `${nominatimBase(searchProvider)}/lookup?osm_ids=${osmIds}&format=jsonv2&addressdetails=1&extratags=1`;
		let data: NominatimPlace[];
		try {
			data = (await fetchJson(url)) as NominatimPlace[];
		} catch {
			return null;
		}
		const place = data[0];
		if (!place || place.lat === undefined || place.lon === undefined) return null;
		const lat = Number(place.lat);
		const lon = Number(place.lon);
		if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
		const details: PlaceDetails = {
			osmType: ref.osmType,
			osmId: ref.osmId,
			name: place.name || place.display_name?.split(',')[0] || 'Unnamed place',
			address: addressFrom(place),
			latitude: lat,
			longitude: lon,
			category: place.category ?? null,
			type: place.type ?? null,
			locality: localityFrom(place),
			...extrasFrom(place)
		};
		writeLookupCache(ref, details);
		return details;
	});
}

/**
 * The composer's "📍 Place" plain-text block: the short `📍 Name, City` line + the OSM object URL on its
 * own line, so every fediverse app shows it correctly, not just Activity+.
 * The full address stays out of the post: the link carries the exact place.
 */
export function buildPlaceShareText(result: PlaceSearchResult): string {
	return `${placePinLine(result)}\n${osmObjectUrl({ osmType: result.osmType, osmId: result.osmId })}`;
}

/**
 * Reverse-geocode coordinates to the nearest OSM object, so a Google/Apple/
 * OsmAnd link resolves to the SAME place our own 📍 posts use (`geolinks.ts`).
 * Coordinates are rounded to ~1m precision before the request: good enough
 * to identify a place, never precise enough to be a privacy concern for a
 * shared link (which already revealed the location anyway).
 */
export async function reverseGeocode(
	searchProvider: string,
	latitude: number,
	longitude: number
): Promise<PlaceSearchResult | null> {
	return paced(async () => {
		const lat = latitude.toFixed(6);
		const lon = longitude.toFixed(6);
		const url = `${nominatimBase(searchProvider)}/reverse?lat=${lat}&lon=${lon}&zoom=18&format=jsonv2&addressdetails=1`;
		try {
			const place = (await fetchJson(url)) as NominatimPlace;
			return mapResult(place);
		} catch {
			return null;
		}
	});
}

/** Great-circle distance in metres (haversine), for matching a label search to its coordinates. */
function distanceMetres(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
	const rad = Math.PI / 180;
	const dLat = (b.latitude - a.latitude) * rad;
	const dLon = (b.longitude - a.longitude) * rad;
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
	return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/** How far a named search hit may sit from the shared coordinates and still be "that place". */
const LABEL_MATCH_RADIUS_M = 300;

/**
 * Resolve any detected place signal to one OSM place (shared by `PlaceCard`
 * and `PlaceTile`): an OSM link is looked up directly; coordinates with a
 * label (an Organic Maps name, a Telegram name line) try that name first and
 * keep the hit only if it lies within `LABEL_MATCH_RADIUS_M`, else fall back
 * to reverse-geocoding the point; a bare 📍 mention is a soft text search.
 */
export async function resolvePlaceLink(searchProvider: string, link: DetectedPlaceLink): Promise<PlaceDetails | null> {
	if (link.kind === 'osm') return lookupPlace(searchProvider, { osmType: link.osmType, osmId: link.osmId });
	if (link.kind === 'coordinates') {
		if (link.label) {
			const hits = await searchPlaces(searchProvider, link.label, 5);
			const near = hits.find((hit) => distanceMetres(hit, link.coordinates) <= LABEL_MATCH_RADIUS_M);
			if (near) return lookupPlace(searchProvider, near);
		}
		const nearest = await reverseGeocode(searchProvider, link.coordinates.latitude, link.coordinates.longitude);
		return nearest ? lookupPlace(searchProvider, nearest) : null;
	}
	const [top] = await searchPlaces(searchProvider, link.text.replace(/#/g, ''), 1);
	return top ? lookupPlace(searchProvider, top) : null;
}
