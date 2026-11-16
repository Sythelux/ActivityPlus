/**
 * The catch-up model.
 *
 * One pure module owns every decision a catch-up view makes about its set:
 * which rows survive the window, what kind each row is, how many posts each
 * person contributed, and whether the set is complete. The component renders
 * the `CatchUpView` this returns and owns no rules; the fetch walk lives behind
 * `./source` so a later ledger (`$lib/data/counts`) can replace it
 * without this module or the view noticing.
 *
 * Shape for the tickets that follow (not built here):
 * - a later step widens `CatchUpScope` use (a list is a filter over home rows);
 * - another chooses the window step; `CatchUpWindow` already parses all three;
 * - facets and booster collapsing read `CatchUpRow.kind`;
 * - sort and group re-order `CatchUpView.rows` and read `people`;
 * - the accent rail derives from `kind` and `replyToActorId`;
 * - the honest-coverage line reads `completeness.coveredFrom`.
 *
 * No DOM, no network, no clock: `now` is always an argument.
 */
import type { Entity } from 'megalodon';

/**
 * A window is whole hours, 1 to 12, written `<n>h`. The control offers three
 * steps (1h, the configured middle, 12h; see `./scope`), but the middle is
 * configurable, so the URL must carry any whole hour in range.
 */
export type CatchUpWindow = `${number}h`;

/** The query parameter that holds the state (present = on). */
export const CATCH_UP_PARAM = 'catch-up';

const HOUR_MS = 3_600_000;

/** Which stream a catch-up is over. A list is a filter over home rows. */
export type CatchUpScope = 'home' | 'local' | 'public' | `list:${string}`;

/** Parse the `?catch-up=` value. Null for absent or unknown: absent means off. */
export function parseCatchUp(value: string | null | undefined): CatchUpWindow | null {
	const match = value ? /^([1-9]\d?)h$/.exec(value) : null;
	if (!match) return null;
	const hours = Number(match[1]);
	return hours >= 1 && hours <= 12 ? (`${hours}h` as CatchUpWindow) : null;
}

/** How far back a window reaches, in milliseconds. */
export function windowMs(window: CatchUpWindow): number {
	return parseInt(window, 10) * HOUR_MS;
}

/** The oldest instant a post may carry and still be in the window. */
export function windowCutoff(now: number, window: CatchUpWindow): number {
	return now - windowMs(window);
}

/** Someone who boosted a post into the stream. */
export interface CatchUpBooster {
	id: string;
	name: string;
	avatar: string;
}

/**
 * The numbers the sort keys read, copied off the status so the model
 * never opens the payload. `postedAt` is the post's own time (a boost row's
 * `at` is the boost time).
 */
export interface CatchUpStats {
	replies: number;
	likes: number;
	boosts: number;
	postedAt: number;
}

/** What kind of row a post is. A row carries exactly one. */
export type CatchUpKind = 'original' | 'reply' | 'boost';

/**
 * One post as the view needs it. `payload` is the thing the card renders; the
 * model never looks inside it, so a ledger row can stand in for a status.
 */
export interface CatchUpRow<P = unknown> {
	id: string;
	/** Stable identity of the post itself (a boost shares its target's key). */
	postKey: string;
	/** When it appeared in the stream, epoch ms (a boost carries the boost time). */
	at: number;
	kind: CatchUpKind;
	/** Who this row is attributed to: the booster for a boost, else the author. */
	actorId: string;
	actorName: string;
	actorAvatar: string;
	/** The actor's `acct` (`user` or `user@host`), the key profile routes take. */
	actorAcct?: string;
	/** The account a reply answers, when the server said (rail). */
	replyToActorId: string | null;
	/**
	 * Everyone who boosted this post into the stream, newest first. Filled by
	 * `buildCatchUp`, which collapses repeat boosts into one row.
	 */
	boosters?: CatchUpBooster[];
	/** Engagement numbers for sorting; absent reads as zero. */
	stats?: CatchUpStats;
	payload: P;
}

/** Classify one status. A boost wins over a reply; a reply is anything with a parent. */
export function classifyStatus(status: Entity.Status): CatchUpKind {
	if (status.reblog) return 'boost';
	// A reply to yourself continues your own thread: it is an original post, not
	// a conversation, so the Replies facet holds only answers to someone else.
	if (status.in_reply_to_id && status.in_reply_to_account_id !== status.account.id) return 'reply';
	return 'original';
}

/** Turn a timeline status into a row. Returns null when its time is unreadable. */
export function rowFromStatus(status: Entity.Status): CatchUpRow<Entity.Status> | null {
	const at = Date.parse(status.created_at);
	if (Number.isNaN(at)) return null;
	const target = status.reblog ?? status;
	return {
		id: status.id,
		postKey: target.uri || target.id,
		at,
		kind: classifyStatus(status),
		actorId: status.account.id,
		actorName: status.account.display_name || status.account.username,
		actorAvatar: status.account.avatar,
		actorAcct: status.account.acct,
		replyToActorId: status.reblog ? null : (status.in_reply_to_account_id ?? null),
		stats: {
			replies: target.replies_count ?? 0,
			likes: target.favourites_count ?? 0,
			boosts: target.reblogs_count ?? 0,
			postedAt: Date.parse(target.created_at) || at
		},
		payload: status
	};
}

