/**
 * Discovery facade for the Explore surfaces: trends
 * (tags / statuses / links), suggestions, directory, tag detail + timeline.
 *
 * Missing-API policy: PROBE FIRST, SYNTHESIZE SECOND.
 * megalodon 10.3.0 exposes trending TAGS only: there is no `getTrends()` for
 * statuses or links. For those we first probe the raw endpoint
 * (`GET {server}/api/v1/trends/statuses` / `/api/v1/trends/links`); if it
 * responds we use it, if it 404s / is disabled / returns an empty stub we
 * synthesize client-side (rank hot posts from public+local timelines /
 * aggregate link cards: Phanpy's Top-Links style). We do NOT contribute
 * upstream. Every workaround site carries a `WORKAROUND:` comment.
 *
 * Rate-limit policy: a 429 is NOT "endpoint missing".
 * `probeJson` distinguishes 404/other 4xx (→ synthesize path OK) from
 * 429 / Retry-After (→ stop: no synthesis, no further probes). After a 429
 * (or a run of unexpected failures) the circuit breaker in
 * `$lib/api/rateLimit` pauses discovery network calls for a cooldown
 * (honouring `Retry-After`, default 60s, persisted in localStorage).
 * During cooldown every function here serves cache/empty results and sets
 * `rateLimited: true`: callers (Explore pages) show what they already have
 * with a non-blocking notice instead of hammering the server.
 *
 * GTS realities this file fails soft against:
 * `GET /api/v1/trends` alias 404s, megalodon's GTS adapter rejects
 * `getInstanceTrends/getTag/getSuggestions/getDirectory/getFollowedTags`,
 * `/api/v1/suggestions` 404s → directory fallback, trends endpoints answer
 * `200 []` stubs. Nothing here ever throws for "unsupported": callers get
 * empty arrays / nulls and render empty states (never errors).
 */
import { get } from 'svelte/store';
import type { Entity } from 'megalodon';
import { auth } from '$lib/stores/auth';
import { locale } from '$lib/i18n';
import { appCall, getPublicTimeline, getLocalTimeline, getFollowing } from './index';
import { gateFetch, noteBudgetHeaders } from './http';
import type { SNSType } from './detect';
import { normalizeTag, normalizeTags, type TagCounts } from '$lib/tagUsage';
import { rankHot, readHotCache, writeHotCache, type RankContext } from '$lib/discovery/rank';
import {
	interactionScores,
	pickSeeds,
	rankPeopleYouMightKnow,
	type PersonSuggestion
} from '$lib/discovery/peopleYouMightKnow';
import {
	isDiscoveryPaused,
	noteDiscoveryError,
	noteDiscoveryOk,
	noteRateLimited,
	parseRetryAfterMs
} from './rateLimit';

/** Where a discovery result came from: the server endpoint or our client-side synthesis. */
export type DiscoverySource = 'server' | 'synthesized';

/** A trending link, either probed from `/api/v1/trends/links` or aggregated from link cards. */
export interface TrendingLink {
	url: string;
	title: string;
	description: string;
	image: string | null;
	/** Distinct posts sharing this link (server trends expose no count → best-effort from authors). */
	shares: number;
	/** Summed boosts / favourites across the posts featuring this link (aggregation path). */
	boosts: number;
	favourites: number;
}

/**
 * Outcome of a raw endpoint probe: the 404-vs-429 distinction the user
 * report asked for. `missing` means "safe to synthesize"; `limited` means
 * "bail out now, do not fire anything else".
 */
export type ProbeOutcome<T> =
	| { kind: 'ok'; data: T }
	/** Endpoint absent / unsupported (404, other 4xx, empty stub) → synthesize. */
	| { kind: 'missing' }
	/** Network unreachable or 5xx, do not synthesize (it would hit the same server). */
	| { kind: 'unreachable' }
	/** Rate limited (429 or breaker already open) → stop, serve what we have. */
	| { kind: 'limited'; retryAfterMs?: number };

