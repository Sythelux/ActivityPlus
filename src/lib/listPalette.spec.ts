/**
 * The per-circle palette is one shared list.
 *
 * A list used to be drawn twice on `/lists`: once as a disc with a palette hue
 * and once as an invented card with one blue badge for every circle. The
 * decision on the ticket was to keep the disc band only, which makes the hue
 * the circle's identity, so the palette has to be a single shared module, not
 * a `const` inside the component that happens to use it first.
 *
 * `vitest.config.ts` runs Node only, so the surface rules are checked on the
 * component sources, the same way `src/lib/styles/*.spec.ts` do. Keep this
 * narrow: it guards the circles surface, it is not a CSS linter.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { LIST_PALETTE, listColorAt, listColorOf } from './listPalette';

function source(relativePath: string): string {
	return readFileSync(new URL(`../${relativePath}`, import.meta.url), 'utf8');
}

describe('the palette', () => {
	it('gives each of the first six circles its own hue', () => {
		const hues = LIST_PALETTE.map((_, index) => listColorAt(index));
		expect(new Set(hues).size).toBe(LIST_PALETTE.length);
		expect(hues).toEqual([...LIST_PALETTE]);
	});

	it('wraps once the band is longer than the palette', () => {
		expect(listColorAt(LIST_PALETTE.length)).toBe(listColorAt(0));
		expect(listColorAt(LIST_PALETTE.length + 2)).toBe(listColorAt(2));
	});

	it('treats a position the band has not placed yet as the first hue', () => {
		expect(listColorAt(-1)).toBe(LIST_PALETTE[0]);
		expect(listColorAt(Number.NaN)).toBe(LIST_PALETTE[0]);
	});

	it('colours a list by its position, so inserting after it does not repaint it', () => {
		const band = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
		expect(listColorOf(band, 'b')).toBe(LIST_PALETTE[1]);
		expect(listColorOf([...band, { id: 'd' }], 'b')).toBe(LIST_PALETTE[1]);
	});

	it('treats an unknown id as position 0 rather than undefined', () => {
		expect(listColorOf([{ id: 'a' }], 'gone')).toBe(LIST_PALETTE[0]);
	});
});

describe('one representation, one palette', () => {
	const editor = source('lib/components/ListEditor.svelte');
	const page = source('routes/lists/+page.svelte');

	it('the editor reads the shared palette instead of carrying a copy', () => {
		expect(editor).toMatch(/from '\$lib\/listPalette'/);
		expect(editor).not.toMatch(/const COLORS = \[/);
		// A hex-triplet array literal is the copy this guards against.
		expect(editor).not.toMatch(/#[0-9a-f]{6}',\s*'#[0-9a-f]{6}/i);
	});

	it('the lists page draws the band only, no second, invented card list', () => {
		expect(page).toMatch(/<ListEditor/);
		expect(page).not.toMatch(/circles-list/);
		expect(page).not.toMatch(/circle-mini-avatar/);
		// One create affordance: the "+" disc inside the band.
		expect(page).not.toMatch(/create-row|create-input/);
	});
});
