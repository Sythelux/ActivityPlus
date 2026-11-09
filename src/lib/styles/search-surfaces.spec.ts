/**
 * The search surfaces against the style guide.
 *
 * `vitest.config.ts` runs Node only: the SvelteKit plugin and jsdom are
 * deliberately unwired, so a component cannot be rendered here. What IS
 * testable is the source, and these rules are exactly the kind a rendered
 * assertion would have caught: tracked small caps, a hand-rolled card, a
 * motion value typed into a component, and a token that exists nowhere. The
 * last block holds the one-control-two-placements contract, so the bar and
 * `/search` cannot quietly grow their own boxes again.
 *
 * Keep this narrow. It guards the search surfaces it names; it is not a
 * general CSS linter.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function source(name: string): string {
	return readFileSync(new URL(`../components/${name}`, import.meta.url), 'utf8');
}

/** A file elsewhere under `src/`, for the call sites the control has. */
function under(relative: string): string {
	return readFileSync(new URL(`../../${relative}`, import.meta.url), 'utf8');
}

const SEARCH_SURFACES = [
	'SearchBox.svelte',
	'SearchField.svelte',
	'SearchPanel.svelte',
	'GroupedSearchResults.svelte',
	'SearchTile.svelte',
	'OperatorPanel.svelte'
];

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
		// to the light literal. The field itself moved to SearchField.svelte with
		// Check both files, so the rule holds wherever the field is drawn.
		const field = [source('SearchBox.svelte'), source('SearchField.svelte')].join('\n');
		expect(field).not.toContain('--search-field-bg');
		expect(field).toContain('background: var(--input-bg)');
	});
});

/**
 * One control, two placements.
 *
 * The bar and `/search` used to be two designs that happened to look similar:
 * different heights, a leading glyph on one and not the other, a clear button
 * on one and not the other, two submit glyphs, labels passed in from each call
 * site, and the bar encoding its own `/search?q=` URL. Every one of those is a
 * place the two can drift again, so each is asserted against the source the
 * same way the rules above are: a rendering assertion the Node-only runner
 * cannot make is still a fact about the file.
 */
describe('one search control, two placements', () => {
	const callSites = () => ({
		bar: source('SearchBox.svelte'),
		page: under('routes/search/+page.svelte')
	});

	it('draws every placement through the one component', () => {
		const { bar, page } = callSites();
		expect(bar).toContain('<SearchField');
		expect(page).toContain('<SearchField');
		// A route that grows its own box is the drift this ticket ended.
		expect(bar).not.toMatch(/<input\b/);
		expect(page).not.toMatch(/<input\b/);
	});

	it('keeps the copy in the control, so a placement cannot label it differently', () => {
		const control = source('SearchField.svelte');
		expect(control).toContain('I18nTags.drawer.search_placeholder');
		expect(control).toContain('I18nTags.search.clear');
		for (const [placement, text] of Object.entries(callSites())) {
			expect(text, placement).not.toMatch(/\bplaceholder=/);
			expect(text, placement).not.toMatch(/\bclearLabel=/);
			expect(text, placement).not.toContain('I18nTags.search.clear');
		}
	});

	it('declares its geometry once instead of once per placement', () => {
		const control = source('SearchField.svelte');
		// One height, one corner, and both read from the same declaration.
		expect(control.match(/--search-control-height:\s*36px/g)).toHaveLength(1);
		expect(control.match(/(?<![\w-])height:\s*\d+px/g) ?? []).toEqual([]);
		expect(control).toContain('height: var(--search-control-height)');
		expect(control).toContain('border-radius: var(--radius-surface)');
		// One submit glyph: the magnifier is the control, in the bar, on the page
		// and in the phone's entry link.
		expect(control).not.toContain('arrow_forward');
	});

	it('navigates through the one URL builder', () => {
		const { bar, page } = callSites();
		for (const [placement, text] of Object.entries({ bar, page })) {
			expect(text, placement).toContain('searchHref');
			// No second encoder: `searchHref` trims and percent-encodes.
			expect(text, placement).not.toContain('/search?q=');
		}
	});

	it('never puts a field inside the panel, so an entry cannot open a fieldless surface', () => {
		// The invariant from the style guide: a search entry is never an icon
		// that opens a surface without a field. The panel is a results surface,
		// and the field it opens from stays where the person left it.
		for (const name of ['SearchPanel.svelte', 'GroupedSearchResults.svelte', 'OperatorPanel.svelte']) {
			expect(source(name), name).not.toMatch(/<input\b|<textarea\b|contenteditable/);
		}
	});
});

/**
 * Dismissing the panel.
 *
 * Reported: "I click away the search popup, but the cursor is still inside the
 * bar and ... it is retriggering the popup." A `close()` that only set
 * `open = false` left the caret where it was, so the next keystroke walked back
 * into the panel and the search could only be left by completing it. The rules
 * below are the ones that keep that from coming back; the rendered half of the
 * proof is a real-pointer run against the dev server (a Node-only runner cannot
 * click), so this block pins the mechanism, not the pixels.
 */
describe('the search panel can be clicked away', () => {
	const box = source('SearchBox.svelte');

	it('releases the caret when a dismissal closes it', () => {
		// `close(true)` is the dismissal: it latches and hands the focus back.
		expect(box).toMatch(/function close\(dismiss = false\)/);
		expect(box).toMatch(/dismissed = true;\s*\n\s*inputEl\?\.blur\(\);/);
	});

	it('keeps the caret for a close that navigates instead of dismissing', () => {
		// Enter opens the results page (`submit`) and must not blur first; a
		// route change closes the panel without pulling focus out of a click.
		expect(box).toMatch(/function submit\(\)[\s\S]{0,220}?\n\t\tclose\(\);/);
		expect(box).not.toMatch(/function submit\(\)[\s\S]{0,220}?close\(true\)/);
		expect(box).toMatch(/afterNavigate\(/);
	});

	it('listens for the press in the capture phase, where a target cannot swallow it', () => {
		expect(box).toContain("addEventListener('pointerdown', onPointerDown, { capture: true })");
		expect(box).not.toMatch(/addEventListener\('pointerdown', onPointerDown\)/);
	});

	it('counts the panel itself as part of the surface, not as the outside', () => {
		// The panel is `position: fixed`: a containment test that only knows the
		// field's wrapper dismisses a press on the very results it opened.
		expect(box).toMatch(/path\.includes\(wrapperEl\)/);
		expect(box).toMatch(/path\.includes\(panelEl\)/);
		expect(source('SearchPanel.svelte')).toMatch(/bind:this=\{rootEl\}/);
	});

	it('does not treat a focus it produced as intent to re-open', () => {
		// Both entry points consult the latch: the focus handler and the input
		// handler (typing straight after a click-away must not resurrect it).
		expect(box).toMatch(/onfocus=\{onFieldFocus\}/);
		expect(box).toMatch(/oninput=\{onFieldInput\}/);
		expect(box).toMatch(/function onFieldFocus[\s\S]{0,320}?if \(dismissed\)/);
		expect(box).toMatch(/function onFieldInput[\s\S]{0,200}?if \(dismissed\) return;/);
	});

	it('still closes on Escape and still opens the results page on Enter', () => {
		expect(box).toMatch(/event\.key !== 'Escape'/);
		expect(box).toMatch(/else close\(true\);/);
		expect(box).toContain('onsubmit={() => (ready ? submit() : openPanel())}');
	});
});