/**
 * Raw JSON probe of an endpoint megalodon does not expose (or whose adapter
 * rejects it). Auth header included when a token exists (some timelines
 * require it on GTS). Never throws; the kind tells the caller whether to
 * synthesize (missing) or bail (limited).
 */
async function probeJson<T>(path: string): Promise<ProbeOutcome<T>> {
	// Circuit already open → do not even ask (acceptance: zero further calls).
	if (isDiscoveryPaused()) return { kind: 'limited' };
	const { mastodonServerUri, accessToken } = get(auth);
	if (!mastodonServerUri) return { kind: 'missing' };
	const base = mastodonServerUri.replace(/\/+$/, '');
	try {
		const res = await gateFetch(`${base}${path}`, {
			priority: 'background',
			headers: {
				Accept: 'application/json',
				...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {})
			}
		});
		noteBudgetHeaders(res);
		if (res.status === 429) {
			const retryAfterMs = parseRetryAfterMs(res.headers.get('Retry-After'));
			noteRateLimited(retryAfterMs);
			return { kind: 'limited', retryAfterMs };
		}
		if (res.status >= 500) {
			// Server struggling, count as a failure, do not pile on via synthesis.
			noteDiscoveryError(Object.assign(new Error(`HTTP ${res.status}`), { status: res.status }));
			return isDiscoveryPaused() ? { kind: 'limited' } : { kind: 'unreachable' };
		}
		if (!res.ok) return { kind: 'missing' };
		const data = (await res.json()) as T;
		noteDiscoveryOk();
		return { kind: 'ok', data };
	} catch (err: unknown) {
		// fetch threw (DNS/offline/CORS), not an endpoint gap.
		if (noteDiscoveryError(err)) return { kind: 'limited' };
		return { kind: 'unreachable' };
	}
}

// --- Trending statuses (What's Hot) ---

/**
 * Merge the public + local timelines into a candidate pool for synthesis:
 * newest first, direct messages excluded, deduplicated by id. This is the
 * "server has no trends" path: the ranking itself lives in
 * `$lib/discovery/rank`. Aborts up front (and mid-merge) when the circuit
 * breaker is open so a rate-limited server gets zero extra timeline calls.
 */
export async function synthesizeHotCandidates(limit = 40): Promise<Entity.Status[]> {
	if (isDiscoveryPaused()) return [];
	const results = await Promise.allSettled([getPublicTimeline(), getLocalTimeline()]);
	const seen = new Set<string>();
	const merged: Entity.Status[] = [];
	for (const result of results) {
		if (result.status === 'rejected') {
			// A 429 here trips the breaker; other errors count toward it.
			noteDiscoveryError(result.reason);
			continue;
		}
		for (const status of result.value) {
			if (status.visibility === 'direct') continue;
			if (seen.has(status.id)) continue;
			seen.add(status.id);
			merged.push(status);
		}
	}
	merged.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
	return merged.slice(0, limit);
}

/**
 * Trending (hot) statuses: probe `GET /api/v1/trends/statuses` first; when the
 * server has no such endpoint (404), trends disabled, or returns an empty
 * stub (GTS `200 []`), synthesize a pool from the public + local timelines.
 * On 429 / open breaker: return empty + `rateLimited: true` WITHOUT
 * synthesizing (that was the death spiral: a 429 used to fall through and
 * fire *more* timeline requests).
 */
