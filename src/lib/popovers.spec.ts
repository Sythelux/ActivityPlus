/**
 * Popovers must never be clipped or covered by an ancestor (the profile cover
 * is `overflow: hidden`, status cards are 3D stacking contexts, the masonry
 * tiles are absolutely placed). The one mechanism is `$lib/anchored`: the
 * overlay is portalled to <body> and pinned to its trigger. These specs read
 * the sources, since the runner is Node-only.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('popovers use the shared anchored mechanism', () => {
	it.each([
		['Popover', './components/Popover.svelte', /use:portal=/],
		['ListPicker', './components/ListPicker.svelte', /use:anchored=/],
		['SelectMenu', './components/SelectMenu.svelte', /use:anchored=/],
		['StatusCard menu', './components/StatusCard.svelte', /use:anchored=/]
	])('%s portals its overlay', (_name, path, pattern) => {
		const source = read(path);
		expect(source).toMatch(pattern);
		expect(source).toContain("$lib/anchored");
	});

	it('Popover hands every consumer the portal (no consumer opts out)', () => {
		expect(read('./components/Popover.svelte')).toMatch(/anchored, anchorTrigger/);
	});

	it('the list picker menu is not positioned inside the cover band', () => {
		const picker = read('./components/ListPicker.svelte');
		// The menu element carries the action; its CSS is only the pre-measure fallback.
		expect(picker).toMatch(/class="picker-menu"[\s\S]*?use:anchored=\{\{[\s\S]*?placement: 'overlay-left'/);
		// The hazard this guards: the picker is mounted in an overflow:hidden cover.
		const layout = read('../routes/accounts/[acct]/+layout.svelte');
		expect(layout).toMatch(/\.profile-cover \{[^}]*overflow: hidden/);
		expect(layout).toMatch(/<ListPicker /);
	});

	it('outside-click handlers account for the portalled node', () => {
		expect(read('./components/ListPicker.svelte')).toMatch(/path\.includes\(menuEl\)/);
		expect(read('./components/SelectMenu.svelte')).toMatch(/path\.includes\(menuEl\)/);
	});

	it('restores focus and aria-controls', () => {
		const popover = read('./components/Popover.svelte');
		expect(popover).toContain("setAttribute('aria-controls'");
		expect(popover).toContain('anchorTrigger(el).focus()');
		expect(read('./components/ListPicker.svelte')).toContain('btnEl?.focus()');
	});
});
