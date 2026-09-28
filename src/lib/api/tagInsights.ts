/**
 * Tag insights for the hashtag bandage flip (issue #53), client-side only,
 * no new endpoints. Two jobs:
 *
 * 1. **Bandage tag choice**, "most trending" among the status's own tags.
 *    Rank by the server's trending list (`getTrendingTags`) first; when no
 *    tag overlaps, prefer per-tag 7-day usage (`getTagDetail().history`),
 *    then the first tag. GTS trends/history are empty stubs (LEARNINGS.md),
 *    so the first-tag fallback is the floor, never an error.
 * 2. **"Also related" tags + the flip's back-face carousel**, related tags
 *    have no Fediverse endpoint (research comment 15473 §3), so derive them
 *    by co-occurrence: fetch the first page of `getTagTimeline(tag)`, count
 *    the tags seen on those posts, rank, cache. Reuses the discovery circuit
 *    breaker (`isDiscoveryPaused` + every discovery call's internal guards),
 *    so a 429 cooldown serves cache/empty instead of hammering the server.
 *
 * #54 (tags.pub thesaurus) is expected to swap `getRelatedTags`'s
 * implementation for a hosted service behind this same interface.
 *
 * Caching is module-level, single-flight (the same promise is shared until
 * the TTL lapses), a flip is a peek, not a feed, so a handful of cards
 * flipping over the same tag must not fire N parallel timeline fetches.
 */
import type { Entity } from 'megalodon';
import { get } from 'svelte/store';
import { auth } from '$lib/stores/auth';
import { getTagDetail, getTagTimeline, getTrendingTags } from './discovery';
import { getDetectedSNS } from './index';
import { isDiscoveryPaused } from './rateLimit';

// ---------------------------------------------------------------------------
// Pure helpers (unit-tested in tagInsights.test.ts)
// ---------------------------------------------------------------------------

/**
 * The bandage tag: among `tags`, the one ranking highest in `trending`
 * (index order = most-trending first); `tags[0]` when nothing overlaps.
 * Case-insensitive, servers disagree on hashtag casing.
 */
export function pickBandageTag(tags: string[], trending: string[]): string | null {
	if (tags.length === 0) return null;
	const rank = new Map(trending.map((name, i) => [name.toLowerCase(), i]));
	let best = tags[0];
	let bestRank = rank.get(best.toLowerCase()) ?? Number.POSITIVE_INFINITY;
	for (const tag of tags.slice(1)) {
		const r = rank.get(tag.toLowerCase());
		if (r === undefined) continue; // never beats a trending tag over a non-ranking fallback
		if (r < bestRank) {
			best = tag;
			bestRank = r;
		}
	}
	return best;
}

/**
 * Rank co-occurring hashtags across a set of statuses: each status counts
 * each of its tags once (reblogs unpack to the original), tags in `exclude`
 * are skipped (case-insensitive, `#`-stripped), result is ranked by count
 * then name, capped at `limit`.
 */