export async function getTrendingStatuses(
	limit = 40
): Promise<{ statuses: Entity.Status[]; source: DiscoverySource; rateLimited: boolean }> {
	if (isDiscoveryPaused()) return { statuses: [], source: 'server', rateLimited: true };
	// WORKAROUND: megalodon 10.3.0 has no getTrends(); remove when megalodon ships it.
	const probed = await probeJson<Entity.Status[]>(`/api/v1/trends/statuses?limit=${limit}`);
	if (probed.kind === 'limited') {
		return { statuses: [], source: 'server', rateLimited: true };
	}
	if (probed.kind === 'ok' && Array.isArray(probed.data) && probed.data.length > 0) {
		return { statuses: probed.data, source: 'server', rateLimited: false };
	}
	// Network/5xx: do not synthesize, public+local would hit the same host.
	if (probed.kind === 'unreachable') {
		return { statuses: [], source: 'synthesized', rateLimited: isDiscoveryPaused() };
	}
	// 404 / empty stub → synthesize (fallback path when not rate-limited).
	const statuses = await synthesizeHotCandidates(limit);
	return { statuses, source: 'synthesized', rateLimited: isDiscoveryPaused() };
}

// --- Trending links ---

/** Strip tracking params + fragment so the same story aggregates under one key. */
function normalizeLinkUrl(raw: string): string {
	try {
		const url = new URL(raw);
		for (const key of [...url.searchParams.keys()]) {
			if (/^(utm_|fbclid|gclid|mc_)/i.test(key)) url.searchParams.delete(key);
		}
		url.hash = '';
		return url.toString();
	} catch {
		return raw;
	}
}

function hostOf(url: string): string {
	try {
		return new URL(url).host;
	} catch {
		return '';
	}
}

/**
 * Aggregate link-card posts the way Phanpy's Top-Links does: group by the
 * normalised URL, count distinct sharers, sum boosts and favourites, sort
 * shares → boosts → favourites. Used when `/api/v1/trends/links` is missing.
 */
export function aggregateLinkCards(statuses: Entity.Status[], limit = 10): TrendingLink[] {
	interface Bucket {
		url: string;
		title: string;
		description: string;
		image: string | null;
		shares: number;
		boosts: number;
		favourites: number;
		ids: Set<string>;
	}
	const buckets = new Map<string, Bucket>();

	for (const status of statuses) {
		if (status.visibility === 'direct') continue;
		const target = status.reblog ?? status;
		const card = target.card;
		if (!card || card.type !== 'link' || !card.url) continue;
		const key = normalizeLinkUrl(card.url);
		let bucket = buckets.get(key);
		if (!bucket) {
			bucket = {
				url: card.url,
				title: card.title || '',
				description: card.description || '',
				image: card.image ?? null,
				shares: 0,
				boosts: 0,
				favourites: 0,
				ids: new Set()
			};
			buckets.set(key, bucket);
		}
		// One share per distinct original status; counters come from the original.
		if (!bucket.ids.has(target.id)) {
			bucket.ids.add(target.id);
			bucket.shares += 1;
			bucket.boosts += target.reblogs_count;
			bucket.favourites += target.favourites_count;
		}
	}

	return [...buckets.values()]
		.sort(
			(a, b) => b.shares - a.shares || b.boosts - a.boosts || b.favourites - a.favourites
		)
		.slice(0, limit)
		.map(({ ids: _ids, ...bucket }) => bucket);
}

/**
 * Trending links: probe `GET /api/v1/trends/links` first; otherwise aggregate
 * link cards from the public + local timelines (Phanpy Top-Links style).
 * Bails without aggregating when rate-limited (aggregation needs the same
 * timeline fetches as Hot synthesis).
 */
