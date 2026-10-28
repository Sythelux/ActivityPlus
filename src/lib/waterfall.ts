/**
 * Shared waterfall geometry: the single source of the column rule.
 * Spec: docs/Column-Layout-Spec.md §5/§7 (issue #88).
 *
 * The measured band (356-530px cards, 24px gutter) decides the count:
 * walk up from one column and take the first count whose cards fit under
 * the 530px ceiling ("widest" tie-break: fewest columns, widest cards). Where
 * that count would push cards below the 356px floor (the band is empty at
 * that width), fall back to the largest count that still clears the floor.
 * The user's setting is a ceiling applied last.
 *
 * Contract (pinned by waterfall.spec.ts):
 * - `availableWidth` is the width cards + gutters must fit into; callers
 *   subtract their own internal padding first (the timeline passes
 *   measuredWidth - 2 * TIMELINE_WATER_FALL_GUTTER).
 * - `maxColumns` is the user's ceiling, applied last; pass `Infinity` for Auto.
 * - Pure: no DOM reads, so the device matrix runs under Vitest.
 */
import { STATUS_CARD_MAX_WIDTH, STATUS_CARD_MIN_WIDTH, TIMELINE_WATER_FALL_GUTTER } from '$lib/constants';

/** Card width that exactly fills `availableWidth` with `columns` cards. */
function fitWidth(availableWidth: number, columns: number): number {
	return (availableWidth - (columns - 1) * TIMELINE_WATER_FALL_GUTTER) / columns;
}

/** Card width for `columns` columns, capped at the band's 530px ceiling. */
export function waterfallCardWidth(availableWidth: number, columns: number): number {
	return Math.min(fitWidth(availableWidth, Math.max(1, columns)), STATUS_CARD_MAX_WIDTH);
}

/** Column count for `availableWidth`, capped by the user's `maxColumns`. */
export function waterfallColumnCount(availableWidth: number, maxColumns: number): number {
	let columns = 1;
	while (fitWidth(availableWidth, columns) > STATUS_CARD_MAX_WIDTH) columns++;
	// Band empty: the count that fits under the ceiling breaks the floor.
	while (columns > 1 && fitWidth(availableWidth, columns) <= STATUS_CARD_MIN_WIDTH) columns--;
	return Math.max(1, Math.min(columns, maxColumns));
}
