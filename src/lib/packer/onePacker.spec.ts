/**
 * One packer: every tiled surface goes through MasonryGrid, which
 * applies `$lib/packer/plan`. Structural: Vitest runs in Node, so the sources
 * are what can be asserted.
 */
import { describe, expect, test } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../', import.meta.url).pathname;

function sources(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return sources(path);
		return /\.(svelte|ts)$/.test(name) && !name.endsWith('.spec.ts') ? [path] : [];
	});
}

describe('one packer', () => {
	const files = sources(root).map((path) => ({ path, text: readFileSync(path, 'utf8') }));

	test('nothing imports masonry-layout', () => {
		const offenders = files.filter((f) => /from 'masonry-layout'|import\('masonry-layout'\)/.test(f.text));
		expect(offenders.map((f) => f.path)).toEqual([]);
	});

	test('only the packer applies a placement plan', () => {
		const users = files.filter((f) => f.text.includes('planLayout(') && !f.path.endsWith('packer/plan.ts')).map((f) => f.path.slice(root.length));
		expect(users).toEqual(['lib/components/MasonryGrid.svelte']);
	});

	test('the timeline and both explore routes render into MasonryGrid', () => {
		for (const path of [
			'lib/components/TimelineWaterfall.svelte',
			'routes/explore/+page.svelte',
			'routes/explore/hot/+page.svelte'
		]) {
			const text = readFileSync(join(root, path), 'utf8');
			expect(text, path).toContain('<MasonryGrid');
			expect(text, path).not.toMatch(/waterfallColumnCount|waterfallCardWidth/);
		}
	});

	test('the timeline passes spans to the packer', () => {
		const text = readFileSync(join(root, 'lib/components/TimelineWaterfall.svelte'), 'utf8');
		expect(text).toContain('data-span={span}');
	});
});
