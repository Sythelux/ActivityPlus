/**
 * Sort and group over a catch-up set.
 *
 * Ordering is a view, not a request: everything here works on rows already
 * loaded and never fetches. `arrange` is the one entry point the component
 * calls: facet, then sort, then (optionally) group.
 *
 * Sort keys read the numbers on `row.stats`, never the payload. Ties always
 * fall back to date, newest first, then to the id, so equal rows never shuffle
 * between renders. (For the Date key itself the direction applies to the date
 * and the id breaks equal instants in the same direction.)
 *
 * Density: engagement per hour since the post was written, where engagement is
 * replies + likes + boosts and the age is measured from the post's own time
 * (`stats.postedAt`, not the boost time) to `now`, floored at 15 minutes so a
 * post a minute old with one like does not outrank a day-old hit. It is the
 * "how loud, for how new" key: a young post with the same totals as an old one
 * is denser.
 */
import { applyFacet, type CatchUpFacet, DEFAULT_FACET } from './facets';
import type { CatchUpRow } from './model';

export const SORT_KEYS = ['date', 'replies', 'likes', 'boosts', 'density'] as const;
export type CatchUpSortKey = (typeof SORT_KEYS)[number];
export type CatchUpSortDir = 'asc' | 'desc';
export const GROUP_MODES = ['none', 'authors'] as const;
export type CatchUpGroup = (typeof GROUP_MODES)[number];

/** Everything the controls choose. Never part of the query. */
export interface CatchUpViewState {
	facet: CatchUpFacet;
	sort: CatchUpSortKey;
	dir: CatchUpSortDir;
	group: CatchUpGroup;
}

export const DEFAULT_VIEW_STATE: CatchUpViewState = {
	facet: DEFAULT_FACET,
	sort: 'date',
	dir: 'desc',
	group: 'none'
};

/** True when sort and group are chronological reading (the facet is not part of it). */
export function isDefaultOrder(state: Pick<CatchUpViewState, 'sort' | 'dir' | 'group'>): boolean {
	return state.sort === 'date' && state.dir === 'desc' && state.group === 'none';
}

/** True when anything differs from the default view, the facet included. */
export function isDefaultView(state: CatchUpViewState): boolean {
	return isDefaultOrder(state) && state.facet === DEFAULT_FACET;
}

const HOUR_MS = 3_600_000;
/** The youngest age Density will divide by. */
export const DENSITY_MIN_AGE_MS = 15 * 60_000;

/** Engagement per hour since posting; see the file header. */
export function density(row: Pick<CatchUpRow, 'stats' | 'at'>, now: number): number {
	const s = row.stats;
	if (!s) return 0;
	const total = s.replies + s.likes + s.boosts;
	const age = Math.max(now - s.postedAt, DENSITY_MIN_AGE_MS);
	return total / (age / HOUR_MS);
}

function metric(row: CatchUpRow, key: CatchUpSortKey, now: number): number {
	switch (key) {
		case 'date':
			return row.at;
		case 'replies':
			return row.stats?.replies ?? 0;
		case 'likes':
			return row.stats?.likes ?? 0;
		case 'boosts':
			return row.stats?.boosts ?? 0;
		case 'density':
			return density(row, now);
	}
}

function compareIds(a: string, b: string): number {
	if (a.length !== b.length) return a.length < b.length ? -1 : 1;
	return a < b ? -1 : a > b ? 1 : 0;
}

/** Order rows by a key and direction, date (newest first) then id as the tiebreak. */
export function sortRows<R extends CatchUpRow>(
	rows: readonly R[],
	key: CatchUpSortKey,
	dir: CatchUpSortDir,
	now: number
): R[] {
	const sign = dir === 'asc' ? 1 : -1;
	return [...rows].sort((a, b) => {
		const primary = metric(a, key, now) - metric(b, key, now);
		if (primary !== 0) return sign * primary;
		if (key === 'date') return sign * compareIds(a.id, b.id);
		return b.at - a.at || compareIds(b.id, a.id);
	});
}

/** One person's block: their rows in the order they arrived in. */
export interface AuthorBlock<R extends CatchUpRow = CatchUpRow> {
	id: string;
	name: string;
	avatar: string;
	rows: R[];
}

/**
 * One block per person (the row's attributed actor, the same notion `people`
 * counts), biggest contributor first, name then id as the tiebreak. Rows keep
 * the order given, so a sort still reads inside each block.
 */
export function groupByAuthor<R extends CatchUpRow>(rows: readonly R[]): AuthorBlock<R>[] {
	const blocks = new Map<string, AuthorBlock<R>>();
	for (const row of rows) {
		const block = blocks.get(row.actorId);
		if (block) block.rows.push(row);
		else
			blocks.set(row.actorId, {
				id: row.actorId,
				name: row.actorName,
				avatar: row.actorAvatar,
				rows: [row]
			});
	}
	return [...blocks.values()].sort(
		(a, b) => b.rows.length - a.rows.length || a.name.localeCompare(b.name) || compareIds(a.id, b.id)
	);
}

export interface Arranged<R extends CatchUpRow = CatchUpRow> {
	/** The rows in reading order (blocks flattened when grouped). */
	rows: R[];
	/** Present only when grouped. */
	blocks: AuthorBlock<R>[] | null;
}

/** Facet, sort, group: the whole view-state pipeline over a loaded set. */
export function arrange<R extends CatchUpRow>(
	rows: readonly R[],
	state: CatchUpViewState,
	now: number
): Arranged<R> {
	const ordered = sortRows(applyFacet(rows, state.facet), state.sort, state.dir, now);
	if (state.group === 'none') return { rows: ordered, blocks: null };
	const blocks = groupByAuthor(ordered);
	return { rows: blocks.flatMap((b) => b.rows), blocks };
}
