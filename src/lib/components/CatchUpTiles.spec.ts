import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (n: string) => readFileSync(`src/lib/components/${n}.svelte`, 'utf8');
const view = read('CatchUpView');
const card = read('CatchUpListCard');
const across = read('CatchUpAcrossTile');

describe('catch-up tiles (structural)', () => {
	it('moves the window control into the list card, one component, scope card keeps it for other scopes', () => {
		expect(card).toContain('<CatchUpWindowControl');
		expect(view.match(/<CatchUpWindowControl/g)).toHaveLength(1);
		expect(view).toMatch(/\{#if !isList\}\s*<CatchUpWindowControl/);
	});
	it('announces each face with name and count, and never clips the overflow silently', () => {
		expect(card).toContain('face_label');
		expect(card).toContain('people_more');
		expect(card).toContain('aria-expanded');
	});
	it('has no bell: a control that can never become available is cut, not greyed', () => {
		expect(card).not.toMatch(/bell_|notifications_off|aria-disabled/);
	});
	it('takes the flat icon button for the gear and the close, never the circle', () => {
		expect(card).toContain('icon-flat');
		expect(across).toContain('icon-flat');
		for (const src of [card, across, read('CatchUpTrendingTile'), view]) expect(src).not.toMatch(/circle-btn|list-btn/);
	});
	it('shows a tag once, with its count, in the Explore tag row style', () => {
		const trending = read('CatchUpTrendingTile');
		expect(trending).not.toContain('>tag</span>');
		expect(trending).toContain('trending_count');
	});
	it('uses tokens only', () => {
		for (const src of [card, across, read('CatchUpTrendingTile')]) expect(src).not.toMatch(/:\s*#[0-9a-fA-F]{3,8}\b/);
	});
});

describe('catch-up design rules (the style guide wins over the comp)', () => {
	const names = ['CatchUpView', 'CatchUpControls', 'CatchUpWindowControl', 'CatchUpListCard', 'CatchUpTrendingTile', 'CatchUpAcrossTile', 'CatchUpEnd', 'CatchUpRoute'];
	it('has no uppercase, tracked small caps or pill radius', () => {
		for (const n of names) {
			const src = read(n);
			expect(src, n).not.toMatch(/text-transform\s*:\s*uppercase/);
			expect(src, n).not.toMatch(/letter-spacing/);
			expect(src, n).not.toMatch(/border-radius:\s*(9\d*px|50px|9999px)/);
			expect(src, n).not.toMatch(/<main/);
		}
	});
	it('draws no hand-rolled card chrome: surfaces take .card-surface', () => {
		for (const n of names) expect(read(n), n).not.toMatch(/box-shadow:\s*0 1px 2px/);
		expect(view).toMatch(/class="top card-surface"/);
	});
	it('Done is the one button box, secondary fill', () => {
		expect(view).toMatch(/class="secondary-action"[^>]*onclick=\{done\}/);
		expect(view).not.toMatch(/^\s*\.done\s*\{/m);
	});
	it('the window control is an inline-tab strip, not a segmented box', () => {
		const w = read('CatchUpWindowControl');
		const css = w.slice(w.indexOf('<style>'));
		expect(css).toContain('border-bottom: 3px solid transparent');
		expect(css).not.toMatch(/overflow:\s*hidden/);
		expect(css).not.toMatch(/border-left/);
	});
	it('the post rail is a top Cap rule, never a left Flag rule', () => {
		const card = read('StatusCard');
		const rail = card.slice(card.indexOf("/* The catch-up rail is"));
		const block = rail.slice(0, rail.indexOf('.status-card.navigable'));
		expect(block).toMatch(/border-top-width:\s*3px/);
		expect(block).not.toMatch(/border-left/);
	});
	it('sort and group are SelectMenus, not button walls', () => {
		const c = read('CatchUpControls');
		expect(c).toContain('<SelectMenu');
		expect(c).not.toMatch(/class="opt/);
	});
	it('a card section heading is the 700 section role', () => {
		for (const n of ['CatchUpListCard', 'CatchUpTrendingTile', 'CatchUpAcrossTile']) expect(read(n), n).toMatch(/font-size: var\(--type-section-size\);\s*font-weight: 700/);
	});
});
