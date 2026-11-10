import { describe, expect, test } from 'vitest';
import { planLayout, type PlanTile } from './plan';

const geo = { columns: 3, cardWidth: 400, gutter: 24 };
const t = (height: number, span = 1): PlanTile => ({ span, height });

describe('planLayout', () => {
	test('empty input packs to nothing', () => {
		expect(planLayout([], geo)).toEqual({ placements: [], height: 0 });
	});

	test('1-wide tiles fill the shortest column, leftmost on a tie', () => {
		const { placements } = planLayout([t(100), t(50), t(80), t(10)], geo);
		expect(placements.map((p) => [p.column, p.top])).toEqual([
			[0, 0],
			[1, 0],
			[2, 0],
			[1, 74]
		]);
		expect(placements[1].left).toBe(424);
		expect(placements[2].left).toBe(848);
	});

	test('a 2-wide and a 1-wide share a row in three columns', () => {
		const { placements } = planLayout([t(100, 2), t(100)], geo);
		expect(placements[0]).toMatchObject({ column: 0, top: 0, width: 824 });
		expect(placements[1]).toMatchObject({ column: 2, top: 0 });
	});

	test('a 3-wide takes a row of its own', () => {
		const { placements } = planLayout([t(100), t(100, 3), t(50)], { ...geo, lookahead: 0 });
		expect(placements[1]).toMatchObject({ column: 0, top: 124, width: 1248 });
		expect(placements[2].top).toBe(124 + 100 + 24);
	});

	test('spans clamp to the column count and to at least one', () => {
		const two = { ...geo, columns: 2 };
		const { placements } = planLayout([t(10, 3), t(10, 0)], two);
		expect(placements[0]).toMatchObject({ span: 2, width: 824 });
		expect(placements[1].span).toBe(1);
	});

	test('no tile is placed under a wide tile', () => {
		const { placements } = planLayout([t(300, 2), t(50), t(50), t(50)], geo);
		for (const p of placements.slice(1)) {
			if (p.column < 2) expect(p.top).toBeGreaterThanOrEqual(324);
		}
	});

	test('leveling stretches exactly the tiles above a wide tile', () => {
		// cols: 0 -> 100, 1 -> 60, 2 -> 200; the wide tile covers cols 0-1.
		const { placements } = planLayout([t(100), t(60), t(200), t(80, 2)], geo);
		expect(placements[3]).toMatchObject({ column: 0, top: 124 });
		expect(placements[0].height).toBe(100);
		expect(placements[1].height).toBe(100); // stretched from 60
		expect(placements[2].height).toBe(200); // not covered, untouched
	});

	test('a wide tile above a wide tile is stretched once across its columns', () => {
		const { placements, height } = planLayout([t(50, 2), t(200), t(10, 3)], geo);
		expect(placements[2]).toMatchObject({ column: 0, top: 224 });
		expect(placements[0].height).toBe(200);
		expect(height).toBe(234);
	});

	test('a tile is never stretched over a tile placed below it', () => {
		// Browser probe, 2026-11-10: the 2-wide (3) ends column 1 but tile 6 sits
		// under it in column 0; stretching 3 for the 3-wide (7) covered tile 6.
		const tiles = [t(140), t(220), t(90), t(160, 2), t(120), t(300), t(80), t(100, 3)];
		const { placements } = planLayout(tiles, geo);
		const overlaps = (a: (typeof placements)[number], b: (typeof placements)[number]) =>
			a.left < b.left + b.width &&
			b.left < a.left + a.width &&
			a.top < b.top + b.height &&
			b.top < a.top + a.height;
		for (let i = 0; i < placements.length; i++) {
			for (let j = i + 1; j < placements.length; j++) {
				expect(overlaps(placements[i], placements[j]), `${i} overlaps ${j}`).toBe(false);
			}
		}
		expect(placements[3].height).toBe(160);
	});

	describe('look-ahead before a wide tile', () => {
		// cols after three tiles end at 124, 524, 544. The 2-wide goes on cols
		// 0-1 at 524, leaving col 0 a 400px hole that later tiles can fill.
		const head = [t(100), t(500), t(520), t(60, 2)];

		test('later 1-wide tiles that fit are pulled up into the hole', () => {
			const { placements } = planLayout([...head, t(150), t(150), t(400)], geo);
			expect(placements[3]).toMatchObject({ column: 0, top: 524 });
			expect(placements[4]).toMatchObject({ column: 0, top: 124 });
			expect(placements[5]).toMatchObject({ column: 0, top: 298 });
			// 400 no longer fits above 524; it waits its turn after the wide tile.
			expect(placements[6].top).toBeGreaterThanOrEqual(472);
		});

		test('a tile too tall for the hole is skipped, a smaller one behind it still fits', () => {
			const { placements } = planLayout([...head, t(600), t(100)], geo);
			expect(placements[5]).toMatchObject({ column: 0, top: 124 });
			expect(placements[4].top).toBeGreaterThan(124);
		});

		test('tiles beyond the window are not pulled', () => {
			const filler = Array.from({ length: 3 }, () => t(10, 3));
			const { placements } = planLayout([...head, ...filler, t(50)], { ...geo, lookahead: 3 });
			expect(placements[7].top).toBeGreaterThan(524);
		});

		test('lookahead 0 keeps strict feed order', () => {
			const { placements } = planLayout([...head, t(150)], { ...geo, lookahead: 0 });
			expect(placements[4].top).toBeGreaterThanOrEqual(524);
		});

		test('pulling never overlaps and appending still never moves a placed tile', () => {
			const first = [...head, t(150), t(90, 3), t(200)];
			const before = planLayout(first, geo).placements;
			const after = planLayout([...first, t(80), t(120), t(70, 2), t(60)], geo).placements;
			before.forEach((p, i) => expect(after[i]).toMatchObject({ left: p.left, top: p.top, width: p.width }));
			for (let i = 0; i < after.length; i++)
				for (let j = i + 1; j < after.length; j++) {
					const a = after[i], b = after[j];
					const hit = a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
					expect(hit, `${i} overlaps ${j}`).toBe(false);
				}
		});
	});

	test('every number is a whole pixel', () => {
		const odd = { columns: 3, cardWidth: 401.33, gutter: 24 };
		const { placements } = planLayout([t(10.4), t(20.6, 2), t(33.3)], odd);
		for (const p of placements) {
			for (const v of [p.left, p.top, p.width, p.height]) expect(Number.isInteger(v)).toBe(true);
		}
	});

	test('appending never moves earlier tiles', () => {
		const first = [t(120), t(80), t(200), t(90, 2), t(40)];
		const before = planLayout(first, geo).placements;
		const after = planLayout([...first, t(70), t(50, 3), t(30)], geo).placements;
		before.forEach((p, i) => {
			expect(after[i]).toMatchObject({ left: p.left, top: p.top, width: p.width });
			expect(after[i].height).toBeGreaterThanOrEqual(p.height);
		});
	});

	test('rowGap overrides the vertical gap', () => {
		const { placements, height } = planLayout([t(100), t(100), t(100), t(100)], { ...geo, rowGap: 10 });
		expect(placements[3].top).toBe(110);
		expect(height).toBe(210);
	});
});
