/**
 * The special lake tiles of a list's catch-up.
 *
 * Pure decisions behind three tiles that sit in the same grid as the posts:
 * "In this list" (people, bell, gear, window), "Trending in <list>" and
 * "Across all your lists". The components render what this returns.
 *
 * Tiles belong to list scopes only. The spec ties the people row to the
 * list's own card, and a bridge to "your other lists" means nothing on
 * Following, Local or Public.
 */
import type { Entity } from 'megalodon';
import { rowFromStatus, type CatchUpPerson, type CatchUpRow } from './model';

export type TileKind = 'list' | 'trending' | 'across';

/** How many rows come before each tile; clamped to the rows that exist. */
export const TILE_POSITIONS: Record<TileKind, number> = { list: 0, trending: 3, across: 6 };

export type LakeItem<R> = { kind: 'row'; key: string; row: R } | { kind: 'tile'; key: string; tile: TileKind };

/**
 * Lay the wanted tiles into the post order: each goes before the row at its
 * position, or after the last row when there are fewer. Tiles keep their own
 * order (list, trending, across) whatever the clamping does.
 */
export function placeTiles<R extends { id: string }>(rows: readonly R[], wanted: readonly TileKind[]): LakeItem<R>[] {
	const tiles = (['list', 'trending', 'across'] as const).filter((k) => wanted.includes(k));
	const items: LakeItem<R>[] = [];
	let next = 0;
	rows.forEach((row, index) => {
		while (next < tiles.length && TILE_POSITIONS[tiles[next]] <= index) {
			items.push({ kind: 'tile', key: `tile:${tiles[next]}`, tile: tiles[next] });
			next += 1;
		}
		items.push({ kind: 'row', key: row.id, row });
	});
	for (; next < tiles.length; next++) {
		items.push({ kind: 'tile', key: `tile:${tiles[next]}`, tile: tiles[next] });
	}
	return items;
}

export interface TagTally {
	/** Lower-cased: the identity of the tag. */
	key: string;
	/** The spelling first seen, for display. */
	name: string;
	/** Posts in the window that used it (once per post, however often it repeats). */
	count: number;
}

/**
 * The tags the window actually used, most posts first, name as the tiebreak.
 * `tagsOf` reads a row's tag names, so the model stays payload-agnostic.
 */
export function tagsInWindow<P>(rows: readonly CatchUpRow<P>[], tagsOf: (row: CatchUpRow<P>) => readonly string[]): TagTally[] {
	const tally = new Map<string, TagTally>();
	for (const row of rows) {
		const seen = new Set<string>();
		for (const raw of tagsOf(row)) {
			const name = raw.replace(/^#/, '');
			const key = name.toLowerCase();
			if (!key || seen.has(key)) continue;
			seen.add(key);
			const entry = tally.get(key);
			if (entry) entry.count += 1;
			else tally.set(key, { key, name, count: 1 });
		}
	}
	return [...tally.values()].sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

/** The tag names of a status (a boost shows its target's tags). */
export function statusTagNames(status: Entity.Status): string[] {
	return (status.reblog ?? status).tags.map((tag) => tag.name);
}

export interface FacePile {
	shown: CatchUpPerson[];
	hidden: number;
}

/** The faces that fit; the rest are counted, never dropped silently. */
export function facePile(people: readonly CatchUpPerson[], capacity: number, expanded: boolean): FacePile {
	if (expanded || people.length <= capacity) return { shown: [...people], hidden: 0 };
	// The overflow tile takes the last slot, so one fewer face is shown.
	const shown = people.slice(0, Math.max(0, capacity - 1));
	return { shown, hidden: people.length - shown.length };
}

export interface Elsewhere {
	/** Posts in the window that the list does not hold. */
	count: number;
	/** True when one page could not reach the window's start: the real number is at least `count`. */
	approximate: boolean;
}

/**
 * How much is waiting outside this list, from ONE page of the home timeline
 * (no crawl): posts in the window whose identity the list's own set does not
 * already hold. When the page does not reach back to the cutoff, the count is a
 * floor and says so.
 */
export function elsewhereOf(
	home: readonly Entity.Status[],
	listKeys: ReadonlySet<string>,
	cutoff: number,
	now: number
): Elsewhere {
	const seen = new Set<string>();
	let reached = false;
	let count = 0;
	for (const status of home) {
		const row = rowFromStatus(status);
		if (!row) continue;
		if (row.at <= cutoff) reached = true;
		if (row.at < cutoff || row.at > now) continue;
		if (seen.has(row.postKey)) continue;
		seen.add(row.postKey);
		if (!listKeys.has(row.postKey)) count += 1;
	}
	return { count, approximate: !reached };
}
