import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const tile = readFileSync('src/lib/components/WrappedTile.svelte', 'utf8');
const waterfall = readFileSync('src/lib/components/TimelineWaterfall.svelte', 'utf8');
const settings = readFileSync('src/lib/components/settings/TimelineSettings.svelte', 'utf8');

describe('wrapped tile (structural)', () => {
	it('closes with the flat icon button, never the circle', () => {
		expect(tile).toContain('icon-flat');
		expect(tile).not.toMatch(/circle-btn|list-btn/);
	});
	it('uses tokens only', () => {
		expect(tile).not.toMatch(/:\s*#[0-9a-fA-F]{3,8}\b/);
		expect(tile).not.toMatch(/rgba?\(/);
	});
	it('has no uppercase, tracked small caps or pill radius', () => {
		expect(tile).not.toMatch(/text-transform\s*:\s*uppercase/);
		expect(tile).not.toMatch(/letter-spacing/);
		expect(tile).not.toMatch(/border-radius:\s*(9\d*px|50px|9999px|50%)/);
	});
	it('is a card surface and a packer tile with a 700 section heading', () => {
		expect(tile).toMatch(/class="tile masonry-item card-surface"/);
		expect(tile).toMatch(/font-size: var\(--type-section-size\);\s*font-weight: 700/);
	});
	it('has three faces and renders nothing for ineligible or no season', () => {
		expect(tile).toContain("face === 'eligible'");
		expect(tile).toContain("face === 'generating'");
		expect(tile).toContain('href="/wrapped"');
		expect(tile).toMatch(/\{#if visible && year !== null\}/);
		expect(tile).not.toContain("'ineligible'");
	});
	it('only ever builds in the season year', () => {
		expect(tile).toContain('generate(year, year)');
	});
	it('is rendered by the timeline for Following only', () => {
		expect(waterfall).toMatch(/\{#if kind === 'home' && isAuthenticated\}\s*<WrappedTile \/>/);
		expect(waterfall.match(/<WrappedTile/g)).toHaveLength(1);
	});
	it('has a restore control in Timeline settings', () => {
		expect(settings).toContain('timeline.wrapped_tile');
		expect(settings).toContain('restoreWrapped');
	});
});
