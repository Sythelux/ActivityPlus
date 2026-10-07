// Manual harness (vitest not yet wired per AGENTS.md). Exported for a future
// runner; naming matches the other api/*.test.ts files in this folder.
//
// Covers the bounded `max_id` walk behind `getFollowing(id, { all: true })`
// (issue #61). megalodon's `get_all` is deliberately not used, the Pleroma
// adapter ignores it (`node_modules/megalodon/lib/esm/pleroma.js`,
// `getAccountFollowing` has no `urlToAccounts` hop) while the TS interface
// still declares the flag, so it is a silent single-page no-op on exactly the
// servers most likely to host groups. The walk itself is pure, so it is tested
// through the injected page fetcher.
//
// Two things are pinned here, both of which the prune gate in
// `../stores/groups.ts` depends on:
//   1. termination, page cap, cursor-stall guard, dedupe by id;
//   2. the truthfulness of `complete`, which decides whether the registry is
//      allowed to be pruned. It is derived from `Link: rel="next"`, NOT from a
//      short page: a server clamping `limit` below 80 returns 40 of 120 and a
//      short-page rule would call that the end of the list, silently
//      truncating AND arming a prune against a partial view.
//      A response with NO `Link` header has only its length to go on, which is
//      ambiguous on the first page and trustworthy only after a full page has
//      proved the server can fill one. That asymmetry is the point: a false
//      `complete: true` deletes a group the user still follows, while a false
//      `complete: false` costs one request and a stale entry that an in-app
//      leave clears anyway.
import type { Entity } from 'megalodon';
import { collectFollowing, linkHasNext, parseNextMaxId } from './index';

const PAGE = 80;

/** A follow page of `count` synthetic accounts, ids descending from `start`. */
function page(count: number, start: number): Entity.Account[] {
	return Array.from({ length: count }, (_, i) => ({
		id: String(start - i),
		acct: `user${start - i}@example.social`
	}) as unknown as Entity.Account);
}

/** A page as `Link`-aware servers report it. */
function linked(accounts: Entity.Account[], hasNext: boolean) {
	return { accounts, hasNext };
}

export async function testCollectFollowingPaging(): Promise<void> {
	// No `Link` header anywhere (an adapter that drops it) AND a short FIRST
	// page: the walk cannot tell "3 follows" from "an instance clamping to 40
	// of 120", and guessing wrong the other way prunes a live group. It stops
	// on the one request it has and reports incomplete.
	let calls = 0;
	const ambiguous = await collectFollowing(async () => {
		calls += 1;
		return { accounts: page(3, 100) };
	});
	if (calls !== 1) throw new Error(`the ambiguous first page must cost one request, got ${calls}`);
	if (ambiguous.complete) {
		throw new Error('a short first page with no Link header is not proof the list ended, it arms the prune');
	}
	if (ambiguous.accounts.length !== 3) {
		throw new Error(`expected 3 accounts, got ${ambiguous.accounts.length}`);
	}

	// The same shape, but with a full page first: a short page is now the end
	// of the list, because that full page proved this server can fill one.
	// Without the proof the two cases are indistinguishable, which is exactly
	// why the first one above is not trusted.
	const cursors: Array<string | undefined> = [];
	const twoPages = await collectFollowing(async (maxId) => {
		cursors.push(maxId);
		return { accounts: cursors.length === 1 ? page(PAGE, 1000) : page(2, 920) };
	});
	if (cursors.length !== 2) throw new Error(`expected 2 requests, got ${cursors.length}`);
	if (cursors[0] !== undefined) throw new Error('first page must not pass a max_id');
	if (cursors[1] !== '921') throw new Error(`second page must pass the oldest id, got ${cursors[1]}`);
	if (!twoPages.complete) throw new Error('two full pages then a short page is complete');
	if (twoPages.accounts.length !== PAGE + 2) {
		throw new Error(`expected ${PAGE + 2} accounts, got ${twoPages.accounts.length}`);
	}

	// An empty first page is unambiguous even with no `Link` header: the walk
	// starts at the newest follow, so nothing at all means there is nothing to
	// walk back to. A user who follows nobody must still be able to prune.
	let empty = 0;
	const none = await collectFollowing(async () => {
		empty += 1;
		return { accounts: [] };
	});
	if (empty !== 1) throw new Error(`an empty page must cost one request, got ${empty}`);
	if (!none.complete) throw new Error('an empty follow list is the one header-less case that is certain');

	// Never more than the cap: three full pages stop the walk, incomplete.
	let capped = 0;
	const walked = await collectFollowing(async () => {
		capped += 1;
		return { accounts: page(PAGE, 5000 - (capped - 1) * PAGE) };
	});
	if (capped !== 3) throw new Error(`walk must stop at the 3-page cap, made ${capped} requests`);
	if (walked.complete) throw new Error('hitting the cap is not a complete walk');
	if (walked.accounts.length !== PAGE * 3) {
		throw new Error(`expected ${PAGE * 3} accounts, got ${walked.accounts.length}`);
	}
}

