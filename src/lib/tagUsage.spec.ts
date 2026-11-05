/**
 * Tag usage counts (issue #163).
 *
 * The bug was a type lie: Mastodon sends `history[].uses` as a string, the
 * `Entity.Tag` type says number, and every read site summed `NaN`s into `0`.
 * The repair lives at the API boundary (`getTrendingTags` / `getTagDetail`),
 * so the cases below are the ones a live server produced: string counts, real
 * zeroes, no history at all, and one junk day.
 *
 * The second block reads the three call sites, because the rendering half is
 * a rule the Node-only runner cannot render: no count when the server reported
 * no history, and no re-deriving the sum from raw `Entity.History`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Entity } from 'megalodon';
import {
	normalizeTag,
	normalizeTags,
	tagHistoryDays,
	tagHistoryTotal,
	toCount,
	type TagHistoryDay
} from './tagUsage';

/** A tag exactly as Mastodon serialises it: every count a string. */
function wireTag(history: Array<[string, string, string]>): Entity.Tag {
	return {
		name: 'uspol',
		url: 'https://example.social/tags/uspol',
		// megalodon's type claims numbers; the wire sends strings. Cast the same
		// way the untyped JSON does.
		history: history.map(([day, uses, accounts]) => ({ day, uses, accounts })) as unknown as
			Entity.History[]
	};
}

/** #uspol, 2026-11-05: `GET /api/v1/trends?limit=20`, seven days, 143 uses. */
const USPOL: Array<[string, string, string]> = [
	['1762300800', '12', '10'],
	['1762387200', '84', '61'],
	['1762473600', '22', '18'],
	['1762560000', '5', '4'],
	['1762646400', '7', '6'],
	['1762732800', '4', '3'],
	['1762819200', '9', '8']
];

describe('normalizeTag', () => {
	it('coerces Mastodon’s string counts to numbers', () => {
		const tag = normalizeTag(wireTag(USPOL));
		expect(tag.history.map((day) => day.uses)).toEqual([12, 84, 22, 5, 7, 4, 9]);
		expect(tag.history.map((day) => day.accounts)).toEqual([10, 61, 18, 4, 6, 3, 8]);
		expect(tag.history.every((day) => typeof day.uses === 'number')).toBe(true);
	});

	it('keeps the tag itself untouched, and never mutates its argument', () => {
		const wire = wireTag(USPOL);
		const tag = normalizeTag(wire);
		expect(tag.name).toBe('uspol');
		expect(tag.url).toBe(wire.url);
		expect((wire.history[0].uses as unknown) as string).toBe('12');
	});

	it('turns an unparseable count into 0 instead of poisoning the sum', () => {
		const tag = normalizeTag(wireTag([
			['1762300800', '12', '10'],
			['1762387200', 'lots', '61'],
			['1762473600', '3', '2']
		]));
		expect(tag.history.map((day) => day.uses)).toEqual([12, 0, 3]);
		expect(tagHistoryTotal(tag)).toBe(15);
	});

	it('copes with a tag that has no history field at all', () => {
		const bare = { name: 'quiet', url: 'https://example.social/tags/quiet' } as Entity.Tag;
		expect(normalizeTag(bare).history).toEqual([]);
	});

	it('handles a whole page', () => {
		const tags = normalizeTags([wireTag(USPOL), wireTag([['1762300800', '1', '1']])]);
		expect(tags.map((tag) => tagHistoryTotal(tag))).toEqual([143, 1]);
	});
});

describe('tagHistoryTotal', () => {
	it('sums the seven-day window (the number the rail and the header print)', () => {
		expect(tagHistoryTotal(normalizeTag(wireTag(USPOL)))).toBe(143);
	});

	it('is null when the server reported no history: "no usage" is not "0 uses"', () => {
		// GTS and Pixelfed answer trends with `history: []` (learnings/servers.md).
		expect(tagHistoryTotal(normalizeTag(wireTag([])))).toBeNull();
		expect(tagHistoryTotal(null)).toBeNull();
		expect(tagHistoryTotal(undefined)).toBeNull();
	});

	it('is 0 for a real all-zero window, which must stay visible', () => {
		const tag = normalizeTag(wireTag([
			['1762300800', '0', '0'],
			['1762387200', '0', '0']
		]));
		expect(tagHistoryTotal(tag)).toBe(0);
	});
});

describe('tagHistoryDays', () => {
	it('sorts oldest-first for the sparkline, wherever the server started', () => {
		const newestFirst = normalizeTag(wireTag([...USPOL].reverse())).history;
		expect(tagHistoryDays({ history: newestFirst }).map((day) => day.uses)).toEqual([
			12, 84, 22, 5, 7, 4, 9
		]);
	});

	it('does not mutate the history it is handed', () => {
		const tag = normalizeTag(wireTag([...USPOL].reverse()));
		const before = tag.history.map((day: TagHistoryDay) => day.day);
		tagHistoryDays(tag);
		expect(tag.history.map((day) => day.day)).toEqual(before);
	});
});

describe('toCount', () => {
	it('passes numbers through and parses numeric strings', () => {
		expect(toCount(84)).toBe(84);
		expect(toCount('84')).toBe(84);
		expect(toCount('0')).toBe(0);
	});

	it('never yields NaN', () => {
		for (const junk of [undefined, null, '', 'n/a', {}, [], Number.NaN, Infinity]) {
			expect(toCount(junk), String(junk)).toBe(0);
		}
	});
});

/** Read a file under `src/`, for the rules that can only be read, not rendered. */
function source(relative: string): string {
	return readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
}

describe('the read sites print what the boundary gives them', () => {
	const surfaces = {
		'explore/tags/+page.svelte': source('routes/explore/tags/+page.svelte'),
		'tags/[tag]/+page.svelte': source('routes/tags/[tag]/+page.svelte')
	};

	it('never re-derive the total from raw Entity.History', () => {
		// The `Number.isFinite(h.uses)` guard is the shape of the bug: it reads
		// true for nothing Mastodon sends, and it hides the type lie at the read
		// site instead of repairing it at the boundary.
		for (const [name, text] of Object.entries(surfaces)) {
			expect(text, name).not.toMatch(/Number\.isFinite\(h\.uses\)/);
			expect(text, name).not.toMatch(/history\.reduce\(/);
		}
	});

	it('gate the count on the nullable total, so no history prints no count', () => {
		for (const [name, text] of Object.entries(surfaces)) {
			expect(text, name).toContain('tagHistoryTotal');
			// `{count}` is only meaningful inside a `!== null` branch.
			expect(text, name).toContain('tags_uses');
			expect(text, name).toMatch(/!== null/);
		}
		// The rail: a tag with no history renders neither a count nor a dash.
		expect(surfaces['explore/tags/+page.svelte']).toMatch(
			/\{#if total !== null\}[\s\S]*?tags_uses[\s\S]*?\{\/if\}/
		);
	});

	it('describe the number as a seven-day window, not a lifetime total', () => {
		const en = source('lib/i18n/messages/en.ts');
		expect(en).toMatch(/explore_tags_uses: '[^']*7 days/);
	});
});
