// Manual harness (vitest not yet wired per AGENTS.md). Exported for a future
// runner; naming matches the other api/*.test.ts files in this folder.
//
// Covers the pure "My groups" derivation (issue #61): the local name/handle
// filter (no request per keystroke) and the honest empty-state decision. The
// store tiers themselves are covered in `../stores/groups-registry.test.ts`.
import type { Entity } from 'megalodon';
import {
	accountToGroupSuggestion,
	deriveMyGroupsState,
	groupFilterTerm,
	matchesGroupFilter
} from './groups';

function assert(condition: boolean, message: string): void {
	if (!condition) throw new Error(message);
}

function account(overrides: Partial<Entity.Account> = {}): Entity.Account {
	return {
		id: '1',
		username: 'gamedev',
		acct: 'gamedev@pawb.social',
		display_name: 'Game Dev',
		avatar: 'https://pawb.social/avatar.png',
		avatar_static: 'https://pawb.social/avatar.png',
		header: 'https://pawb.social/header.png',
		header_static: 'https://pawb.social/header.png',
		followers_count: 42,
		statuses_count: 7,
		...overrides
	} as Entity.Account;
}

export function testGroupFilterTerm(): void {
	assert(groupFilterTerm('  Pawb  ') === 'pawb', 'the term must be trimmed and lowercased');
	assert(groupFilterTerm('') === '', 'an empty box is an empty term');
	assert(groupFilterTerm('   ') === '', 'whitespace only is still an empty term');
	assert(groupFilterTerm('Café') === 'cafe', 'the term is accent-folded (issue #69)');
}

export function testMatchesGroupFilter(): void {
	const gamedev = { name: 'Game Dev', acct: 'gamedev@pawb.social' };

	// No term matches everything, an untouched box must never hide a tile.
	assert(matchesGroupFilter(gamedev, ''), 'an empty term matches every group');

	// Name, case-insensitively, by word prefix (issue #69).
	assert(matchesGroupFilter(gamedev, 'game'), 'name word prefix matches');
	assert(matchesGroupFilter(gamedev, 'DEV'), 'name match is case-insensitive');
	assert(!matchesGroupFilter(gamedev, 'ame'), 'a mid-word substring no longer matches');

	// Handle, including the domain part and the leading `@` in the box.
	assert(matchesGroupFilter(gamedev, 'pawb'), 'domain word prefix of the handle matches');
	assert(matchesGroupFilter(gamedev, '@pawb.social'), 'the typed @ prefix does not block a match');

	// Every query word must match (AND), in any order (issue #69).
	assert(matchesGroupFilter(gamedev, 'dev game'), 'all words match, order-free');
	assert(!matchesGroupFilter(gamedev, 'game books'), 'one missing word fails the AND');

	// A miss stays a miss, no fuzzy matching, no reordering.
	assert(!matchesGroupFilter(gamedev, 'books'), 'an unrelated term must not match');
	assert(!matchesGroupFilter(gamedev, 'gamedev@lemmy.world'), 'a full foreign handle must not match');

	// Accent folding on both the haystack and the query.
	const cafe = { name: 'Café Society', acct: 'cafe@example.org' };
	assert(matchesGroupFilter(cafe, 'cafe'), 'an accented name matches its folded query');
}

export function testAccountToGroupSuggestion(): void {
	// The AC: avatar, name, handle and member count all reach the tile.
	const suggestion = accountToGroupSuggestion(account());
	assert(suggestion.acct === 'gamedev@pawb.social', 'the handle must survive the mapping');
	assert(suggestion.name === 'Game Dev', 'the display name must survive the mapping');
	assert(suggestion.avatar === 'https://pawb.social/avatar.png', 'the avatar must survive the mapping');
	assert(suggestion.followers_count === 42, 'the member count must survive the mapping');

	// A group with no display name still gets a label (the username), never "".
	const bare = accountToGroupSuggestion(account({ display_name: '' }));
	assert(bare.name === 'gamedev', 'an empty display name must fall back to the username');
}

export function testDeriveMyGroupsState(): void {
	const list = (loading: boolean, total: number, visible: number, term: string): string =>
		deriveMyGroupsState({ loading, total, visible, term });

	// Cold store with a fetch in flight: a spinner, never a false "you have
	// no groups".
	assert(list(true, 0, 0, '') === 'loading', 'an unresolved cold store is loading');
	// Warm store (a background revalidate) must not blank the tiles.
	assert(list(true, 3, 3, '') === 'list', 'a warm store stays a list while revalidating');

	// Settled and empty: the honest empty state, which names the reason and
	// links to Suggested / Settings.
	assert(list(false, 0, 0, '') === 'empty', 'a settled empty store is empty');

	// A filter that removed everything is NOT the same as having no groups.
	assert(list(false, 5, 0, 'zzz') === 'no-matches', 'a filter that hid everything is no-matches');
	// …but zero visible with no term is an empty list, which the caller cannot
	// reach (total would be 0 too), guard it anyway rather than show tiles.
	assert(list(false, 5, 0, '') === 'list', 'no term means no filter to have missed');

	// Anything visible is a list.
	assert(list(false, 5, 1, 'game') === 'list', 'a narrowed list is still a list');
	assert(list(false, 1, 1, '') === 'list', 'one group is a list');
}