export async function testCollectFollowingIncomplete(): Promise<void> {
	// A stuck cursor (same page served twice) must not loop forever: the walk
	// re-reads once, sees the oldest id did not move, and stops incomplete.
	let stuck = 0;
	const pinned = await collectFollowing(async () => {
		stuck += 1;
		return { accounts: page(PAGE, 42) };
	});
	if (stuck !== 2) throw new Error(`a pinned cursor must stop the walk, made ${stuck} requests`);
	if (pinned.complete) throw new Error('a pinned cursor is an incomplete walk');

	// A failing page keeps what was already read, flagged incomplete.
	let failing = 0;
	const partial = await collectFollowing(async () => {
		failing += 1;
		if (failing === 1) return { accounts: page(PAGE, 200) };
		throw new Error('429');
	});
	if (partial.complete) throw new Error('a failed page is an incomplete walk');
	if (partial.accounts.length !== PAGE) {
		throw new Error(`a failed page must keep the first page, got ${partial.accounts.length}`);
	}
}

export async function testCollectFollowingDedupes(): Promise<void> {
	// The oldest actor served again on the next page must appear once. Page 1 is
	// FULL so the walk does not end on a short page, a short page is
	// end-of-list, not a page to dedupe against.
	const first = page(PAGE, 300);
	const repeatedOldest = first[first.length - 1];
	const second = [repeatedOldest, ...page(2, 900)];
	let calls = 0;
	const merged = await collectFollowing(async () => {
		calls += 1;
		return { accounts: calls === 1 ? first : second };
	});
	if (calls !== 2) throw new Error(`the dedupe path must walk two pages, made ${calls} calls`);
	if (!merged.complete) throw new Error('a full page then a short one is a complete walk');
	if (merged.accounts.length !== PAGE + 2) {
		throw new Error(`duplicate ids must collapse, expected ${PAGE + 2}, got ${merged.accounts.length}`);
	}
	const ids = merged.accounts.map((account) => account.id);
	if (new Set(ids).size !== ids.length) throw new Error('ids must be unique');
	if (ids[0] !== '300') throw new Error('first occurrence must win');
	if (ids[PAGE] !== '900') throw new Error('the new account must follow the first page');
}

export async function testCollectFollowingTrustsLinkOverPageLength(): Promise<void> {
	// The clamp case: a server honouring `limit` below 80 answers 40 accounts
	// per page and still has more. A short page must NOT end the walk while the
	// server advertises a next page, and a server that keeps advertising past
	// our 3-page cap must report `complete: false`, so the caller never prunes
	// against a truncated view.
	let clamped = 0;
	const walk = await collectFollowing(async () => {
		clamped += 1;
		return linked(page(40, 900 - (clamped - 1) * 40), true);
	});
	if (clamped !== 3) throw new Error(`a clamping server must be walked to the cap, made ${clamped}`);
	if (walk.complete) throw new Error('a capped walk is not complete, pruning on it deletes data');
	if (walk.accounts.length !== 120) {
		throw new Error(`expected 120 accounts through a 40-wide clamp, got ${walk.accounts.length}`);
	}

	// A FULL final page with no `rel="next"` is the end of the list, and saying
	// `complete` there is what lets the caller prune.
	let full = 0;
	const ended = await collectFollowing(async () => {
		full += 1;
		return linked(page(PAGE, 5000 - (full - 1) * PAGE), false);
	});
	if (full !== 1) throw new Error(`a final rel-less page must end the walk, made ${full}`);
	if (!ended.complete) throw new Error('no rel="next" on a full page means the list is exhausted');

	// The residual from the round-1 walk, closed: NO `Link` header AND a server
	// clamping to 40. The short page carries no proof the list ended, so the
	// walk must not report `complete: true`, that is the one answer that
	// deletes a group the user still follows.
	let blind = 0;
	const headerless = await collectFollowing(async () => {
		blind += 1;
		return { accounts: page(40, 900 - (blind - 1) * 40) };
	});
	if (headerless.complete) {
		throw new Error('a clamped short page with no Link header must not be read as the end of the list');
	}
	if (headerless.accounts.length !== 40) {
		throw new Error(`expected the one page it read, got ${headerless.accounts.length}`);
	}

	// `rel="prev"` alone is not `rel="next"`.
	const parse = linkHasNext;
	if (parse('<https://x/following?max_id=1>; rel="prev"')) {
		throw new Error('rel="prev" must not count as a next page');
	}
	if (!parse('<https://x/following?max_id=1>; rel="next", <https://x/?min_id=9>; rel="prev"')) {
		throw new Error('a rel="next" among the links must be found');
	}
	if (!parse('<https://x/following?max_id=1>; rel=next')) {
		throw new Error('an unquoted rel=next must be found');
	}
	if (parse(undefined) || parse('') || parse('<https://x/>; rel="prev"')) {
		throw new Error('a missing or prev-only Link header must not advertise a next page');
	}
}

