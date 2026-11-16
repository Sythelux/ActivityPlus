import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TAGS_BASE, cleanTag, tagFromFragment, tagFromParam, tagHref } from './tagLinks';

describe('tagHref', () => {
	it('builds the nested explore route', () => {
		expect(tagHref('fursuit')).toBe('/explore/tags/fursuit');
		expect(TAGS_BASE).toBe('/explore/tags');
	});

	it('drops a leading # instead of encoding it', () => {
		expect(tagHref('#fursuit')).toBe('/explore/tags/fursuit');
		expect(tagHref('##x')).toBe('/explore/tags/x');
	});

	it('encodes characters that would break the path', () => {
		expect(tagHref('a/b')).toBe('/explore/tags/a%2Fb');
		expect(tagHref('what?now')).toBe('/explore/tags/what%3Fnow');
		expect(tagHref('100%')).toBe('/explore/tags/100%25');
		expect(tagHref('Ünï cödé')).toBe(`/explore/tags/${encodeURIComponent('Ünï cödé')}`);
	});

	it('falls back to the rail index for an empty name', () => {
		expect(tagHref('')).toBe('/explore/tags');
		expect(tagHref('#')).toBe('/explore/tags');
	});
});

describe('the URL round-trip', () => {
	/** What SvelteKit does with a path segment: decode it into `params.tag`. */
	const param = (href: string) => decodeURIComponent(href.slice(TAGS_BASE.length + 1));

	it('returns the same tag the link was built from', () => {
		for (const name of ['fursuit', 'a/b', 'what?now', '100%', 'Ünï cödé', 'C#', 'a&b=c', 'x y']) {
			expect(tagFromParam(param(tagHref(name))), name).toBe(name);
		}
	});

	it('tolerates a leading # in the param', () => {
		expect(tagFromParam('#fursuit')).toBe('fursuit');
		expect(cleanTag('  #fursuit ')).toBe('fursuit');
	});

	it('reads no selection from an empty or missing param', () => {
		for (const junk of [undefined, null, '', '#', '  ']) {
			expect(tagFromParam(junk), String(junk)).toBeNull();
		}
	});
});

describe('one surface', () => {
	const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

	it('retired the /tags route and its one-tab Menubar set', () => {
		expect(() => read('routes/tags/[tag]/+page.svelte')).toThrow();
		const layout = read('routes/+layout.svelte');
		expect(layout).not.toContain('isTagPage');
		expect(layout).not.toContain('tagPageTabs');
	});

	it('builds no hashtag path by hand outside the helper', () => {
		// Every source file, not a list: catch-up's trending tile linked the
		// retired `/tags/` route because it was not on the old list.
		const files = (readdirSync('src', { recursive: true }) as string[])
			.filter((f) => /\.(svelte|ts)$/.test(f) && !/\.spec\.ts$/.test(f))
			.filter((f) => !f.endsWith(join('lib', 'tagLinks.ts')));
		expect(files.length).toBeGreaterThan(50);
		for (const file of files) {
			const text = read(file);
			expect(text, file).not.toMatch(/[`'"]\/tags\//);
			expect(text, file).not.toMatch(/\/explore\/tags\/\$\{/);
		}
	});

	it('keeps the rail mounted in a layout and selects by link, one mechanism', () => {
		const layout = read('routes/explore/tags/+layout.svelte');
		expect(layout).toContain('getTrendingTags');
		expect(layout).toContain('tagHref(');
		expect(layout).not.toContain('getTagTimeline');
		const detail = read('routes/explore/tags/[tag]/+page.svelte');
		expect(detail).toContain('tagFromParam(page.params.tag)');
		expect(detail).not.toContain('getTrendingTags');
		expect(detail).toMatch(/class="related-pill" href=\{tagHref\(/);
	});
});

describe('tagFromFragment', () => {
	it('reads the tag a #fragment carries', () => {
		expect(tagFromFragment('#fursuit')).toBe('fursuit');
		expect(tagFromFragment('#%C3%BCber')).toBe('über');
	});
	it('is null for no or an empty fragment', () => {
		expect(tagFromFragment('')).toBeNull();
		expect(tagFromFragment('#')).toBeNull();
		expect(tagFromFragment(null)).toBeNull();
	});
	it('keeps a malformed escape as typed', () => {
		expect(tagFromFragment('#100%')).toBe('100%');
	});
	it('round-trips into the tag route', () => {
		expect(tagHref(tagFromFragment('#fursuit')!)).toBe('/explore/tags/fursuit');
	});
});