export async function getTrendingLinks(
	limit = 10
): Promise<{ links: TrendingLink[]; source: DiscoverySource; rateLimited: boolean }> {
	if (isDiscoveryPaused()) return { links: [], source: 'server', rateLimited: true };
	// WORKAROUND: megalodon 10.3.0 has no getTrends(); remove when megalodon ships it.
	interface MastodonTrendLink {
		url?: string;
		title?: string;
		description?: string;
		image?: string | null;
		authors?: Array<{ name?: string }>;
	}
	const probed = await probeJson<MastodonTrendLink[]>(`/api/v1/trends/links?limit=${limit}`);
	if (probed.kind === 'limited') {
		return { links: [], source: 'server', rateLimited: true };
	}
	if (probed.kind === 'ok' && Array.isArray(probed.data) && probed.data.length > 0) {
		const links: TrendingLink[] = probed.data
			.filter((link): link is MastodonTrendLink & { url: string } => Boolean(link.url))
			.slice(0, limit)
			.map((link) => ({
				url: link.url,
				title: link.title ?? '',
				description: link.description ?? '',
				image: link.image ?? null,
				// Server trends expose no engagement counts, approximate with author spread.
				shares: Math.max(1, link.authors?.length ?? 1),
				boosts: 0,
				favourites: 0
			}));
		return { links, source: 'server', rateLimited: false };
	}
	if (probed.kind === 'unreachable') {
		return { links: [], source: 'synthesized', rateLimited: isDiscoveryPaused() };
	}
	const pool = await synthesizeHotCandidates(40);
	return {
		links: aggregateLinkCards(pool, limit),
		source: 'synthesized',
		rateLimited: isDiscoveryPaused()
	};
}

// --- Trending tags ---

/**
 * Trending tags via megalodon's `getInstanceTrends()` (`GET /api/v1/trends`).
 * When the adapter rejects it (GTS/Pixelfed) or the alias 404s, fall back to
 * a raw probe of the explicit `/api/v1/trends/tags` path (GTS answers
 * `200 []` there), else empty: never throws. Rate-limited → empty, no probe.
 *
 * History counts are repaired here, at the boundary: Mastodon sends
 * them as strings while the `Entity.Tag` type claims numbers, so every
 * consumer downstream would sum `NaN`s into `0` (`$lib/tagUsage`).
 */
export async function getTrendingTags(limit = 20): Promise<TagCounts[]> {
	if (isDiscoveryPaused()) return [];
	try {
		const res = await appCall((client) => client.getInstanceTrends(limit), { silent: true });
		noteDiscoveryOk();
		return normalizeTags(res.data ?? []);
	} catch (err: unknown) {
		// 429 / open breaker → bail before the fallback probe.
		if (noteDiscoveryError(err) || isDiscoveryPaused()) return [];
		// WORKAROUND: megalodon 10.3.0 adapters (gotosocial/pixelfed) reject getInstanceTrends(); probe the explicit path instead.
		const probed = await probeJson<Entity.Tag[]>(`/api/v1/trends/tags?limit=${limit}`);
		if (probed.kind === 'ok') return normalizeTags(probed.data ?? []);
		return [];
	}
}

