/**
 * The search surfaces against the style guide (issue #136).
 *
 * `vitest.config.ts` runs Node only: the SvelteKit plugin and jsdom are
 * deliberately unwired, so a component cannot be rendered here. What IS
 * testable is the source, and these four rules are exactly the kind a rendered
 * assertion would have caught: tracked small caps, a hand-rolled card, a
 * motion value typed into a component, and a token that exists nowhere.
 *
 * Keep this narrow. It guards the search surfaces named in #136; it is not a
 * general CSS linter.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function source(name: string): string {
	return readFileSync(new URL(`../components/${name}`, import.meta.url), 'utf8');
}

const SEARCH_SURFACES = ['SearchBox.svelte', 'SearchPanel.svelte', 'SearchLake.svelte', 'SearchTile.svelte', 'OperatorPanel.svelte'];

describe('search surfaces', () => {
	it('never track or capitalise small text (sentence case, no eyebrows)', () => {
		const offenders = SEARCH_SURFACES.filter((name) => {
			const css = source(name);
			return /text-transform\s*:\s*uppercase/.test(css) || /letter-spacing/.test(css);
		});
		expect(offenders).toEqual([]);
	});

	it('give a tile the shared card recipe instead of its own chrome', () => {
		const tile = source('SearchTile.svelte');
		expect(tile).toContain('card-surface card-surface--interactive');
		// No hand-rolled surface: the recipe owns border, background and shadow.
		expect(tile).not.toMatch(/box-shadow\s*:\s*0 1px 2px/);
		expect(tile).not.toMatch(/border\s*:\s*1px solid var\(--border-color\)/);
	});

	it('take animation values from motion.ts, not from a component', () => {
		const panel = source('SearchPanel.svelte');
		expect(panel).not.toMatch(/animation:[^;]*cubic-bezier\(/);
		expect(panel).toContain('DROPDOWN_FADE_MS');
		expect(panel).toContain('EASE_OUT');
	});

	it('fill the field from an existing theme token, not a name nothing defines', () => {
		// `--search-field-bg` was referenced and defined nowhere, so Dark fell back
		// to the light literal.
		expect(source('SearchBox.svelte')).not.toContain('--search-field-bg');
		expect(source('SearchBox.svelte')).toContain('background: var(--input-bg)');
	});
});