export function rankCooccurringTags(
	statuses: Entity.Status[],
	exclude: string[] = [],
	limit = 6
): string[] {
	const excluded = new Set(exclude.map((name) => name.replace(/^#/, '').toLowerCase()));
	const counts = new Map<string, number>();
	for (const status of statuses) {
		const target = status.reblog ?? status;
		const already = new Set<string>();
		for (const tag of target.tags) {
			const name = tag.name.replace(/^#/, '');
			const key = name.toLowerCase();
			if (excluded.has(key) || already.has(key)) continue;
			already.add(key);
			counts.set(key, (counts.get(key) ?? 0) + 1);
		}
	}
	return [...counts.entries()]
		.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
		.slice(0, limit)
		.map(([name]) => name);
}

// ---------------------------------------------------------------------------
// Cached, rate-limit-guarded fetchers
// ---------------------------------------------------------------------------

interface CacheEntry<T> {
	at: number;
	value: Promise<T>;
}

const cache = new Map<string, CacheEntry<unknown>>();

// Self-reset on logout / server / account switch (this module already reads
// auth; auth must NOT import this module back, no cycle either way).
// Compared on server+account: clearAuth retains mastodonServerUri, so a
// server-only comparison would never fire on same-server logout.
function cacheOwner(): string {
	try {
		const { mastodonServerUri, currentUserAccount } = get(auth);
		return `${(mastodonServerUri ?? '').replace(/\/+$/, '')}:${currentUserAccount?.id ?? ''}`;
	} catch {
		return '';
	}
}

function cacheServer(): string {
	try {
		return (get(auth).mastodonServerUri ?? '').replace(/\/+$/, '');
	} catch {
		return '';
	}
}

/** Prefix a memory-cache key with the server (never serve A's data to B). */
function scopedKey(key: string): string {
	return `${cacheServer()}|${key}`;
}

/** Drop the whole single-flight memory cache (logout / server switch). */
export function clearTagInsightsCache(): void {
	cache.clear();
}

// Self-reset on server/account switch (this module already reads auth;
// auth must NOT import this module back, no cycle either way).
let lastCacheOwner = cacheOwner();
try {
	auth.subscribe(() => {
		const current = cacheOwner();
		if (current !== lastCacheOwner) {
			lastCacheOwner = current;
			cache.clear();
		}
	});
} catch {
	// store unavailable (SSR test), skip
}

/** Single-flight cache: one in-flight promise per key until the TTL lapses. */
function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
	const hit = cache.get(key) as CacheEntry<T> | undefined;
	if (hit && Date.now() - hit.at < ttlMs) return hit.value;
	const promise = load().catch((error) => {
		// Never cache a rejected promise for the full TTL, a transient network
		// error must not blank the flip carousel / related tags until it lapses.
		// On failure the caller's fail-soft fallback (empty state) runs, and the
		// next read retries the load.
		cache.delete(key);
		throw error;
	});
	cache.set(key, { at: Date.now(), value: promise });
	return promise;
}

/** Trending tag names, most-trending first; cached 5 min. Empty when rate-limited. */
export function getTrendingTagNames(): Promise<string[]> {
	if (isDiscoveryPaused()) return Promise.resolve(readPersistedTrending() ?? []);
	const persisted = readPersistedTrending();
	if (persisted) {
		// Stale-while-revalidate (Fix 6): paint persisted names instantly, refresh behind.
		void cached(scopedKey('tagInsights.trending'), 5 * 60_000, async () =>
			(await getTrendingTags(20)).map((tag) => tag.name)
		).then(
			(fresh) => writePersistedTrending(fresh),
			() => undefined
		);
		return Promise.resolve(persisted);
	}
	return cached(scopedKey('tagInsights.trending'), 5 * 60_000, async () => {
		const fresh = (await getTrendingTags(20)).map((tag) => tag.name);
		writePersistedTrending(fresh);
		return fresh;
	});
}

const TRENDING_PERSIST_PREFIX = 'activityplus.trendingTags.v1:';
const TRENDING_PERSIST_TTL_MS = 30 * 60_000;

function trendingPersistKey(): string | null {
	let server = '';
	try {
		server = (get(auth).mastodonServerUri ?? '').replace(/\/+$/, '');
	} catch {
		// ignore
	}
	// Logged-out / unknown server: no shared slot (would mix hosts).
	return server ? `${TRENDING_PERSIST_PREFIX}${server}` : null;
}

function readPersistedTrending(): string[] | null {
	if (typeof localStorage === 'undefined') return null;
	const key = trendingPersistKey();
	if (!key) return null;
	try {
		const raw = localStorage.getItem(key);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as { at: number; names: string[] };
		if (!Array.isArray(parsed.names) || typeof parsed.at !== 'number') return null;
		if (Date.now() - parsed.at > TRENDING_PERSIST_TTL_MS) return null;
		return parsed.names;
	} catch {
		return null;
	}
}

function writePersistedTrending(names: string[]): void {
	if (typeof localStorage === 'undefined') return;
	const key = trendingPersistKey();
	if (!key) return;
	try {
		localStorage.setItem(key, JSON.stringify({ at: Date.now(), names }));
	} catch {
		// quota, optional
	}
}

/**
 * Tag detail for the bandage history fallback, cached 30 min per tag, many
 * cards share the same tags, and this runs for every tagged card. A `null`
 * (no such tag / no history) is cached too; a `null` caused by the breaker
 * tripping is not, so the tag is retried once the cooldown lapses.
 */
function getCachedTagDetail(name: string): Promise<Entity.Tag | null> {
	const clean = name.replace(/^#/, '').toLowerCase();
	return cached(scopedKey(`tagInsights.detail.${clean}`), 30 * 60_000, async () => {
		const detail = await getTagDetail(name);
		if (detail === null && isDiscoveryPaused()) throw new Error('rate limited');
		return detail;
	});
}

/**
 * Resolve the bandage tag for a status's tags: trending rank → per-tag
 * history usage → first tag. Never rejects (discovery calls fail soft).
 *
 * The history fallback is skipped when it cannot change the answer (a single
 * tag) or cannot work (GoToSocial stubs tag history as `[]`, LEARNINGS.md),
 * since it costs one request per tag per card.
 */
export async function pickTrendingBandageTag(tags: string[]): Promise<string | null> {
	if (tags.length === 0) return null;
	const trending = await getTrendingTagNames();
	const byTrend = pickBandageTag(tags, trending);
	// A pick from the trending list, or a first-tag fallback that IS
	// trending, is already the answer. Otherwise score the whole list by
	// per-tag history usage.
	if (byTrend !== tags[0] || trending.some((t) => t.toLowerCase() === tags[0].toLowerCase())) {
		return byTrend;
	}
	if (tags.length === 1 || getDetectedSNS() === 'gotosocial' || isDiscoveryPaused()) {
		return tags[0];
	}
	let best = tags[0];
	let bestUses = -1;
	const results = await Promise.allSettled(tags.map((name) => getCachedTagDetail(name)));
	results.forEach((res, i) => {
		if (res.status !== 'fulfilled' || !res.value?.history) return;
		const uses = res.value.history.reduce(
			(sum, h) => sum + (Number.isFinite(h.uses) ? h.uses : 0),
			0
		);
		if (uses > bestUses) {
			bestUses = uses;
			best = tags[i];
		}
	});
	return best;
}

/**
 * "Also related" tags for `tag`: client co-occurrence from the first page of
 * the tag timeline, cached 10 min. Empty array on failure/rate limit, the
 * flip back face just omits the row.
 */
export function getRelatedTags(tag: string): Promise<string[]> {
	if (isDiscoveryPaused()) return Promise.resolve([]);
	const clean = tag.replace(/^#/, '').toLowerCase();
	return cached(scopedKey(`tagInsights.related.${clean}`), 10 * 60_000, async () => {
		const statuses = await getTagTimeline(tag, 40);
		return rankCooccurringTags(statuses, [clean], 6);
	});
}

/**
 * Posts for the flip's back-face carousel (`GET /api/v1/timelines/tag/:tag`,
 * newest first), cached 3 min, a flip is a peek, not a feed.
 */
export function getTagCarousel(tag: string): Promise<Entity.Status[]> {
	if (isDiscoveryPaused()) return Promise.resolve([]);
	const clean = tag.replace(/^#/, '').toLowerCase();
	return cached(scopedKey(`tagInsights.carousel.${clean}`), 3 * 60_000, () => getTagTimeline(tag, 40));
}