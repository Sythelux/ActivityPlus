// Manual harness (vitest not yet wired per AGENTS.md). Naming matches the other lib test files.
import type { Entity } from 'megalodon';
import { levenshteinDistance, rankAccountMatches, relationshipTier } from './accountSearch';

function assert(condition: boolean, message: string): void {
	if (!condition) throw new Error(message);
}

function account(overrides: Partial<Entity.Account>): Entity.Account {
	return {
		id: overrides.username ?? 'x',
		username: 'x',
		acct: 'x@example.social',
		display_name: 'X',
		locked: false,
		bot: false,
		created_at: '2021-01-01T00:00:00.000Z',
		note: '',
		url: '',
		avatar: '',
		avatar_static: '',
		header: '',
		header_static: '',
		followers_count: 0,
		following_count: 0,
		statuses_count: 0,
		noindex: false,
		emojis: [],
		fields: [],
		moved: null,
		suspended: false,
		limited: false,
		...overrides
	} as Entity.Account;
}

export function testLevenshteinDistance(): void {
	assert(levenshteinDistance('syd', 'syd') === 0, 'identical strings have distance 0');
	assert(levenshteinDistance('syd', '') === 3, 'distance to empty string is the length');
	assert(levenshteinDistance('kitten', 'sitting') === 3, 'classic textbook example');
	assert(levenshteinDistance('sythelux', 'sythlux') === 1, 'one dropped letter is distance 1');
}

export function testRankAccountMatchesPrefixWins(): void {
	const sythelux = account({ id: '1', username: 'sythelux', acct: 'sythelux@social.tchncs.de', display_name: 'Syd' });
	const somethingElse = account({ id: '2', username: 'random', acct: 'random@example.social', display_name: 'Has sythelux in bio, not name' });
	// A prefix match on username must outrank a substring hit elsewhere.
	const ranked = rankAccountMatches([somethingElse, sythelux], 'syth');
	assert(ranked[0]!.id === '1', `expected the prefix match first, got ${JSON.stringify(ranked.map((a) => a.id))}`);
}

export function testRankAccountMatchesSearchesDisplayNameToo(): void {
	const match = account({ id: '1', username: 'obscure_handle', acct: 'obscure_handle@example.social', display_name: 'Syd' });
	const ranked = rankAccountMatches([match], 'syd');
	assert(ranked.length === 1 && ranked[0]!.id === '1', 'a display-name match must be found even with an unrelated handle');
}

export function testRankAccountMatchesLeadingAtStripped(): void {
	const match = account({ id: '1', username: 'syd', acct: 'syd@example.social', display_name: 'Syd' });
	const ranked = rankAccountMatches([match], '@syd');
	assert(ranked.length === 1, 'a leading @ in the query must not block matching');
}

export function testRankAccountMatchesFuzzyTypo(): void {
	const match = account({ id: '1', username: 'sythelux', acct: 'sythelux@social.tchncs.de', display_name: 'Syd' });
	// "sythlux" (one dropped letter) should still fuzzy-match "sythelux".
	const ranked = rankAccountMatches([match], 'sythlux');
	assert(ranked.length === 1 && ranked[0]!.id === '1', `expected a fuzzy match, got ${JSON.stringify(ranked)}`);
}

export function testRankAccountMatchesNoMatch(): void {
	const unrelated = account({ id: '1', username: 'zzz', acct: 'zzz@example.social', display_name: 'Zzz' });
	assert(rankAccountMatches([unrelated], 'completely-different-query').length === 0, 'an unrelated account must not match');
	assert(rankAccountMatches([unrelated], '').length === 0, 'an empty query matches nothing (the field should just be closed)');
}

export function testRankAccountMatchesRespectsLimit(): void {
	const accounts = Array.from({ length: 10 }, (_, i) => account({ id: String(i), username: `syd${i}`, acct: `syd${i}@example.social` }));
	assert(rankAccountMatches(accounts, 'syd', { limit: 3 }).length === 3, 'the limit must be respected');
}

export function testRelationshipTier(): void {
	assert(relationshipTier(undefined) === 'none', 'no relationship data -> none, never a crash');
	assert(relationshipTier({ following: true, followed_by: true }) === 'mutual', 'both directions -> mutual');
	assert(relationshipTier({ following: true, followed_by: false }) === 'following', 'only following -> following');
	assert(relationshipTier({ following: false, followed_by: true }) === 'follower', 'only followed_by -> follower');
	assert(relationshipTier({ following: false, followed_by: false }) === 'none', 'neither -> none');
}

export function testRankAccountMatchesPrioritizesRelationshipOverText(): void {
	// A mutual with a WORSE (but still real, fuzzy) text match must still
	// outrank a perfect prefix match from a stranger (the user's explicit
	// ask: tier first, levenshtein second), a mutual with NO text relevance
	// at all is correctly excluded, this isn't "show mutuals regardless".
	const mutual = account({ id: '1', username: 'xyd', acct: 'xyd@example.social' });
	const stranger = account({ id: '2', username: 'syd', acct: 'syd@example.social' });
	const relationships = new Map([['1', { id: '1', following: true, followed_by: true } as Entity.Relationship]]);

	const ranked = rankAccountMatches([stranger, mutual], 'syd', { relationships });
	assert(ranked[0]!.id === '1', `expected the mutual first despite the worse text match, got ${JSON.stringify(ranked.map((a) => a.id))}`);
}

export function testRankAccountMatchesTiersStackWithText(): void {
	// Within the SAME tier (both mutuals), text match quality still decides the
	// order: a prefix match ("syd...") must outrank a mere substring hit
	// ("...syd...", not at the start).
	const betterMatch = account({ id: '1', username: 'syd', acct: 'syd@example.social' });
	const worseMatch = account({ id: '2', username: 'alex_syd_fan', acct: 'alex_syd_fan@example.social' });
	const relationships = new Map([
		['1', { id: '1', following: true, followed_by: true } as Entity.Relationship],
		['2', { id: '2', following: true, followed_by: true } as Entity.Relationship]
	]);
	const ranked = rankAccountMatches([worseMatch, betterMatch], 'syd', { relationships });
	assert(ranked[0]!.id === '1', 'within the same tier, the exact prefix match must still win');
}