export async function testCollectFollowingUsesRelationshipCursor(): Promise<void> {
	// The bug this pins: `following`/`followers` paginate by the Follow
	// relationship's own row id (small, sequential, e.g. `max_id=13234`), NOT
	// by the followed account's id (a large snowflake). A walk that falls back
	// to the last account's id sends a `max_id` far larger than any real
	// relationship id, which matches every row, the server returns page 1
	// again, forever, and the walk never advances past its first page in
	// practice even though `last.id !== maxId` lets the stall guard miss it.
	const cursors: Array<string | undefined> = [];
	const relationshipCursored = await collectFollowing(async (maxId) => {
		cursors.push(maxId);
		if (cursors.length === 1) {
			// Account ids are huge snowflakes; the relationship cursor (13234)
			// looks nothing like them.
			return {
				accounts: page(PAGE, 999_999_999_999),
				hasNext: true,
				nextMaxId: '13234'
			};
		}
		return { accounts: page(2, 500), hasNext: false, nextMaxId: undefined };
	});
	if (cursors.length !== 2) throw new Error(`expected 2 requests, got ${cursors.length}`);
	if (cursors[1] !== '13234') {
		throw new Error(`the second request must use the relationship cursor, got ${cursors[1]}`);
	}
	if (!relationshipCursored.complete) {
		throw new Error('a full page then a short page with no next link is complete');
	}
	if (relationshipCursored.accounts.length !== PAGE + 2) {
		throw new Error(`expected ${PAGE + 2} accounts, got ${relationshipCursored.accounts.length}`);
	}

	// Without a `nextMaxId` at all (a test double, or a server that drops the
	// cursor from the Link header), the walk still falls back to the last
	// account's id, worse than the real cursor, but better than never
	// advancing when nothing else is available.
	const fallbackCursors: Array<string | undefined> = [];
	await collectFollowing(async (maxId) => {
		fallbackCursors.push(maxId);
		return {
			accounts: fallbackCursors.length === 1 ? page(PAGE, 700) : page(2, 600),
			hasNext: true
		};
	});
	if (fallbackCursors[1] !== '621') {
		throw new Error(`the fallback must use the last account's id, got ${fallbackCursors[1]}`);
	}
}

export function testParseNextMaxId(): void {
	const nextUrl = 'https://snaggletooth.life/api/v1/accounts/152120/following?limit=80&max_id=13234';
	if (parseNextMaxId(`<${nextUrl}>; rel="next"`) !== '13234') {
		throw new Error('must extract max_id from a lone rel="next" link');
	}
	const withPrev = `<${nextUrl}>; rel="next", <https://x/?since_id=99>; rel="prev"`;
	if (parseNextMaxId(withPrev) !== '13234') {
		throw new Error('must find rel="next" among multiple comma-separated links');
	}
	if (parseNextMaxId('<https://x/?since_id=99>; rel="prev"') !== undefined) {
		throw new Error('a prev-only header has no next cursor');
	}
	if (parseNextMaxId('<https://x/following>; rel="next"') !== undefined) {
		throw new Error('a next link with no max_id query param has no cursor');
	}
	if (parseNextMaxId(undefined) !== undefined || parseNextMaxId('') !== undefined) {
		throw new Error('a missing Link header has no cursor');
	}
}
