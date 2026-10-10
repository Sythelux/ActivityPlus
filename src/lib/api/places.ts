/**
 * Nominatim-backed place lookups (issue #67). Nominatim is the "Maps search
 * provider" (Settings → Providers → Maps, `settings.mapsSearchProvider`,
 * off by default like every other provider in this app, Jitsi, Keyoxide,
 * streams, event servers): CORS is open, confirmed live against
 * `nominatim.openstreetmap.org`, no auth needed.
 *
 * Usage policy (<https://operations.osmfoundation.org/policies/nominatim/>):
 * at most **1 request/second**, no search-as-you-type autocomplete, and
 * identify the application. A browser `fetch` cannot set a custom
 * `User-Agent` (blocked by the platform), so identification relies on the
 * `Referer` header the browser sends automatically, the policy explicitly
 * accepts that. `paced()` below enforces the 1 req/s ceiling globally
 * (per tab), independent of `gateFetch`'s per-origin concurrency queue
 * (which allows bursts of 4, too fast for Nominatim on its own).
 *
 * `places.pub` (`docs/research/places-local.md` §2) is used only as an
 * **identifier scheme** (`placesPubUrl` in `geolinks.ts`): every request
 * against it 500'd when tested live, so its data is never fetched, all
 * actual place data comes from Nominatim, keyed by the same OSM
 * node/way/relation id places.pub uses.
 */
import { gateFetch, noteBudgetHeaders } from './http';
import { osmObjectUrl, type OsmObjectRef, type OsmType } from './geolinks';

export interface PlaceSearchResult {
	osmType: OsmType;
	osmId: string;
	name: string;
	displayName: string;
	latitude: number;
	longitude: number;
	category: string | null;
	type: string | null;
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
		type: place.type ?? null
	};
}

/** Formatted address: `display_name` with the leading name segment stripped, when it's a clean prefix match. */
function addressFrom(place: NominatimPlace): string | null {
	if (!place.display_name) return null;
	const parts = place.display_name.split(', ');
	if (place.name && parts[0] === place.name) parts.shift();
	return parts.join(', ') || null;
}

async function fetchJson(url: string): Promise<unknown> {
	const res = await gateFetch(url, { priority: 'view', headers: { Accept: 'application/json' } });
	noteBudgetHeaders(res);
	if (!res.ok) throw new Error(`Nominatim responded ${res.status}`);
	return res.json();
}

/**
 * Free-text search. Per the usage policy this must be triggered on submit
 * (Enter / a button), never as the user types, callers must not call this
 * per keystroke.
 */
export async function searchPlaces(searchProvider: string, query: string, limit = 8): Promise<PlaceSearchResult[]> {
	const trimmed = query.trim();
	if (!trimmed) return [];
	return paced(async () => {
		const url = `${nominatimBase(searchProvider)}/search?q=${encodeURIComponent(trimmed)}&format=jsonv2&limit=${limit}`;
		const data = (await fetchJson(url)) as NominatimPlace[];
		return data.map(mapResult).filter((r): r is PlaceSearchResult => r !== null);
	});
}

const LOOKUP_CACHE_PREFIX = 'place:';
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
		const url = `${nominatimBase(searchProvider)}/lookup?osm_ids=${osmIds}&format=jsonv2`;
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
			type: place.type ?? null
		};
		writeLookupCache(ref, details);
		return details;
	});
}

/**
 * The composer's "📍 Place" plain-text block (issue #67 §3 "Composer:
 * '📍 Place'"): `📍 name, address` + the OSM object URL on its own line, so
 * every fediverse app shows it correctly, not just Activity+.
 */
export function buildPlaceShareText(result: PlaceSearchResult): string {
	const addressParts = result.displayName.split(', ');
	if (addressParts[0] === result.name) addressParts.shift();
	const address = addressParts.join(', ');
	const line = address ? `📍 ${result.name}, ${address}` : `📍 ${result.name}`;
	return `${line}\n${osmObjectUrl({ osmType: result.osmType, osmId: result.osmId })}`;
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
		const url = `${nominatimBase(searchProvider)}/reverse?lat=${lat}&lon=${lon}&zoom=18&format=jsonv2`;
		try {
			const place = (await fetchJson(url)) as NominatimPlace;
			return mapResult(place);
		} catch {
			return null;
		}
	});
}
