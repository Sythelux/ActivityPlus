/**
 * Discovery facade, the Explore surfaces of issue #49: trends
 * (tags / statuses / links), suggestions, directory, tag detail + timeline.
 *
 * Missing-API policy (locked decision #1): PROBE FIRST, SYNTHESIZE SECOND.
 * megalodon 10.3.0 exposes trending TAGS only, there is no `getTrends()` for
 * statuses or links. For those we first probe the raw endpoint
 * (`GET {server}/api/v1/trends/statuses` / `/api/v1/trends/links`); if it
 * responds we use it, if it 404s / is disabled / returns an empty stub we
 * synthesize client-side (rank hot posts from public+local timelines /
 * aggregate link cards, Phanpy's Top-Links style). We do NOT contribute
 * upstream. Every workaround site carries a `WORKAROUND:` comment.
 *
 * GTS realities this file fails soft against (see the #49 research comment):
 * `GET /api/v1/trends` alias 404s, megalodon's GTS adapter rejects
 * `getInstanceTrends/getTag/getSuggestions/getDirectory/getFollowedTags`,
 * `/api/v1/suggestions` 404s → directory fallback, trends endpoints answer
 * `200 []` stubs. Nothing here ever throws for "unsupported", callers get
 * empty arrays / nulls and render empty states (never errors).
 */
import { get } from 'svelte/store';
import type { Entity } from 'megalodon';
import { auth } from '$lib/stores/auth';
import { locale } from '$lib/i18n';
import { createClient, getPublicTimeline, getLocalTimeline, getFollowing } from './index';
import type { SNSType } from './detect';
import type { RankContext } from '$lib/discovery/rank';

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
 * Raw JSON probe of an endpoint megalodon does not expose (or whose adapter
 * rejects it). Returns `null` on 404 / error, callers fail soft.
 * Auth header included when a token exists (some timelines require it on GTS).
 */
async function probeJson<T>(path: string): Promise<T | null> {
	const { mastodonServerUri, accessToken } = get(auth);
	if (!mastodonServerUri) return null;
	const base = mastodonServerUri.replace(/\/+$/, '');
	try {
		const res = await fetch(`${base}${path}`, {
			headers: {
				Accept: 'application/json',
				...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {})
			}
		});
		if (!res.ok) return null;
		return (await res.json()) as T;
	} catch {
		return null;
	}
}

// --- Trending statuses (What's Hot) ---

/**
 * Merge the public + local timelines into a candidate pool for synthesis:
 * newest first, direct messages excluded, deduplicated by id. This is the
 * "server has no trends" path, the ranking itself lives in
 * `$lib/discovery/rank`.
 */
