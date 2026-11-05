/**
 * Waterfall geometry: the band decides.
 * Spec: docs/Column-Layout-Spec.md §5 (rule), §7 (implementation), §9 (this matrix).
 *
 * TDD red for issue #88: src/lib/waterfall.ts is a throwing stub until the
 * shared-helper task lands. This suite pins the DECIDED behaviour:
 *
 * - The measured band (356-530px cards, 24px gutter) is the sole anchor.
 * - Tie-break "widest": fewest columns while cards stay ≤ 530px.
 * - The 356px floor is never broken: where the band is empty (narrow widths)
 *   fall back to the largest count whose cards clear the floor, identical to
 *   today's narrow-viewport behaviour.
 * - The user setting is a ceiling applied last; Auto is `Infinity`.
 *
 * `availableWidth` is the width cards + gutters must fit into; callers subtract
 * their own internal padding first (the timeline passes measuredWidth − 2·24).
 */
import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';

import { STATUS_CARD_MAX_WIDTH, STATUS_CARD_MIN_WIDTH, TIMELINE_WATER_FALL_GUTTER } from '$lib/constants';

import { waterfallCardWidth, waterfallColumnCount, waterfallGridWidth, waterfallSpanWidth } from './waterfall';

const AUTO = Number.POSITIVE_INFINITY;

/**
 * Viewport → availableWidth, mirroring the shell (spec §3/§7): the content
 * column is min(viewport, 1240) with 2×20px padding while the gate is closed
 * and uncapped with the same padding once it opens; the waterfall itself
 * subtracts a further 2×24px. The gate is CSS (aspect ≥ 2.0 AND width ≥ 1600),
 * so it enters this table as the `gate` flag per row.
 */
function available(viewportWidth: number, gate: boolean): number {
	const shell = gate ? viewportWidth : Math.min(viewportWidth, 1240);
	return shell - 40 - 48;
}

interface Row {
	viewport: string;
	width: number;
	gate: boolean;
	columns: number;
	card: number;
	why: string;
}

const MATRIX: Row[] = [
	{ viewport: '390×844', width: 390, gate: false, columns: 1, card: 302, why: 'portrait phone: single column; below-floor cards are the existing single-column path' },
	{ viewport: '768×1024', width: 768, gate: false, columns: 1, card: 530, why: 'band empty (2 cols would be 328 < 356); floor fallback keeps one capped column, as today' },
	{ viewport: '1024×768', width: 1024, gate: false, columns: 2, card: 456, why: 'measured, not the reference’s declared 1024 → 3 (spec §3: 3 cols need viewport > 1204)' },
	{ viewport: '1280×720', width: 1280, gate: false, columns: 3, card: 368, why: 'parity harness baseline must not move (§9)' },
	{ viewport: '1280×1024', width: 1280, gate: false, columns: 3, card: 368, why: '5:4: 2 cols would be 564 > 530 (spec §5.2)' },
	{ viewport: '1440×900', width: 1440, gate: false, columns: 3, card: 368, why: '16:10 decision mock must still reproduce' },
	{ viewport: '1600×1285', width: 1600, gate: false, columns: 3, card: 368, why: 'canonical 5:4 screenshot, gate closed at aspect 1.25' },
	{ viewport: '1920×1080', width: 1920, gate: false, columns: 3, card: 368, why: 'most common desktop must not regress' },
	{ viewport: '2560×1440', width: 2560, gate: false, columns: 3, card: 368, why: '16:9, deliberate grey flanks (also 3840×2160)' },
	{ viewport: '2560×1080', width: 2560, gate: true, columns: 5, card: 475.2, why: '21:9, gate open' },
	{ viewport: '3440×1440', width: 3440, gate: true, columns: 7, card: 458.3, why: '21:9, gate open' },
	{ viewport: '3840×1600', width: 3840, gate: true, columns: 7, card: 515.4, why: '24:10, gate open' },
	{ viewport: '5120×1440', width: 5120, gate: true, columns: 10, card: 481.6, why: '32:9 single window: the owner’s deliberate choice (§5.4)' }
];

describe('waterfallColumnCount: the §9 device matrix', () => {
	for (const row of MATRIX) {
		test(`${row.viewport} → ${row.columns} columns (${row.why})`, () => {
			expect(waterfallColumnCount(available(row.width, row.gate), AUTO)).toBe(row.columns);
		});
	}
});

describe('waterfallCardWidth: the §9 device matrix', () => {
	for (const row of MATRIX) {
		test(`${row.viewport} → ~${row.card}px cards`, () => {
			expect(waterfallCardWidth(available(row.width, row.gate), row.columns)).toBeCloseTo(row.card, 1);
		});
	}
});

