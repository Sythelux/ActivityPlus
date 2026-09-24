/**
 * What's Hot ranking, issue #49 (transparent, client-side, NOT user-tunable).
 *
 * The hot stream weighs dynamic interest, presence of good conversations, share
 * spread, and an explicit anti-echo-chamber balance between the top of the
 * top and mid-tier buzz further down the popularity chain. This file maps
 * each of those goals to one readable term, there is deliberately NO
 * settings UI; the ranking is transparent (readable, commented source)
 * rather than configurable (locked decision #2).
 *
 * Algorithm v1 (per the ticket, verbatim terms):
 *
 * ```ts
 * // engagement, spread (boosts) weighs more than a like, matching the old network Ripples
 * const engagement = 1 + favourites + 2*reblogs + 1.5*replies;
 * // conversation, reward posts that actually have threads ("good conversations")
 * const conversation = 1 + Math.log1p(replies);
 * // freshness, half-life ~8h
 * const freshness = Math.pow(0.5, ageHours / 8);
 * // affinity, "dynamic notion of people's interest" (followed author / followed tag / language)
 * const affinity = (followedAuthor ? 1.25 : 1) * (followedTag ? 1.2 : 1) * (langMatch ? 1.1 : 1);
 * // log-compress so mid-tier buzz can compete with famous accounts
 * const base = Math.pow(engagement, 0.6) * conversation * freshness * affinity;
 * // MMR diversity pass: greedily pick, penalising repeats by author / hashtag / source domain
 * const penalty = 1 / (1 + 0.5*seenAuthor + 0.3*seenTag + 0.4*seenDomain);
 * const score = base * penalty;
 * ```
 *
 * The `penalty` term is the whole trick: a cheap maximal-marginal-relevance
 * re-rank that directly implements the anti-echo-chamber goal, limit famous
 * repeat posters, surface mid-tier buzz. `seenAuthor` / `seenTag` /
 * `seenDomain` count how many ALREADY-PICKED posts share this post's author /
 * at least one hashtag / source domain (0 on first pick, so the top slot is
 * always the pure base score).
 *
 * The ranked result is cached in `localStorage` with a ~10 min TTL (same as
 * Phanpy's trends cache) and recomputed on refresh, see
 * `readHotCache` / `writeHotCache` below.
 *
 * Affinity inputs (followed authors / followed tags / language) are gathered
 * by `buildRankContext()` in `$lib/api/discovery`; this module stays pure so
 * the algorithm is readable on its own.
 */
import type { Entity } from 'megalodon';

/** Signals the scorer needs about the signed-in viewer. */
export interface RankContext {
	/** Accounts the viewer follows (affinity ×1.25). */
	followedAuthorIds: ReadonlySet<string>;
	/** Hashtag names the viewer follows, lowercased (affinity ×1.2). */
	followedTagNames: ReadonlySet<string>;
	/** Preferred UI language (BCP-47, e.g. `en`, `zh-cn`), affinity ×1.1 on match. */
	preferredLang?: string | undefined;
	/** Evaluation time in epoch ms (defaults to `Date.now()`; injectable for tests). */
	now?: number | undefined;
}

/** Freshness half-life in hours, a post loses half its heat every ~8h. */
export const HOT_HALF_LIFE_HOURS = 8;
/** Ranked-result cache TTL (~10 min, same as Phanpy's trends cache). */
export const HOT_CACHE_TTL_MS = 10 * 60 * 1000;
/**
 * Minimum cached stream length that still counts as warm (issue #49: a
 * session showed only 2 tiles because a pathologically small first write
 * satisfied the cache-first policy for the whole TTL). Below this the
 * entry is a degraded sample: it still serves `allowStale` readers (the
 * rate-limit bail-out must "show what we got") but never the warm path
 * the loader revalidates instead of pinning the small result. Half of
 * Discover's 9-card widget; well under the ~10 a healthy server-trends
 * fetch returns.
 */
