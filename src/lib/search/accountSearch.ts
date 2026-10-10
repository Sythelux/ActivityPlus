/**
 * Account match ranking (issue #72: the composer's "@" recipient picker).
 * Pulled into its own lib on purpose: this same ranking will back the global
 * search box later (not wired up yet, that's explicitly a separate pass),
 * so the two must not drift into two different "who matches best" opinions.
 *
 * Two independent axes, relationship first, text second (user's explicit
 * call: "prioritize mutuals over following over follower over the rest,
 * each stack with a levenshtein"):
 *
 * 1. **Relationship tier**, mutual, then following, then follower, then
 *    everyone else. `relationships` is optional: pass nothing and every
 *    account is `'none'`, collapsing back to text-only ranking (the global
 *    search box's likely default, since it doesn't have "your" follow graph
 *    as context the way the composer's mention picker does).
 * 2. **Text match quality**, username / display name / full acct **starts
 *    with** the query, then **contains** it, then Levenshtein-close (typo
 *    tolerance), ranked by edit distance. Searches all three fields, not
 *    handle-only: a query like "syd" should find someone whose handle is
 *    obscure but whose display name is "Syd".
 *
 * Tier always wins over text score: a so-so text match on a mutual still
 * outranks a perfect prefix match on a stranger, that's the point of a
 * "people you actually talk to" picker.
 */
import type { Entity } from 'megalodon';
import { normalizeForSearch } from './liveFilter';

export type RelationshipTier = 'mutual' | 'following' | 'follower' | 'none';

const TIER_RANK: Record<RelationshipTier, number> = { mutual: 0, following: 1, follower: 2, none: 3 };

/** `undefined` (relationship unknown/not fetched) is treated the same as "none", never a reason to crash the picker. */
export function relationshipTier(relationship: Pick<Entity.Relationship, 'following' | 'followed_by'> | null | undefined): RelationshipTier {
	if (!relationship) return 'none';
	if (relationship.following && relationship.followed_by) return 'mutual';
	if (relationship.following) return 'following';
	if (relationship.followed_by) return 'follower';
	return 'none';
}

/** Classic iterative-DP Levenshtein edit distance. Fine for short strings like handles/names. */
export function levenshteinDistance(a: string, b: string): number {
	if (a === b) return 0;
	if (a.length === 0) return b.length;
	if (b.length === 0) return a.length;
	let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const current: number[] = [i];
		for (let j = 1; j <= b.length; j++) {
			const cost = a[i - 1] === b[j - 1] ? 0 : 1;
			current[j] = Math.min(current[j - 1]! + 1, previous[j]! + 1, previous[j - 1]! + cost);
		}
		previous = current;
	}
	return previous[b.length]!;
}

/** Best (lowest) tier for one normalized field against the query: 0 prefix, 1 substring, 2+distance fuzzy, Infinity no match. */
function fieldScore(field: string, needle: string): number {
	if (!field) return Infinity;
	if (field.startsWith(needle)) return 0;
	if (field.includes(needle)) return 1;
	const distance = levenshteinDistance(field, needle);
	// Cap how fuzzy a match may be, relative to the query length, so a short
	// query doesn't "fuzzy-match" everything in the list.
	const maxDistance = Math.max(1, Math.floor(needle.length / 2));
	return distance <= maxDistance ? 2 + distance : Infinity;
}

export interface RankAccountMatchesOptions {
	limit?: number;
	/**
	 * Account id → relationship, when known (e.g. from a batched
	 * `getRelationships(ids)` call). Accounts missing from the map rank as
	 * `'none'`, never required, so this stays usable without the follow
	 * graph (a future global-search caller, or before the lookup resolves).
	 */
	relationships?: ReadonlyMap<string, Entity.Relationship>;
}

/**
 * Rank accounts against a typed query (a leading `@` is stripped): by
 * relationship tier first, then text match quality within each tier. Ties
 * keep the input order, so a caller that already sorted by server relevance
 * keeps that as the final tie-break.
 */
export function rankAccountMatches(
	accounts: readonly Entity.Account[],
	query: string,
	options: RankAccountMatchesOptions = {}
): Entity.Account[] {
	const needle = normalizeForSearch(query.replace(/^@/, '').trim());
	if (!needle) return [];
	const limit = options.limit ?? 6;
	return accounts
		.map((account, index) => {
			const fields = [account.username, account.display_name, account.acct].map((f) => normalizeForSearch(f ?? ''));
			const textScore = Math.min(...fields.map((f) => fieldScore(f, needle)));
			const tier = relationshipTier(options.relationships?.get(account.id));
			return { account, textScore, tierRank: TIER_RANK[tier], index };
		})
		.filter((entry) => entry.textScore < Infinity)
		.sort((a, b) => a.tierRank - b.tierRank || a.textScore - b.textScore || a.index - b.index)
		.slice(0, limit)
		.map((entry) => entry.account);
}