describe('the band is never violated', () => {
	for (const row of MATRIX) {
		test(`${row.viewport}: cards within 356-530`, () => {
			const a = available(row.width, row.gate);
			const card = waterfallCardWidth(a, row.columns);
			expect(card).toBeLessThanOrEqual(STATUS_CARD_MAX_WIDTH);
			if (row.columns >= 2) {
				expect(card).toBeGreaterThanOrEqual(STATUS_CARD_MIN_WIDTH);
			}
		});
	}
});

describe('the user ceiling runs last', () => {
	test('cap 3 wins over the band at 5120×1440 gate-open', () => {
		expect(waterfallColumnCount(available(5120, true), 3)).toBe(3);
	});

	test('cap 10 allows the full 32:9 count', () => {
		expect(waterfallColumnCount(available(5120, true), 10)).toBe(10);
	});

	test('cap 1 forces a single column everywhere', () => {
		expect(waterfallColumnCount(available(5120, true), 1)).toBe(1);
	});

	test('the dead "4" setting revives on ultrawide: cap 4 at 2560×1080 → 4', () => {
		expect(waterfallColumnCount(available(2560, true), 4)).toBe(4);
	});

	test('the ceiling is not a floor: cap 4 at 1920×1080 gate-closed stays 3', () => {
		// Supersedes the stale §9 checkbox ("4 at viewport > 1584px"): under the
		// gate the capped band decides 3 on 16:9; the setting only clamps down.
		expect(waterfallColumnCount(available(1920, false), 4)).toBe(3);
	});
});

/**
 * One authority on width (issue #162).
 *
 * `/explore/tags` let the packer step 730.5px columns (`fitWidth(1485, 2)`,
 * uncapped) while every tile was clamped to 530px, so two of them rendered a
 * 225px gap and a dead strip off the right edge. The rule now is: the width the
 * packer positions with is the width the tile renders at, and the container is
 * exactly `cards + gutters`, which, where the band chose the count, is the
 * available width again (no strip).
 */
describe('the packed grid leaves no dead strip', () => {
	// The three pane widths the ticket names. The rule is width-independent, so
	// these are probes of `availableWidth`, not a viewport table.
	const PROBES: Array<[availableWidth: number, columns: number, card: number]> = [
		[1080, 2, 528],
		[1485, 3, 479],
		[1900, 4, 457]
	];

	for (const [availableWidth, columns, card] of PROBES) {
		test(`${availableWidth}px → ${columns} columns of ${card}`, () => {
			expect(waterfallColumnCount(availableWidth, AUTO)).toBe(columns);
			expect(waterfallCardWidth(availableWidth, columns)).toBeCloseTo(card, 6);
			expect(waterfallGridWidth(availableWidth, columns)).toBeCloseTo(availableWidth, 6);
		});
	}

	test('cards + gutters === container width, and every card stays under the ceiling', () => {
		for (let availableWidth = 200; availableWidth <= 4000; availableWidth += 7) {
			const columns = waterfallColumnCount(availableWidth, AUTO);
			const card = waterfallCardWidth(availableWidth, columns);
			const packed = card * columns + TIMELINE_WATER_FALL_GUTTER * (columns - 1);
			// The container is the width the packer laid the tiles out in.
			expect(waterfallGridWidth(availableWidth, columns)).toBeCloseTo(packed, 6);
			expect(card).toBeLessThanOrEqual(STATUS_CARD_MAX_WIDTH);
			// Within the band the count fills the measurement exactly; only a
			// 530px-capped card (the ceiling, or the below-floor fallback) can
			// leave the grid narrower than its pane.
			if (card < STATUS_CARD_MAX_WIDTH) expect(packed).toBeCloseTo(availableWidth, 6);
			else expect(packed).toBeLessThanOrEqual(availableWidth + 1e-6);
		}
	});

	test('a single capped column is narrower than its pane, never a stretched tile', () => {
		// The tags pane at ~1100px is 705 wide: below the band's floor, so one
		// column, capped, and narrower than the pane (the caller centres it).
		const columns = waterfallColumnCount(705, AUTO);
		expect(columns).toBe(1);
		expect(waterfallCardWidth(705, 1)).toBe(STATUS_CARD_MAX_WIDTH);
		expect(waterfallGridWidth(705, 1)).toBe(STATUS_CARD_MAX_WIDTH);
	});

	test('the user ceiling still narrows the grid, with no strip inside it', () => {
		// Cap 2 on the 1485 pane: two capped cards, a 1084 container, centred.
		expect(waterfallGridWidth(1485, 2)).toBeCloseTo(530 * 2 + TIMELINE_WATER_FALL_GUTTER, 6);
	});
});

/**
 * Spans are expressed in the packer's terms (issue #166).
 *
 * `TimelineWaterfall` puts the inline `width` on the same element that carries
 * the span class, so a class rule could never win: at 1880 (4 columns, 1777px
 * grid) a `.span-2` card rendered at 426.25px, the column width, instead of
 * spanning two columns. The width of a span is arithmetic, not a percentage:
 * `span × column + (span − 1) × gutter`, clamped to the grid.
 */
