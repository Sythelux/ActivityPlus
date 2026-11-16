/**
 * The accent rail.
 *
 * A post is in a catch-up window for two reasons beyond "someone posted": it
 * answers another person in the same list, or it was boosted into the
 * list. The card's top rail (a Cap rule) carries that, orange for the first and purple
 * for the second. One rail, one meaning, so a post that qualifies for both is
 * a reply first. A plain post has none, and neither does an ordinary reply
 * that leaves the list (its parent's author is not a member).
 *
 * Pure: the member set is an argument. Per-list scopes pass the
 * list's members. The home, local and public scopes have no member list, so
 * they pass `actorsInWindow(rows)`: the people who appear in the window, which
 * is the best "list" a stream without a roster has.
 */
import type { CatchUpRow } from './model';

export type CatchUpRail = 'reply' | 'boost';

/** The fields the rail reads; any `CatchUpRow` satisfies it. */
export type RailRow = Pick<CatchUpRow, 'kind' | 'actorId' | 'replyToActorId'>;

/** Why this row is in the list, or null for a plain post. */
export function railFor(row: RailRow, members: ReadonlySet<string>): CatchUpRail | null {
	const parent = row.replyToActorId;
	// A reply to yourself is a thread continuing, not you joining a conversation.
	if (parent && parent !== row.actorId && members.has(parent)) return 'reply';
	if (row.kind === 'boost') return 'boost';
	return null;
}

/**
 * The set a reply's parent is checked against: the scope's people plus the
 * viewer, so an answer to you inside the list is marked as the conversation
 * it is.
 */
export function railMembers(people: Iterable<string>, viewerId?: string | null): Set<string> {
	const set = new Set(people);
	if (viewerId) set.add(viewerId);
	return set;
}

/** Member set for scopes without a roster: everyone who appears in the window. */
export function actorsInWindow(rows: readonly Pick<CatchUpRow, 'actorId'>[]): Set<string> {
	return new Set(rows.map((r) => r.actorId));
}