export async function synthesizeHotCandidates(limit = 40): Promise<Entity.Status[]> {
	const results = await Promise.allSettled([getPublicTimeline(), getLocalTimeline()]);
	const seen = new Set<string>();
	const merged: Entity.Status[] = [];
	for (const result of results) {
		if (result.status !== 'fulfilled') continue;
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
 */
export async function getTrendingStatuses(
	limit = 40
): Promise<{ statuses: Entity.Status[]; source: DiscoverySource }> {
	// WORKAROUND: megalodon 10.3.0 has no getTrends(); remove when megalodon ships it.
	const probed = await probeJson<Entity.Status[]>(`/api/v1/trends/statuses?limit=${limit}`);
	if (probed && Array.isArray(probed) && probed.length > 0) {
		return { statuses: probed, source: 'server' };
	}
	return { statuses: await synthesizeHotCandidates(limit), source: 'synthesized' };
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
 */
export async function getTrendingLinks(
	limit = 10
): Promise<{ links: TrendingLink[]; source: DiscoverySource }> {
	// WORKAROUND: megalodon 10.3.0 has no getTrends(); remove when megalodon ships it.
	interface MastodonTrendLink {
		url?: string;
		title?: string;
		description?: string;
		image?: string | null;
		authors?: Array<{ name?: string }>;
	}
	const probed = await probeJson<MastodonTrendLink[]>(`/api/v1/trends/links?limit=${limit}`);
	if (probed && Array.isArray(probed) && probed.length > 0) {
		const links: TrendingLink[] = probed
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
		return { links, source: 'server' };
	}
	const pool = await synthesizeHotCandidates(40);
	return { links: aggregateLinkCards(pool, limit), source: 'synthesized' };
}

// --- Trending tags ---

/**
 * Trending tags via megalodon's `getInstanceTrends()` (`GET /api/v1/trends`).
 * When the adapter rejects it (GTS/Pixelfed) or the alias 404s, fall back to
 * a raw probe of the explicit `/api/v1/trends/tags` path (GTS answers
 * `200 []` there), else empty, never throws.
 */
export async function getTrendingTags(limit = 20): Promise<Entity.Tag[]> {
	try {
		const res = await createClient().getInstanceTrends(limit);
		return res.data ?? [];
	} catch {
		// WORKAROUND: megalodon 10.3.0 adapters (gotosocial/pixelfed) reject getInstanceTrends(); probe the explicit path instead.
		const probed = await probeJson<Entity.Tag[]>(`/api/v1/trends/tags?limit=${limit}`);
		return probed ?? [];
	}
}

/** Tag detail (`GET /api/v1/tags/:id`), name in, detail (with 7-day history) or null out. */
export async function getTagDetail(name: string): Promise<Entity.Tag | null> {
	const clean = name.replace(/^#/, '');
	try {
		const res = await createClient().getTag(clean);
		return res.data;
	} catch {
		// WORKAROUND: megalodon 10.3.0's gotosocial adapter rejects getTag(); probe raw (history may be []).
		return probeJson<Entity.Tag>(`/api/v1/tags/${encodeURIComponent(clean)}`);
	}
}

/** Tag timeline (`GET /api/v1/timelines/tag/:tag`), newest first; empty on failure. */
export async function getTagTimeline(tag: string, limit = 40): Promise<Entity.Status[]> {
	const clean = tag.replace(/^#/, '');
	try {
		const res = await createClient().getTagTimeline(clean, { limit });
		return res.data ?? [];
	} catch {
		// WORKAROUND: fall back to a raw probe when the adapter rejects the call.
		const probed = await probeJson<Entity.Status[]>(
			`/api/v1/timelines/tag/${encodeURIComponent(clean)}?limit=${limit}`
		);
		return probed ?? [];
	}
}

// --- People: suggestions → directory fallback ---

/**
 * Directory accounts (`GET /api/v1/directory`), local + active order.
 * Adapters that reject it (gotosocial/pixelfed) fall back to a raw probe.
 */
export async function getDirectoryAccounts(limit = 20): Promise<Entity.Account[]> {
	try {
		const res = await createClient().getInstanceDirectory({
			local: true,
			order: 'active',
			limit
		});
		return res.data ?? [];
	} catch {
		// WORKAROUND: megalodon 10.3.0 gotosocial/pixelfed adapters reject getInstanceDirectory(); probe raw.
		const probed = await probeJson<Entity.Account[]>(
			`/api/v1/directory?local=true&order=active&limit=${limit}`
		);
		return probed ?? [];
	}
}

/**
 * Suggested people: `GET /api/v1/suggestions` first (auth); on 404 /
 * NotImplementedError / empty, fall back to the profile directory
 * (`GET /api/v1/directory`), the People tab must degrade, never error
 * (GTS: suggestions 404 → directory). The signed-in user is always filtered
 * out (the directory has no such filter).
 */
export async function getSuggestedPeople(
	limit = 20
): Promise<{ accounts: Entity.Account[]; source: 'suggestions' | 'directory' }> {
	const me = get(auth).currentUserAccount;
	const notMe = (account: Entity.Account): boolean => !me || account.id !== me.id;

	try {
		const res = await createClient().getSuggestions(limit);
		const accounts = (res.data ?? []).filter(notMe);
		if (accounts.length > 0) return { accounts, source: 'suggestions' };
	} catch {
		// suggestions missing → directory fallback below
	}
	return { accounts: (await getDirectoryAccounts(limit)).filter(notMe), source: 'directory' };
}

/** Hashtags the viewer follows (`GET /api/v1/followed_tags`); empty when the adapter rejects it. */
export async function getFollowedTags(): Promise<Entity.Tag[]> {
	try {
		const res = await createClient().getFollowedTags();
		return res.data ?? [];
	} catch {
		// gotosocial/pleroma adapters reject it, affinity degrades to follows only
		return [];
	}
}

/**
 * Gather the affinity inputs for `$lib/discovery/rank`, followed authors
 * (first page of the viewer's following), followed tags, and the UI language.
 * Every input is best-effort: a failure narrows affinity, never blocks Hot.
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
		return await getFollowing(accountId);
	} catch {
		// affinity degrades to tags + language only
		return [];
	}
}

// --- Server-variant feature detection (grey-not-hide, STYLE_GUIDE) ---

/** Which Explore subtabs the detected server can feed (per the issue #49 variant table). */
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
 * Static support per SNS, from the issue #49 server-variant table:
 *
 * - Pixelfed: tags ❌, suggestions ❌ (and directory ❌) → grey Tags + People.
 * - Friendica / Firefish: tags ❌ → grey Tags; suggestions = probe → keep People.
 * - hot / links columns marked ❌/probe are NEVER greyed: decision #1 makes
 *   them probe-then-synthesize, so they always have a path (empty state at
 *   worst). Discover is always available.
 *
 * Grey-not-hide: unsupported tabs stay visible, disabled (`opacity-40`)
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
