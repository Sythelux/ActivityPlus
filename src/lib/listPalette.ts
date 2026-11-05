/**
 * The per-circle palette: one flat colour per list.
 *
 * In the 2013 circles surface the hue *is* the circle's identity, green
 * Friends, orange Family, purple Acquaintances, azure Cool Fans
 * in the 2013 reference, and
 * the disc carries no other chrome. So the palette belongs to the product, not
 * to one component: every surface that draws a circle reads it from here, and
 * a list's colour never depends on which component happened to render it.
 *
 * Positions are what decide the hue (list 0 is always green, list 1 always
 * orange, and the row wraps after the last hue), so a circle keeps its colour
 * as long as the order of the band does not change. It is deliberately not a
 * hash of the id: two adjacent circles must not collide on the same hue.
 */

/** One hue per circle, in band order. */
export const LIST_PALETTE = ['#27ae60', '#e67e22', '#9b59b6', '#1ba1c5', '#ef5a24', '#3f7fd6'] as const;

/**
 * Colour for the circle at `index` in the band; wraps when there are more
 * lists than hues. A non-finite or negative index (a list the band has not
 * placed yet) takes the first hue rather than `undefined`.
 */
export function listColorAt(index: number): string {
	const position = Number.isFinite(index) ? Math.max(0, Math.trunc(index)) : 0;
	return LIST_PALETTE[position % LIST_PALETTE.length];
}

/**
 * Colour for the list with `id`, from its position in `lists`. An id that is
 * not in the band is treated as position 0, which is what a just-created list
 * (added to the end later in the same frame) paints with.
 */
export function listColorOf(lists: readonly { id: string }[], id: string): string {
	return listColorAt(lists.findIndex((list) => list.id === id));
}
