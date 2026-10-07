// Manual harness (vitest not yet wired per AGENTS.md). Exported for a future
// runner; naming matches the other api/*.test.ts files in this folder.
//
// Covers the slice-3 half of issue #61 (per-server grouping + the `/groups*`
// tab set). The My-groups filter and empty-state derivation live in
// `./my-groups.test.ts`; the store tiers in `../stores/groups-registry.test.ts`.
import type { Entity } from 'megalodon';
import {
	groupServerDomain,
	groupServersOf,
	groupsOnServer,
	homeServerHost,
	planGroupServerTabs,
	recheckCandidates,
	RECHECK_PROBE_CAP
} from './groups';

function assert(condition: boolean, message: string): void {
	if (!condition) throw new Error(message);
}

function account(id: string, acct: string): Entity.Account {
	return { id, username: acct.split('@')[0], acct } as Entity.Account;
}

const HOME = 'mastodon.social';

export function testHomeServerHost(): void {
	assert(homeServerHost('https://mastodon.social') === 'mastodon.social', 'host from a normal uri');
	assert(homeServerHost('https://mastodon.social/') === 'mastodon.social', 'a trailing slash is fine');
	assert(homeServerHost('https://mastodon.social:443') === 'mastodon.social', 'the scheme default port is normalised away');
	assert(homeServerHost('https://social.example:8443') === 'social.example:8443', 'a non-default port is part of the host');
	assert(homeServerHost(null) === null, 'no uri means no host');
	assert(homeServerHost(undefined) === null, 'an undefined uri means no host');
	// `new URL` throws on junk, the host must fail closed, not propagate.
	assert(homeServerHost('not a url') === null, 'a junk uri yields null rather than throwing');
}

export function testGroupServerDomain(): void {
	// Remote: the handle's own domain is authoritative.
	assert(groupServerDomain('gamedev@pawb.social', HOME) === 'pawb.social', 'a remote handle files under its own domain');
	assert(groupServerDomain('@gamedev@pawb.social', HOME) === 'pawb.social', 'a leading @ does not change the domain');
	// Local: a local `acct` has no @domain at all, the home server is the fallback.
	assert(groupServerDomain('alice', HOME) === HOME, 'a local account falls back to the home server');
	assert(groupServerDomain('alice', null) === '', 'with no home server and no domain there is nothing to file under');
}

export function testGroupServersOf(): void {
	const buckets = groupServersOf(
		[
			account('1', 'gamedev@pawb.social'),
			account('2', 'books@books.example'),
			account('3', 'art@lemmy.world'),
			account('4', 'music@lemmy.world'),
			// Local, on the home server.
			account('5', 'localclub')
		],
		HOME
	);

	// Most groups first, that is the server that earns the first tab slot.
	assert(buckets.length === 4, `expected 4 servers, got ${buckets.length}`);
	assert(buckets[0].domain === 'lemmy.world', 'the server with the most groups sorts first');
	assert(buckets[0].accounts.length === 2, 'both lemmy.world groups are in the one bucket');

	// Equal counts fall back to domain ascending, and that order is
	// locale-independent, a localeCompare would shift with the user's language.
	assert(buckets[1].domain === 'books.example', 'equal counts sort by domain');
	assert(buckets[2].domain === HOME, 'a local group files under the home server');
	assert(buckets[3].domain === 'pawb.social', 'the remaining server sorts after it');

	// Every group lands in exactly one bucket, order inside preserved.
	const pawb = buckets.find((bucket) => bucket.domain === 'pawb.social');
	assert(pawb?.accounts.length === 1 && pawb.accounts[0].id === '1', 'the group is in its own bucket');

	// Nothing filed under an empty key, an unknown acct must not make a
	// tab labelled "".
	const homeless = groupServersOf([account('9', 'nobody')], null);
	assert(homeless.length === 0, 'an account with no domain and no home server is skipped');
	assert(groupServersOf([], HOME).length === 0, 'no groups means no servers');
}

export function testGroupsOnServer(): void {
	const followed = [
		account('1', 'gamedev@pawb.social'),
		account('2', 'art@lemmy.world'),
		account('3', 'music@lemmy.world'),
		account('4', 'localclub')
	];

	const onPawb = groupsOnServer(followed, 'pawb.social', HOME);
	assert(onPawb.length === 1 && onPawb[0].id === '1', 'only the matching group is listed');

	// Hosts are case-insensitive, and the route segment arrives as typed.
	assert(groupsOnServer(followed, 'PawB.Social', HOME).length === 1, 'the match ignores case');
	assert(groupsOnServer(followed, '  pawb.social  ', HOME).length === 1, 'padding is trimmed');

	// A local account belongs to the home server's page, like any other.
	const onHome = groupsOnServer(followed, HOME, HOME);
	assert(onHome.length === 1 && onHome[0].id === '4', 'a local group shows on the home server page');

	assert(groupsOnServer(followed, 'example.org', HOME).length === 0, 'a server with no groups is empty, not wrong');
	assert(groupsOnServer(followed, '', HOME).length === 0, 'an empty domain matches nothing');
}

