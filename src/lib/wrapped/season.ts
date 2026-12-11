import { gateFetch } from '$lib/api/http';
import { parseAsyncRefresh, rawRequest, server, type WrappedState } from '$lib/api/wrapped';

/**
 * One module answers "is it the season, and what is my state".
 *
 * The client never computes the date window: the server's instance document
 * says which year is running (or `null`), and that is the whole answer. Both
 * lookups fail closed: a network error, a 404 or an unreadable body means
 * "no wrapped", never an error state in the UI.
 */

const CACHE_PREFIX = 'activityWrappedSeason:';
export const SEASON_TTL_MS = 24 * 60 * 60 * 1000;

interface Entry {
	year: number | null;
	ts: number;
}

const memory = new Map<string, Entry>();

function storage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		return null;
	}
}

function host(base: string): string {
	return base.replace(/\/+$/, '');
}

function readCache(base: string): Entry | null {
	const key = CACHE_PREFIX + host(base);
	const hit = memory.get(key);
	if (hit && Date.now() - hit.ts <= SEASON_TTL_MS) return hit;
	try {
		const raw = storage()?.getItem(key);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as Entry;
		if (typeof parsed.ts !== 'number' || Date.now() - parsed.ts > SEASON_TTL_MS) {
			storage()?.removeItem(key);
			return null;
		}
		const year = typeof parsed.year === 'number' ? parsed.year : null;
		const entry = { year, ts: parsed.ts };
		memory.set(key, entry);
		return entry;
	} catch {
		return null;
	}
}

function writeCache(base: string, year: number | null): void {
	const key = CACHE_PREFIX + host(base);
	const entry = { year, ts: Date.now() };
	memory.set(key, entry);
	try {
		storage()?.setItem(key, JSON.stringify(entry));
	} catch {
		// Quota or blocked storage: the memory copy still serves this visit.
	}
}

/** Forget the cached season, for one server or all (tests, sign-out). */
export function clearSeasonCache(base?: string): void {
	if (base) {
		const key = CACHE_PREFIX + host(base);
		memory.delete(key);
		try {
			storage()?.removeItem(key);
		} catch {
			// ignore
		}
		return;
	}
	for (const key of [...memory.keys()]) clearSeasonCache(key.slice(CACHE_PREFIX.length));
}

/**
 * The year the server is running a wrapped for, or `null`. Cached 24 hours per
 * server; a failed lookup is not cached, so the next visit asks again.
 */
export async function getSeasonYear(base: string | null = server()): Promise<number | null> {
	if (!base) return null;
	const cached = readCache(base);
	if (cached) return cached.year;
	try {
		const res = await gateFetch(`${host(base)}/api/v2/instance`, {
			priority: 'background',
			headers: { Accept: 'application/json' }
		});
		if (!res.ok) return null;
		const data = (await res.json()) as { wrapstodon?: unknown };
		const year = typeof data.wrapstodon === 'number' && Number.isInteger(data.wrapstodon) ? data.wrapstodon : null;
		writeCache(base, year);
		return year;
	} catch {
		return null;
	}
}

const STATES: readonly WrappedState[] = ['eligible', 'generating', 'available', 'ineligible'];

export interface WrappedStateResult {
	state: WrappedState;
	/** Seconds until the next poll, from `Mastodon-Async-Refresh`, when present. */
	retry: number | null;
}

/** Your state for `year`. `null` (nothing to show) on any failure, 404 included. */
export async function getWrappedState(year: number): Promise<WrappedStateResult | null> {
	const res = await rawRequest(`/api/v1/annual_reports/${year}/state`, { priority: 'background' });
	if (!res || !res.ok) return null;
	try {
		const body = (await res.json()) as { state?: unknown };
		const state = STATES.find((s) => s === body.state);
		if (!state) return null;
		return { state, retry: parseAsyncRefresh(res.headers.get('Mastodon-Async-Refresh')) };
	} catch {
		return null;
	}
}

/** Season year plus state in one call: `null` when out of season or the server has none. */
export async function getSeason(): Promise<{ year: number; state: WrappedStateResult } | null> {
	const year = await getSeasonYear();
	if (year === null) return null;
	const state = await getWrappedState(year);
	return state ? { year, state } : null;
}