/**
 * How a walk back through the stream ended. The source reports facts; the
 * model decides what they mean.
 */
export interface FetchOutcome {
	/** The walk saw a post at or before the cutoff: the window is fully read. */
	reachedCutoff: boolean;
	/** The stream ran out of older posts before the cutoff. */
	exhausted: boolean;
	/** The walk stopped on its page or rate budget before either of the above. */
	budgetHit: boolean;
	/** A page failed. Rows already read are kept. */
	failed: boolean;
}

export interface Completeness {
	/** True when nothing inside the window can be missing. */
	complete: boolean;
	/** Why it is not: the walk stopped early, or a page failed. */
	reason: 'budget' | 'error' | null;
	/** The oldest instant actually read; the honest "we only saw from" line. */
	coveredFrom: number | null;
}

/**
 * Complete means the walk reached the cutoff or the stream ran dry. A walk that
 * stopped on its budget or on an error is partial, and says so, whatever it
 * found: a partial set must never read as "nothing happened".
 */
export function completenessOf(outcome: FetchOutcome, oldestSeen: number | null): Completeness {
	const done = outcome.reachedCutoff || outcome.exhausted;
	const reason = done ? null : outcome.failed ? 'error' : 'budget';
	return { complete: done, reason, coveredFrom: oldestSeen };
}

/** One person's share of the window. */
export interface CatchUpPerson {
	id: string;
	name: string;
	avatar: string;
	/** The person's `acct`, for the profile link; absent on hand-built rows. */
	acct?: string;
	/** Rows in the window attributed to this person. */
	count: number;
}

export interface CatchUpInput<P = unknown> {
	rows: readonly CatchUpRow<P>[];
	outcome: FetchOutcome;
	window: CatchUpWindow;
	/** The instant the visit started: the window is anchored here and never moves. */
	now: number;
}

export interface CatchUpView<P = unknown> {
	window: CatchUpWindow;
	cutoff: number;
	/** Surviving rows, newest first, one per post. */
	rows: CatchUpRow<P>[];
	postCount: number;
	/** People, most posts first, name as the tiebreak. */
	people: CatchUpPerson[];
	peopleCount: number;
	/** Oldest and newest instant in the set; null when the set is empty. */
	range: { from: number; to: number } | null;
	completeness: Completeness;
	/** Nothing in the window and the walk finished: the honest "all caught up". */
	empty: boolean;
}

/**
 * Decide the view. Rows outside the window drop; the same post seen twice (a
 * re-boost, an original and its boost) keeps its newest appearance; the rest
 * order newest first with the id as the tiebreak so equal timestamps are stable.
 */
export function buildCatchUp<P>(input: CatchUpInput<P>): CatchUpView<P> {
	const cutoff = windowCutoff(input.now, input.window);
	const newestFirst = [...input.rows].sort((a, b) => b.at - a.at || compareIds(b.id, a.id));

	const seen = new Map<string, CatchUpRow<P>>();
	const rows: CatchUpRow<P>[] = [];
	let oldestSeen: number | null = null;
	for (const row of newestFirst) {
		oldestSeen = oldestSeen === null ? row.at : Math.min(oldestSeen, row.at);
		if (row.at < cutoff || row.at > input.now) continue;
		const kept = seen.get(row.postKey);
		if (kept) {
			// A repeat appearance: the newest row stays, its booster joins the list.
			if (row.kind === 'boost') addBooster(kept, row);
			continue;
		}
		const winner: CatchUpRow<P> = { ...row, boosters: [] };
		if (row.kind === 'boost') addBooster(winner, row);
		seen.set(row.postKey, winner);
		rows.push(winner);
	}

	const byActor = new Map<string, CatchUpPerson>();
	for (const row of rows) {
		const person = byActor.get(row.actorId);
		if (person) person.count += 1;
		else
			byActor.set(row.actorId, {
				id: row.actorId,
				name: row.actorName,
				avatar: row.actorAvatar,
				acct: row.actorAcct,
				count: 1
			});
	}
	const people = [...byActor.values()].sort(
		(a, b) => b.count - a.count || a.name.localeCompare(b.name)
	);

	return {
		window: input.window,
		cutoff,
		rows,
		postCount: rows.length,
		people,
		peopleCount: people.length,
		range: rows.length ? { from: rows[rows.length - 1].at, to: rows[0].at } : null,
		completeness: completenessOf(input.outcome, oldestSeen),
		empty: rows.length === 0 && (input.outcome.reachedCutoff || input.outcome.exhausted)
	};
}

function addBooster(into: CatchUpRow<unknown>, from: CatchUpRow<unknown>): void {
	const list = (into.boosters ??= []);
	if (list.some((b) => b.id === from.actorId)) return;
	list.push({ id: from.actorId, name: from.actorName, avatar: from.actorAvatar });
}

/** Mastodon ids compare by length, then lexicographically (snowflake strings). */
function compareIds(a: string, b: string): number {
	if (a.length !== b.length) return a.length < b.length ? -1 : 1;
	return a < b ? -1 : a > b ? 1 : 0;
}