describe('a spanning tile is exactly the columns it covers (#166)', () => {
	// 1880px viewport, gate open, 4 columns: the ticket's own measurement.
	const AVAILABLE = 1777;
	const COLUMNS = 4;
	const CARD = waterfallCardWidth(AVAILABLE, COLUMNS);

	test('the ticket’s width: 4 columns, 426.25px cards', () => {
		expect(COLUMNS).toBe(waterfallColumnCount(AVAILABLE, AUTO));
		expect(CARD).toBeCloseTo(426.25, 6);
	});

	test('span-2 is 2 columns + 1 gutter', () => {
		expect(waterfallSpanWidth(AVAILABLE, COLUMNS, 2)).toBeCloseTo(2 * CARD + TIMELINE_WATER_FALL_GUTTER, 6);
		expect(waterfallSpanWidth(AVAILABLE, COLUMNS, 2)).toBeCloseTo(876.5, 6);
	});

	test('span-3 is 3 columns + 2 gutters', () => {
		expect(waterfallSpanWidth(AVAILABLE, COLUMNS, 3)).toBeCloseTo(3 * CARD + 2 * TIMELINE_WATER_FALL_GUTTER, 6);
		expect(waterfallSpanWidth(AVAILABLE, COLUMNS, 3)).toBeCloseTo(1326.75, 6);
	});

	test('a span never exceeds the grid it sits in', () => {
		const grid = waterfallGridWidth(AVAILABLE, COLUMNS);
		for (const span of [1, 2, 3, 4, 9]) {
			expect(waterfallSpanWidth(AVAILABLE, COLUMNS, span)).toBeLessThanOrEqual(grid + 1e-6);
		}
		// A span as wide as the grid is the grid, and it is not a column over.
		expect(waterfallSpanWidth(AVAILABLE, COLUMNS, 4)).toBeCloseTo(grid, 6);
		expect(waterfallSpanWidth(AVAILABLE, COLUMNS, 9)).toBeCloseTo(grid, 6);
	});

	test('one column: every span degrades to that column’s full width', () => {
		// Single-column mode has no columns to span, so span-2 and span-3 must be
		// the same tile as span-1 rather than a wider one.
		for (const [availableWidth, columns] of [
			[705, 1],
			[1240, 1]
		] as const) {
			const full = waterfallSpanWidth(availableWidth, columns, 1);
			expect(waterfallSpanWidth(availableWidth, columns, 2)).toBeCloseTo(full, 6);
			expect(waterfallSpanWidth(availableWidth, columns, 3)).toBeCloseTo(full, 6);
			expect(full).toBeLessThanOrEqual(waterfallGridWidth(availableWidth, columns) + 1e-6);
		}
		// And that single column is the capped 530px card, not a stretched pane.
		expect(waterfallSpanWidth(705, 1, 3)).toBe(STATUS_CARD_MAX_WIDTH);
	});

	test('a span is columns + gutters at every width, capped or not', () => {
		for (let availableWidth = 300; availableWidth <= 4000; availableWidth += 13) {
			const columns = waterfallColumnCount(availableWidth, AUTO);
			const card = waterfallCardWidth(availableWidth, columns);
			const grid = waterfallGridWidth(availableWidth, columns);
			for (const span of [1, 2, 3]) {
				const width = waterfallSpanWidth(availableWidth, columns, span);
				expect(width).toBeLessThanOrEqual(grid + 1e-6);
				// Never narrower than the columns it claims (unless clamped to the
				// grid, which can only shorten the last, over-wide span).
				const wanted = Math.min(span, columns);
				expect(width).toBeCloseTo(
					Math.min(card * wanted + TIMELINE_WATER_FALL_GUTTER * (wanted - 1), grid),
					6
				);
			}
		}
	});
});

/**
 * The one structural check in this file: the packer must not grow a second
 * width authority again. `vitest.config.ts` runs Node only, so the component
 * source is what can be asserted.
 */
describe('the packer consumes that number, not its own', () => {
	const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
	const grid = read('lib/components/MasonryGrid.svelte');
	const tagsPage = read('routes/explore/tags/+page.svelte');

	test('the tile width and its cap come from the same custom property', () => {
		expect(grid).toMatch(/width: var\(--masonry-item-width, 100%\)/);
		expect(grid).toMatch(/max-width: var\(--masonry-item-width, 100%\)/);
		// `max-width: 100%` was the clamp that disagreed with the columns.
		expect(grid).not.toMatch(/max-width: 100%/);
		expect(grid).toMatch(/waterfallGridWidth/);
	});

	test('the tags tiles carry no width or cap of their own', () => {
		expect(tagsPage).toMatch(/fit="waterfall"/);
		expect(tagsPage).not.toMatch(/max-width: \{STATUS_CARD_MAX_WIDTH\}/);
		expect(tagsPage).not.toMatch(/minColumnWidth=/);
	});
});