export const HOT_MIN_CACHE_LENGTH = 5;
const HOT_CACHE_PREFIX = 'activityplus.hotRank.v1';

interface HotCacheEntry {
	ts: number;
	server: string;
	statuses: Entity.Status[];
}

/**
 * Score ONE status on the base terms (everything except the MMR penalty).
 * Reblogs are scored on the ORIGINAL post's counters, a boost spreads an
 * existing conversation, it is not a new one.
 */
export function hotBaseScore(status: Entity.Status, ctx: RankContext): number {
	const target = status.reblog ?? status;
	const now = ctx.now ?? Date.now();

	// engagement, spread (boosts) weighs more than a like, matching the old network Ripples
	const engagement =
		1 + target.favourites_count + 2 * target.reblogs_count + 1.5 * target.replies_count;
	// conversation, reward posts that actually have threads ("good conversations")
	const conversation = 1 + Math.log1p(Math.max(0, target.replies_count));

	// freshness, half-life ~8h (invalid/future dates degrade to "brand new")
	const createdMs = Date.parse(target.created_at);
	const ageHours = Number.isNaN(createdMs)
		? 0
		: Math.max(0, (now - createdMs) / (60 * 60 * 1000));
	const freshness = Math.pow(0.5, ageHours / HOT_HALF_LIFE_HOURS);

	// affinity, "dynamic notion of people's interest" (followed author / followed tag / language)
	const followedAuthor = ctx.followedAuthorIds.has(target.account.id);
	const followedTag = target.tags.some((tag) => ctx.followedTagNames.has(tag.name.toLowerCase()));
	const langMatch = matchesLanguage(target.language, ctx.preferredLang);
	const affinity =
		(followedAuthor ? 1.25 : 1) * (followedTag ? 1.2 : 1) * (langMatch ? 1.1 : 1);

	// log-compress so mid-tier buzz can compete with famous accounts
	return Math.pow(engagement, 0.6) * conversation * freshness * affinity;
}

/** Primary language subtag comparison: `zh-Hans` ~ `zh-cn` ~ `zh` all match `zh`. */
function matchesLanguage(statusLang: string | null, preferred: string | undefined): boolean {
	if (!statusLang || !preferred) return false;
	const primary = (lang: string) => lang.toLowerCase().split(/[-_]/)[0];
	return primary(statusLang) === primary(preferred);
}

/** Source domain of an account, local accounts have no domain in `acct`, so fall back to the profile URL host. */
export function accountDomain(account: Entity.Account): string {
	try {
		return new URL(account.url).host.toLowerCase();
	} catch {
		const at = account.acct.lastIndexOf('@');
		return at === -1 ? '' : account.acct.slice(at + 1).toLowerCase();
	}
}

/**
 * Rank a pool of statuses into the Hot stream: base score, then a greedy
 * MMR-style diversity re-rank penalising repeats by author / hashtag /
 * source domain (the anti-echo-chamber step). Deduplicates by status id.
 * O(n²), pools are ≤ ~80 posts, so greedy max-scan is fine.
 */
