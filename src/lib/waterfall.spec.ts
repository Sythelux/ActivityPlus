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

import { STATUS_CARD_MAX_WIDTH, STATUS_CARD_MIN_WIDTH } from '$lib/constants';

import { waterfallCardWidth, waterfallColumnCount } from './waterfall';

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
