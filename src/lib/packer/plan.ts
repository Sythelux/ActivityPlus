/**
 * The packer's placement plan.
 *
 * One pure function decides where every tile goes; the packer component only
 * applies the result. No DOM reads, so every rule is a Vitest case.
 *
 * Rules, in order:
 * - A 1-wide tile goes into the shortest column (leftmost on a tie).
 * - A span-N tile takes the N adjacent columns whose highest bottom is lowest
 *   (leftmost on a tie) and reserves all N down to its own bottom. Spans clamp
 *   to [1, columns].
 * - Look-ahead: before a wide tile, the next `lookahead` tiles (default 12)
 *   are searched for 1-wide tiles that fit, whole, into the hole the wide
 *   tile would leave above it; each one found is placed there first. The wide
 *   tile's own position does not change, so appending stays stable.
 * - Leveling: before a wide tile, the last tile in each column it covers is
 *   stretched so its bottom meets the wide tile's top, unless a tile already
 *   sits below it in another of its columns (then the gap stays). No backfill: a later
 *   tile never moves into the gap, so feed order is kept.
 * - Every output number is a whole pixel (fractional offsets blur text).
 * - Appending tiles never changes an earlier tile's `left`, `top` or `width`;
 *   leveling may change an earlier tile's `height`.
 */

export interface PlanTile {
	/** Columns the tile wants to cover; clamped to [1, columns]. */
	span: number;
	/** Measured height in px. */
	height: number;
}

export interface PlanGeometry {
	columns: number;
	/** Width of one column in px. */
	cardWidth: number;
	/** Horizontal gap between columns in px. */
	gutter: number;
	/** Vertical gap between tiles in px; defaults to `gutter`. */
	rowGap?: number;
	/** How many following tiles may be pulled up into a hole above a wide tile; 0 keeps feed order. */
	lookahead?: number;
}

export interface Placement {
	left: number;
	top: number;
	width: number;
	/** Rendered height: the measured height, or more when leveled. */
	height: number;
	/** First column covered. */
	column: number;
	/** Columns covered after clamping. */
	span: number;
}

export interface Plan {
	placements: Placement[];
	/** Height of the packed block (no trailing gap). */
	height: number;
}

export function planLayout(tiles: readonly PlanTile[], geometry: PlanGeometry): Plan {
	const columns = Math.max(1, Math.floor(geometry.columns));
	const rowGap = geometry.rowGap ?? geometry.gutter;
	const step = geometry.cardWidth + geometry.gutter;

	const lookahead = Math.max(0, Math.floor(geometry.lookahead ?? 12));
	const spanOf = (tile: PlanTile) => Math.min(columns, Math.max(1, Math.floor(tile.span) || 1));

	// Next free y per column, and which placement currently ends each column.
	const bottoms = new Array<number>(columns).fill(0);
	const lastIn = new Array<number>(columns).fill(-1);
	const placements: Placement[] = new Array(tiles.length);
	const placed = new Array<boolean>(tiles.length).fill(false);

	function put(index: number, column: number, span: number, top: number): void {
		const placement: Placement = {
			left: Math.round(column * step),
			top,
			width: Math.round(span * geometry.cardWidth + (span - 1) * geometry.gutter),
			height: Math.ceil(tiles[index].height),
			column,
			span
		};
		placements[index] = placement;
		placed[index] = true;
		const next = top + placement.height + rowGap;
		for (let c = column; c < column + span; c++) {
			bottoms[c] = next;
			lastIn[c] = index;
		}
	}

	/** Pull later 1-wide tiles that fit whole into the hole above a wide tile. */
	function fillHole(from: number, column: number, span: number, top: number): void {
		const end = Math.min(tiles.length, from + 1 + lookahead);
		for (let j = from + 1; j < end; j++) {
			if (placed[j] || spanOf(tiles[j]) !== 1) continue;
			const need = Math.ceil(tiles[j].height) + rowGap;
			let best = -1;
			for (let c = column; c < column + span; c++) {
				if (bottoms[c] + need <= top && (best < 0 || bottoms[c] < bottoms[best])) best = c;
			}
			if (best >= 0) put(j, best, 1, bottoms[best]);
		}
	}

	tiles.forEach((tile, index) => {
		if (placed[index]) return;
		const span = spanOf(tile);

		let column = 0;
		let top = Infinity;
		for (let c = 0; c + span <= columns; c++) {
			const highest = Math.max(...bottoms.slice(c, c + span));
			if (highest < top) {
				top = highest;
				column = c;
			}
		}

		if (span > 1) {
			fillHole(index, column, span, top);
			level(column, span, top);
		}
		put(index, column, span, top);
	});

	/** Stretch the tiles ending the covered columns down to `top`. */
	function level(column: number, span: number, top: number): void {
		for (let c = column; c < column + span; c++) {
			const owner = lastIn[c];
			if (owner < 0 || bottoms[c] >= top) continue;
			const p = placements[owner];
			// Only a tile that still ends every column it covers can grow: if
			// another tile sits below it in one of them, stretching would cover
			// that tile, so the gap stays.
			let endsAll = true;
			for (let k = p.column; k < p.column + p.span; k++) if (lastIn[k] !== owner) endsAll = false;
			if (!endsAll) continue;
			p.height = Math.max(p.height, top - rowGap - p.top);
			const next = p.top + p.height + rowGap;
			// The stretched tile may end other columns too; keep them in step.
			for (let k = p.column; k < p.column + p.span; k++) {
				if (lastIn[k] === owner) bottoms[k] = next;
			}
		}
	}

	const height = placements.length === 0 ? 0 : Math.max(...bottoms) - rowGap;
	return { placements, height };
}
