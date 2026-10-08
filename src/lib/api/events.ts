/**
 * Events (Mobilizon) helpers.
 *
 * Mobilizon is not a Mastodon-API server, so it is deliberately kept OUT of
 * `detect.ts`, the `SNSType` union and megalodon's `generator()`: that path
 * throws `Unknown SNS` for anything outside its known list. Instead the
 * instance's software is probed directly and cached per origin, like
 * `detectedSNS` in `detect.ts`.
 *
 * Mobilizon may 404 the Mastodon `/api/v2/instance`, so the probe falls back to
 * the `.well-known/nodeinfo` document (the same signal megalodon's detector
 * uses, minus the missing `mobilizon` case).
 */
import { gateFetch, noteBudgetHeaders } from './http';

const CACHE_PREFIX = 'mobilizonSoftware:';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface CacheEntry {
	mobilizon: boolean;
	ts: number;
}

function originOf(serverUri: string): string {
	return serverUri.replace(/\/+$/, '');
}

function readCache(serverUri: string): boolean | null {
	if (typeof localStorage === 'undefined') return null;
	const key = CACHE_PREFIX + originOf(serverUri);
	try {
		const raw = localStorage.getItem(key);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as CacheEntry;
		if (Date.now() - parsed.ts > CACHE_TTL_MS) {
			localStorage.removeItem(key);
			return null;
		}
		return parsed.mobilizon;
	} catch {
		return null;
	}
}

function writeCache(serverUri: string, mobilizon: boolean): void {
	if (typeof localStorage === 'undefined') return;
	try {
		localStorage.setItem(
			CACHE_PREFIX + originOf(serverUri),
			JSON.stringify({ mobilizon, ts: Date.now() } satisfies CacheEntry)
		);
	} catch {
		// ignore quota
	}
}

/** Cached detection result for a server, or `null` when unknown/expired. */
export function isMobilizonCached(serverUri: string): boolean | null {
	return readCache(serverUri);
}

async function probeInstanceApi(base: string): Promise<boolean | null> {
	try {
		const res = await gateFetch(`${base}/api/v2/instance`, {
			priority: 'background',
			headers: { Accept: 'application/json' }
		});
		noteBudgetHeaders(res);
		if (!res.ok) return null;
		const data = (await res.json()) as { software?: { name?: string } };
		const name = data.software?.name?.toLowerCase();
		if (name) return name === 'mobilizon';
	} catch {
		// fall through to nodeinfo
	}
	return null;
}

async function probeNodeinfo(base: string): Promise<boolean | null> {
	try {
		const wellKnown = await gateFetch(`${base}/.well-known/nodeinfo`, {
			priority: 'background',
			headers: { Accept: 'application/json' }
		});
		noteBudgetHeaders(wellKnown);
		if (!wellKnown.ok) return null;
		const wk = (await wellKnown.json()) as { links?: Array<{ href?: string }> };
		const href = wk.links?.find((link) => link.href)?.href;
		if (!href) return null;
		const doc = await gateFetch(href, {
			priority: 'background',
			headers: { Accept: 'application/json' }
		});
		if (!doc.ok) return null;
		const data = (await doc.json()) as { software?: { name?: string } };
		const name = data.software?.name?.toLowerCase();
		if (name) return name === 'mobilizon';
	} catch {
		// give up, an unreachable instance is not Mobilizon as far as we know
	}
	return null;
}

/**
 * Whether `serverUri` runs Mobilizon. Tries `/api/v2/instance` first, then the
 * `.well-known/nodeinfo` document. The result is cached per origin for 24h.
 */
export async function isMobilizon(serverUri: string): Promise<boolean> {
	const base = originOf(serverUri);
	if (!base) return false;
	const cached = readCache(base);
	if (cached !== null) return cached;

	const fromApi = await probeInstanceApi(base);
	if (fromApi !== null) {
		writeCache(base, fromApi);
		return fromApi;
	}
	const result = (await probeNodeinfo(base)) ?? false;
	writeCache(base, result);
	return result;
}

/**
 * Whether the Events feature should be offered: the home server is a Mobilizon
 * instance. The second path: Events cached from the home timeline of a
 * non-Mobilizon server: is a future addition, at which point this becomes
 * `isMobilizon(serverUri) || cachedEvents.length > 0`.
 */
export async function eventsAvailable(serverUri: string): Promise<boolean> {
	return isMobilizon(serverUri);
}