export function testPlanGroupServerTabs(): void {
	const buckets = [
		{ domain: 'a.example', accounts: [account('1', 'g@a.example')] },
		{ domain: 'b.example', accounts: [account('2', 'g@b.example')] },
		{ domain: 'c.example', accounts: [account('3', 'g@c.example')] },
		{ domain: 'd.example', accounts: [account('4', 'g@d.example')] }
	];

	// Under the cap: no `More` at all. A dead tab is worse than no tab.
	const under = planGroupServerTabs(buckets.slice(0, 2), 3);
	assert(under.shown.length === 2, 'both servers get a tab');
	assert(under.overflow.length === 0, 'nothing overflows');
	assert(!under.overflowed, '`More` is not rendered when nothing overflows');

	// Exactly at the cap is still "not overflowing", off-by-one guard.
	const exact = planGroupServerTabs(buckets.slice(0, 3), 3);
	assert(exact.shown.length === 3 && !exact.overflowed, 'a full but uncapped list has no `More`');

	// Over the cap: the tail becomes the overflow, in order.
	const over = planGroupServerTabs(buckets, 3);
	assert(over.shown.length === 3, 'the cap holds');
	assert(over.overflowed, '`More` is rendered when the cap bites');
	assert(over.overflow.join(',') === 'd.example', 'the tail is what overflows');
	assert(over.shown.join(',') === 'a.example,b.example,c.example', 'shown order matches bucket order');

	// No groups at all, still no `More`.
	const none = planGroupServerTabs([], 3);
	assert(none.shown.length === 0 && !none.overflowed, 'an empty group set has no tabs and no `More`');
}

export function testRecheckCandidates(): void {
	const followed = [
		account('1', 'gamedev@pawb.social'),
		account('2', 'alice'),
		account('3', 'bob'),
		account('4', 'carol')
	];
	// A group already in the store is already a confirmed Group, probing it
	// would be a wasted cross-origin request.
	const known = [account('1', 'gamedev@pawb.social')];

	const all = recheckCandidates(followed, known);
	assert(all.accts.join(',') === 'alice,bob,carol', 'the known group is not re-probed');
	assert(all.remaining === 0, 'nothing was cut off');

	// The cap exists because each probe is a cross-origin request.
	const capped = recheckCandidates(followed, known, 2);
	assert(capped.accts.join(',') === 'alice,bob', 'the cap holds the probe list');
	assert(capped.remaining === 1, 'the candidate past the cap is reported as remaining');

	// A blank handle has nothing to ask WebFinger about.
	const blank = recheckCandidates([account('5', '   ')], []);
	assert(blank.accts.length === 0, 'a blank handle is not probed');

	// Default cap is the shipped one, not a magic number in the caller.
	const defaulted = recheckCandidates(
		Array.from({ length: RECHECK_PROBE_CAP + 5 }, (_, i) => account(String(i), `u${i}@example`)),
		[]
	);
	assert(defaulted.accts.length === RECHECK_PROBE_CAP, 'the default cap applies without an argument');

	// A handle a past run already got a conclusive "no" from must not refill
	// the cap forever, otherwise Re-check can never progress past the first
	// `cap` non-group accounts in follow order (the bug this whole parameter
	// exists to close).
	const rejected = new Set(['alice']);
	const skipsRejected = recheckCandidates(followed, known, undefined, rejected);
	assert(skipsRejected.accts.join(',') === 'bob,carol', 'a rejected handle is not re-probed');
	assert(skipsRejected.remaining === 0, 'a rejected handle does not count as cut-off by the cap either');

	// Combined with a tight cap: rejecting the front of the list is what lets
	// the NEXT batch actually get probed instead of the same one forever.
	const manyFollowed = Array.from({ length: 5 }, (_, i) => account(String(i), `u${i}@example`));
	const rejectFirstThree = new Set(['u0@example', 'u1@example', 'u2@example']);
	const nextBatch = recheckCandidates(manyFollowed, [], 2, rejectFirstThree);
	assert(nextBatch.accts.join(',') === 'u3@example,u4@example', 'rejecting the front reaches the next batch');
}
