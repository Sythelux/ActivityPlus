/**
 * Shared waterfall geometry: the single source of the column rule.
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

/**
 * Width of the packed grid: `columns` capped cards plus the gutters between
 * them. This is the one number the packer positions with and the number its
 * container is sized to, so a caller never re-derives it (two
 * authorities on width, a 730.5px column and a 530px tile, left a dead
 * strip). Where the band chose `columns` and the cards stay under the ceiling,
 * the result fills `availableWidth` exactly; it is narrower only where the
 * 530px cap binds (a single capped column, or the below-floor fallback), and
 * the caller centres that grid.
 */
export function waterfallGridWidth(availableWidth: number, columns: number): number {
	const count = Math.max(1, columns);
	return waterfallCardWidth(availableWidth, count) * count + TIMELINE_WATER_FALL_GUTTER * (count - 1);
}

/**
 * Width of a tile that spans `span` columns: the columns it replaces plus
 * the gutters it swallows.
 *
 * The packer positions every tile on a column boundary, so a wide tile is only
 * honest if it is *exactly* as wide as the columns it covers, `span × column +
 * (span - 1) × gutter`. A percentage could not express that (it measures against
 * the container, and it was written for a three-column layout that no longer
 * exists), which is why the span classes lost their width.
 *
 * Clamped twice: to the grid (a span never exceeds it, so the last column and a
 * single-column layout both degrade to full width) and to at least one column.
 */
export function waterfallSpanWidth(availableWidth: number, columns: number, span: number): number {
	const count = Math.max(1, columns);
	const wanted = Math.min(Math.max(1, Math.round(span)), count);
	const card = waterfallCardWidth(availableWidth, count);
	return Math.min(
		card * wanted + TIMELINE_WATER_FALL_GUTTER * (wanted - 1),
		waterfallGridWidth(availableWidth, count)
	);
}

/** Column count for `availableWidth`, capped by the user's `maxColumns`. */
export function waterfallColumnCount(availableWidth: number, maxColumns: number): number {
	let columns = 1;
	while (fitWidth(availableWidth, columns) > STATUS_CARD_MAX_WIDTH) columns++;
	// Band empty: the count that fits under the ceiling breaks the floor.
	while (columns > 1 && fitWidth(availableWidth, columns) <= STATUS_CARD_MIN_WIDTH) columns--;
	return Math.max(1, Math.min(columns, maxColumns));
}