export function rankHot(statuses: Entity.Status[], ctx: RankContext): Entity.Status[] {
	const seenIds = new Set<string>();
	const pool = statuses.filter((s) => {
		if (seenIds.has(s.id)) return false;
		seenIds.add(s.id);
		return true;
	});

	const candidates = pool.map((status) => ({
		status,
		base: hotBaseScore(status, ctx),
		// Precompute diversity keys once per candidate.
		authorId: (status.reblog ?? status).account.id,
		domain: accountDomain((status.reblog ?? status).account),
		tags: (status.reblog ?? status).tags.map((tag) => tag.name.toLowerCase())
	}));

	// Greedy MMR: at each step pick the candidate with the best penalised score.
	const pickedAuthors = new Map<string, number>();
	const pickedDomains = new Map<string, number>();
	const pickedTagPosts: string[][] = []; // tag sets of already-picked posts
	const out: Entity.Status[] = [];
	const remaining = [...candidates];

	while (remaining.length > 0) {
		let bestIdx = 0;
		let bestScore = -Infinity;
		for (let i = 0; i < remaining.length; i++) {
			const c = remaining[i];
			const seenAuthor = pickedAuthors.get(c.authorId) ?? 0;
			const seenDomain = pickedDomains.get(c.domain) ?? 0;
			// A picked post "shares a tag" with this one when they intersect.
			let seenTag = 0;
			for (const picked of pickedTagPosts) {
				if (c.tags.some((tag) => picked.includes(tag))) {
					seenTag++;
				}
			}
			const penalty = 1 / (1 + 0.5 * seenAuthor + 0.3 * seenTag + 0.4 * seenDomain);
			const score = c.base * penalty;
			if (score > bestScore) {
				bestScore = score;
				bestIdx = i;
			}
		}
		const [best] = remaining.splice(bestIdx, 1);
		pickedAuthors.set(best.authorId, (pickedAuthors.get(best.authorId) ?? 0) + 1);
		pickedDomains.set(best.domain, (pickedDomains.get(best.domain) ?? 0) + 1);
		pickedTagPosts.push(best.tags);
		out.push(best.status);
	}
	return out;
}

// --- localStorage cache (browser only; SSR-safe no-ops) ---

function cacheKey(server: string): string {
	return `${HOT_CACHE_PREFIX}:${server.replace(/\/+$/, '')}`;
}

/**
 * Read the ranked Hot stream for `server` when it is fit to serve warm;
 * else null. Non-stale reads have two gates (both bypassed by
 * `allowStale`):
 *
 * - **Age**, older than `HOT_CACHE_TTL_MS` → miss. The entry is KEPT on
 *   disk so `allowStale` readers can still find it. It used to be deleted
 *   here, and every call site reads non-stale *before* `allowStale`, so
 *   the stale bail-out ("show what we got") never actually saw an expired
 *   entry, empty revalidation wiped the cache instead of falling back.
 * - **Size**, fewer than `HOT_MIN_CACHE_LENGTH` statuses → miss. A
 *   degraded first write (tiny synthesize pool, sparse server-trends
 *   table) must not pin itself as warm for the full TTL; callers
 *   revalidate so "only 2 tiles" recovers as soon as more are available.
 *
 * `allowStale` returns whatever entry exists, fresh or expired, large or
 * small, for the rate-limit bail-out path (issue #49: "show what we got"
 * rather than an empty state).
 */
export function readHotCache(
	server: string,
	opts?: { allowStale?: boolean }
): Entity.Status[] | null {
	if (typeof localStorage === 'undefined' || !server) return null;
	try {
		const raw = localStorage.getItem(cacheKey(server));
		if (!raw) return null;
		const entry = JSON.parse(raw) as HotCacheEntry;
		if (entry.server !== server.replace(/\/+$/, '')) return null;
		if (!Array.isArray(entry.statuses)) return null;
		if (opts?.allowStale) return entry.statuses;
		if (Date.now() - entry.ts > HOT_CACHE_TTL_MS) return null;
		if (entry.statuses.length < HOT_MIN_CACHE_LENGTH) return null;
		return entry.statuses;
	} catch {
		return null;
	}
}

/** Persist a ranked Hot stream for `server` (best-effort, quota/private mode never throws out). */
export function writeHotCache(server: string, statuses: Entity.Status[]): void {
	if (typeof localStorage === 'undefined' || !server) return;
	const entry: HotCacheEntry = {
		ts: Date.now(),
		server: server.replace(/\/+$/, ''),
		statuses
	};
	try {
		localStorage.setItem(cacheKey(server), JSON.stringify(entry));
	} catch {
		// Quota exceeded / storage blocked, the cache is optional.
	}
}