/** Tag detail (`GET /api/v1/tags/:id`), name in, detail (with 7-day history) or null out. */
export async function getTagDetail(name: string): Promise<TagCounts | null> {
	if (isDiscoveryPaused()) return null;
	const clean = name.replace(/^#/, '');
	try {
		const res = await appCall((client) => client.getTag(clean), { silent: true });
		noteDiscoveryOk();
		// History counts arrive as strings, repair them at the boundary.
		return res.data ? normalizeTag(res.data) : null;
	} catch (err: unknown) {
		if (noteDiscoveryError(err) || isDiscoveryPaused()) return null;
		// WORKAROUND: megalodon 10.3.0's gotosocial adapter rejects getTag(); probe raw (history may be []).
		const probed = await probeJson<Entity.Tag>(`/api/v1/tags/${encodeURIComponent(clean)}`);
		return probed.kind === 'ok' && probed.data ? normalizeTag(probed.data) : null;
	}
}

/** Tag timeline (`GET /api/v1/timelines/tag/:tag`), newest first; empty on failure. */
export async function getTagTimeline(tag: string, limit = 40): Promise<Entity.Status[]> {
	if (isDiscoveryPaused()) return [];
	const clean = tag.replace(/^#/, '');
	try {
		const res = await appCall((client) => client.getTagTimeline(clean, { limit }), { silent: true });
		noteDiscoveryOk();
		return res.data ?? [];
	} catch (err: unknown) {
		if (noteDiscoveryError(err) || isDiscoveryPaused()) return [];
		// WORKAROUND: fall back to a raw probe when the adapter rejects the call.
		const probed = await probeJson<Entity.Status[]>(
			`/api/v1/timelines/tag/${encodeURIComponent(clean)}?limit=${limit}`
		);
		return probed.kind === 'ok' ? probed.data ?? [] : [];
	}
}

// --- People: suggestions → directory fallback ---

/**
 * Directory accounts (`GET /api/v1/directory`), local + active order.
 * Adapters that reject it (gotosocial/pixelfed) fall back to a raw probe.
 */
export async function getDirectoryAccounts(limit = 20): Promise<Entity.Account[]> {
	if (isDiscoveryPaused()) return [];
	try {
		const res = await appCall(
			(client) =>
				client.getInstanceDirectory({
					local: true,
					order: 'active',
					limit
				}),
			{ silent: true }
		);
		noteDiscoveryOk();
		return res.data ?? [];
	} catch (err: unknown) {
		if (noteDiscoveryError(err) || isDiscoveryPaused()) return [];
		// WORKAROUND: megalodon 10.3.0 gotosocial/pixelfed adapters reject getInstanceDirectory(); probe raw.
		const probed = await probeJson<Entity.Account[]>(
			`/api/v1/directory?local=true&order=active&limit=${limit}`
		);
		return probed.kind === 'ok' ? probed.data ?? [] : [];
	}
}

/**
 * Suggested people: `GET /api/v1/suggestions` first (auth); on 404 /
 * NotImplementedError / empty, fall back to the profile directory
 * (`GET /api/v1/directory`): the People tab must degrade, never error
 * (GTS: suggestions 404 → directory). The signed-in user is always filtered
 * out (the directory has no such filter). Rate-limited → empty, no directory
 * fallback (that would be one more request against a throttled server).
 */
export async function getSuggestedPeople(
	limit = 20
): Promise<{
	accounts: Entity.Account[];
	source: 'suggestions' | 'directory';
	rateLimited: boolean;
}> {
	if (isDiscoveryPaused()) return { accounts: [], source: 'suggestions', rateLimited: true };
	const me = get(auth).currentUserAccount;
	const notMe = (account: Entity.Account): boolean => !me || account.id !== me.id;

	try {
		const res = await appCall((client) => client.getSuggestions(limit), { silent: true });
		noteDiscoveryOk();
		const accounts = (res.data ?? []).filter(notMe);
		if (accounts.length > 0) return { accounts, source: 'suggestions', rateLimited: false };
	} catch (err: unknown) {
		// suggestions missing → directory fallback below (unless rate-limited)
		if (noteDiscoveryError(err) || isDiscoveryPaused()) {
			return { accounts: [], source: 'suggestions', rateLimited: true };
		}
	}
	const accounts = (await getDirectoryAccounts(limit)).filter(notMe);
	return { accounts, source: 'directory', rateLimited: isDiscoveryPaused() };
}

/** How many seeds' following lists "people you might know" fetches per lookup. */
const PEOPLE_SEED_COUNT = 5;
/** How many ranked people one lookup keeps (Discover shows 6, the People page all). */
const PEOPLE_CACHE_SIZE = 24;
/** Ranked people cache TTL, the lookup is ~9 requests, so keep it a while. */
export const PEOPLE_CACHE_TTL_MS = 30 * 60 * 1000;

interface PeopleCacheEntry {
	ts: number;
	people: PersonSuggestion[];
}

function peopleCacheKey(server: string, meId: string): string {
	return `activityplus.discovery.people.${server}.${meId}`;
}

function readPeopleCache(server: string, meId: string): PersonSuggestion[] | null {
	if (typeof localStorage === 'undefined' || !server) return null;
	try {
		const raw = localStorage.getItem(peopleCacheKey(server, meId));
		if (!raw) return null;
		const entry = JSON.parse(raw) as PeopleCacheEntry;
		if (Date.now() - entry.ts > PEOPLE_CACHE_TTL_MS) return null;
		return entry.people;
	} catch {
		return null;
	}
}

function writePeopleCache(server: string, meId: string, people: PersonSuggestion[]): void {
	if (typeof localStorage === 'undefined' || !server) return;
	try {
		const entry: PeopleCacheEntry = { ts: Date.now(), people };
		localStorage.setItem(peopleCacheKey(server, meId), JSON.stringify(entry));
	} catch {
		// quota / blocked storage, next load just looks up again
	}
}

let peopleInFlight: Promise<PersonSuggestion[]> | null = null;

/**
 * People you might know: friends of friends + followers not followed back,
 * ranked by the viewer's past interactions (see `$lib/discovery/peopleYouMightKnow`).
 *
 * Cache-first: the ranked list lives in localStorage for PEOPLE_CACHE_TTL_MS
 * per server + account, and concurrent callers share one in-flight lookup, so
 * Discover and the People page cost one lookup per TTL between them.
 * A lookup is bounded to 4 + PEOPLE_SEED_COUNT requests (+1 when `following`
 * isn't passed in); each fails soft and the seed stage stops as soon as the
 * circuit breaker opens. Empty results aren't cached.
 */
export async function getPeopleYouMightKnow(
	limit = 6,
	following?: Entity.Account[]
): Promise<PersonSuggestion[]> {
	const { mastodonServerUri: server, currentUserAccount: me } = get(auth);
	if (!me) return [];
	const cached = readPeopleCache(server, me.id);
	if (cached) return cached.slice(0, limit);
	if (isDiscoveryPaused()) return [];

	peopleInFlight ??= lookupPeople(me.id, following).finally(() => {
		peopleInFlight = null;
	});
	const people = await peopleInFlight;
	if (people.length > 0) writePeopleCache(server, me.id, people);
	return people.slice(0, limit);
}

function lookupPeople(
	meId: string,
	knownFollowing?: Entity.Account[]
): Promise<PersonSuggestion[]> {
	return appCall(async (client) => {
		const soft = async <T>(load: () => Promise<{ data: T }>, empty: T): Promise<T> => {
			if (isDiscoveryPaused()) return empty;
			try {
				const res = await load();
				noteDiscoveryOk();
				return res.data ?? empty;
			} catch (err: unknown) {
				noteDiscoveryError(err);
				return empty;
			}
		};

		const [following, followers, myStatuses, favourites] = await Promise.all([
			knownFollowing ?? safeFollowing(meId),
			soft(() => client.getAccountFollowers(meId, { limit: 80 }), [] as Entity.Account[]),
			soft(() => client.getAccountStatuses(meId, { exclude_replies: false, limit: 40 }), [] as Entity.Status[]),
			soft(() => client.getFavourites({ limit: 40 }), [] as Entity.Status[])
		]);

		const scores = interactionScores(myStatuses, favourites, meId);
		const seedFollowing = new Map<string, Entity.Account[]>();
		for (const seed of pickSeeds(following, followers, scores, PEOPLE_SEED_COUNT)) {
			if (isDiscoveryPaused()) break;
			seedFollowing.set(
				seed.id,
				await soft(() => client.getAccountFollowing(seed.id, { limit: 80 }), [] as Entity.Account[])
			);
		}

		// `following` is only the first page (80), so people past it would rank as
		// strangers. Over-fetch, then confirm with one relationships call and drop
		// anyone already followed or requested.
		const ranked = rankPeopleYouMightKnow(
			{ meId, following, followers, myStatuses, favourites, seedFollowing },
			PEOPLE_CACHE_SIZE * 2
		);
		if (ranked.length === 0) return ranked;
		const relationships = await soft(
			() => client.getRelationships(ranked.map((s) => s.account.id)),
			[] as Entity.Relationship[]
		);
		const known = new Set(
			relationships.filter((r) => r.following || r.requested).map((r) => r.id)
		);
		return ranked.filter((s) => !known.has(s.account.id)).slice(0, PEOPLE_CACHE_SIZE);
	}, { silent: true }).catch(() => []);
}

/** Hashtags the viewer follows (`GET /api/v1/followed_tags`); empty when the adapter rejects it. */
export async function getFollowedTags(): Promise<Entity.Tag[]> {
	if (isDiscoveryPaused()) return [];
	try {
		const res = await appCall((client) => client.getFollowedTags(), { silent: true });
		noteDiscoveryOk();
		return res.data ?? [];
	} catch (err: unknown) {
		// gotosocial/pleroma adapters reject it, affinity degrades to follows only
		noteDiscoveryError(err);
		return [];
	}
}

/**
 * Gather the affinity inputs for `$lib/discovery/rank`: followed authors
 * (first page of the viewer's following), followed tags, and the UI language.
 * Every input is best-effort: a failure narrows affinity, never blocks Hot.
 * When the circuit breaker is open, returns an empty context without network
 * calls (affinity degrades; the caller should already be serving cache).
 *
 * Callers that already fetched the viewer's following (e.g. Discover's
 * people-you-know widget) pass it in so `getFollowing` runs once per load;
 * omit the argument to fetch it here.
 */
export async function buildRankContext(
	following?: Entity.Account[]
): Promise<RankContext> {
	const followedAuthorIds = new Set<string>();
	const followedTagNames = new Set<string>();
	const me = get(auth).currentUserAccount;

	if (isDiscoveryPaused()) {
		return { followedAuthorIds, followedTagNames, preferredLang: get(locale) };
	}

	const list = following ?? (me ? await safeFollowing(me.id) : []);
	for (const account of list) followedAuthorIds.add(account.id);
	try {
		for (const tag of await getFollowedTags()) followedTagNames.add(tag.name.toLowerCase());
	} catch {
		// affinity degrades
	}

	return {
		followedAuthorIds,
		followedTagNames,
		preferredLang: get(locale)
	};
}

/** First page of `accountId`'s following; empty on failure (affinity narrows, never blocks). */
async function safeFollowing(accountId: string): Promise<Entity.Account[]> {
	try {
		const res = await getFollowing(accountId);
		noteDiscoveryOk();
		return res;
	} catch (err: unknown) {
		// affinity degrades to tags + language only
		noteDiscoveryError(err);
		return [];
	}
}

// --- Hot stream: cache-first + single-flight loader ---

/** Result of the shared Hot pipeline used by /explore and /explore/hot. */
export interface HotStreamResult {
	statuses: Entity.Status[];
	/** `null` when we served the cache without a source hint. */
	source: DiscoverySource | null;
	rateLimited: boolean;
	/** True when nothing hit the network (warm cache or open breaker). */
	fromCache: boolean;
}

// Single-flight: concurrent mounts / effect re-runs share one in-flight load
// per server so a cold cache cannot fan out into a request storm.
let hotInflight: { key: string; promise: Promise<HotStreamResult> } | null = null;

/**
 * Load the ranked Hot stream for `server` with a cache-first policy:
 *
 * 1. **Warm cache** → return it immediately, skip network entirely until the
 *    rank TTL expires or the entry falls below `HOT_MIN_CACHE_LENGTH`
 *    (`readHotCache` only yields warm entries unless `allowStale` is set
 *    below for the rate-limited path: expired and pathologically small
 *    entries revalidate instead of pinning themselves for the TTL).
 * 2. **Circuit open** → serve stale cache if any (else empty),
 *    `rateLimited: true`, zero network.
 * 3. Otherwise probe/synthesize → rank context → `rankHot` → write cache,
 *    with a single in-flight request per server.
 *
 * A fresh `readHotCache` must not
 * re-run the full synthesize pipeline on every mount.
 */
export async function getHotStream(
	server: string,
	opts?: { following?: Entity.Account[]; limit?: number }
): Promise<HotStreamResult> {
	const key = server.replace(/\/+$/, '');

	// 1. Warm cache → paint, no network.
	const fresh = readHotCache(server);
	if (fresh && fresh.length > 0) {
		return {
			statuses: fresh,
			source: null,
			rateLimited: isDiscoveryPaused(server),
			fromCache: true
		};
	}

	// 2. Breaker open → stale cache or empty; never probe/synthesize.
	if (isDiscoveryPaused(server)) {
		const stale = readHotCache(server, { allowStale: true });
		if (stale && stale.length > 0) {
			return { statuses: stale, source: null, rateLimited: true, fromCache: true };
		}
		return { statuses: [], source: null, rateLimited: true, fromCache: false };
	}

	// 3. Single-flight per server.
	if (hotInflight && hotInflight.key === key) return hotInflight.promise;

	const promise = (async (): Promise<HotStreamResult> => {
		const { statuses: pool, source, rateLimited } = await getTrendingStatuses(opts?.limit ?? 40);
		// Mid-pipeline 429: do not synthesize/rank further, return what the
		// cache still has (stale allowed) so the UI can show a partial state.
		if (rateLimited || isDiscoveryPaused(server)) {
			const stale = readHotCache(server, { allowStale: true });
			const statuses = stale && stale.length > 0 ? stale : pool;
			return {
				statuses,
				source: stale && stale.length > 0 ? null : source,
				rateLimited: true,
				fromCache: Boolean(stale && stale.length > 0)
			};
		}
		const ctx = await buildRankContext(opts?.following);
		const ranked = rankHot(pool, ctx);
		// Cache a non-empty revalidation even if the breaker tripped during
		// rank-context gathering, the pool itself was fresh.
		if (ranked.length > 0) writeHotCache(server, ranked);
		const limited = isDiscoveryPaused(server);
		if (ranked.length > 0) {
			return { statuses: ranked, source, rateLimited: limited, fromCache: false };
		}
		// Empty revalidation, fall back to (stale) cache rather than wiping.
		const stale = readHotCache(server, { allowStale: true });
		return {
			statuses: stale ?? [],
			source: null,
			rateLimited: limited,
			fromCache: Boolean(stale && stale.length > 0)
		};
	})().finally(() => {
		if (hotInflight && hotInflight.key === key) hotInflight = null;
	});

	hotInflight = { key, promise };
	return promise;
}

// --- Server-variant feature detection (grey-not-hide, STYLE_GUIDE) ---

/** Which Explore subtabs the detected server can feed. */
export interface DiscoveryTabSupport {
	/** Trending tags (`/trends` family). */
	tags: boolean;
	/** What's Hot, always true: probe fails soft and we synthesize from public timelines. */
	hot: boolean;
	/** Trending links, always true: probe fails soft and we aggregate link cards. */
	links: boolean;
	/** People (suggestions → directory). */
	people: boolean;
}

/**
 * Static support per SNS:
 *
 * - Pixelfed: tags ❌, suggestions ❌ (and directory ❌) → grey Tags + People.
 * - Friendica / Firefish: tags ❌ → grey Tags; suggestions = probe → keep People.
 * - hot / links columns marked ❌/probe are NEVER greyed: the missing-API policy makes
 *   them probe-then-synthesize, so they always have a path (empty state at
 *   worst). Discover is always available.
 *
 * Grey-not-hide: unsupported tabs stay visible, disabled (`opacity-40`),
 * `Menubar` renders `disabled` tabs exactly that way.
 */
export function discoveryTabSupport(sns: SNSType): DiscoveryTabSupport {
	switch (sns) {
		case 'pixelfed':
			return { tags: false, hot: true, links: true, people: false };
		case 'friendica':
		case 'firefish':
			return { tags: false, hot: true, links: true, people: true };
		default:
			return { tags: true, hot: true, links: true, people: true };
	}
}

/** Host of a URL, '' when unparseable, used by the Links cards. */
export { hostOf as linkHost };

// Re-export the bail-out signal so Explore pages import from one place.
export { isDiscoveryPaused, discoveryCooldown } from './rateLimit';
