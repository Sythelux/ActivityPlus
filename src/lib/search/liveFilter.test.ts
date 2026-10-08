// Manual harness (vitest not yet wired, see src/lib/api/my-groups.test.ts).
// Covers the shared live-filter rules (issue #69) both Groups and Settings use:
// accent folding, prefix-only matching, and multi-word AND.
import { matchesQuery, normalizeForSearch, tokenizeForSearch } from './liveFilter';

function assert(condition: boolean, message: string): void {
	if (!condition) throw new Error(message);
}

export function testNormalizeForSearch(): void {
	assert(normalizeForSearch('Café') === 'cafe', 'accents fold away');
	assert(normalizeForSearch('Benachrichtigung') === 'benachrichtigung', 'case folds down');
	assert(
		normalizeForSearch('Ärger') === 'arger',
		'a leading umlaut folds to its base letter'
	);
	// Idempotent, normalising again changes nothing.
	assert(normalizeForSearch(normalizeForSearch('Café')) === 'cafe', 'normalising is idempotent');
}

export function testTokenizeForSearch(): void {
	assert(JSON.stringify(tokenizeForSearch('Game Dev')) === JSON.stringify(['game', 'dev']), 'splits on whitespace');
	assert(
		JSON.stringify(tokenizeForSearch('gamedev@pawb.social')) ===
			JSON.stringify(['gamedev', 'pawb', 'social']),
		'a handle splits on @ and . into words'
	);
	assert(
		JSON.stringify(tokenizeForSearch('  #Coffee, Time  ')) ===
			JSON.stringify(['coffee', 'time']),
		'punctuation and whitespace collapse to no tokens'
	);
	assert(tokenizeForSearch('').length === 0, 'an empty string has no tokens');
}

export function testMatchesQuery(): void {
	// Empty query matches everything, an untouched box never hides a row.
	assert(matchesQuery('Anything at all', ''), 'an empty query matches every haystack');
	assert(matchesQuery('Anything at all', '   '), 'a whitespace query is still empty');

	// Prefix, case-insensitively.
	assert(matchesQuery('visibility', 'vis'), 'a word prefix matches');
	assert(matchesQuery('Visibility', 'VIS'), 'prefix match is case-insensitive');
	assert(!matchesQuery('visibility', 'ibil'), 'a mid-word substring does not match');

	// Every query word must match (AND), in any order.
	assert(matchesQuery('Desktop notifications', 'notif desk'), 'all words must match, order-free');
	assert(!matchesQuery('Desktop notifications', 'desk mail'), 'one missing word fails the AND');

	// Accent folding on both sides.
	assert(matchesQuery('Benachrichtigung', 'benachrichtigung'), 'haystack accents fold');
	assert(matchesQuery('Über uns', 'uber'), 'accents fold on both sides');

	// Handles: typed @/domain separators resolve to word prefixes.
	const group = 'Game Dev gamedev@pawb.social';
	assert(matchesQuery(group, 'pawb'), 'a domain word matches by prefix');
	assert(matchesQuery(group, '@pawb.social'), 'a typed @ and domain match');
	assert(!matchesQuery(group, 'gamedev@lemmy.world'), 'a foreign handle does not match');
}

/** Runs every harness check above; exported for a future runner. */
export function runLiveFilterTests(): void {
	testNormalizeForSearch();
	testTokenizeForSearch();
	testMatchesQuery();
}
