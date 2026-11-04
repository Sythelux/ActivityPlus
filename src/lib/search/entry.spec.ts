/**
 * The width rule behind the phone's search entry.
 *
 * Asserts the split itself, so a later "the field fits at 360 after all" cannot
 * pass review on CSS alone: either the number here changes, or the bar keeps
 * spending width on a field it does not have room for.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SEARCH_ENTRY_MAX_WIDTH, SEARCH_ENTRY_QUERY, searchEntryFor } from './entry';

describe('searchEntryFor', () => {
	it('sends every phone width to the page', () => {
		for (const width of [320, 360, 390, 414, 480]) {
			expect(searchEntryFor(width)).toBe('page');
		}
	});

	it('keeps the field in the bar from 481px up', () => {
		for (const width of [481, 482, 600, 800, 1440]) {
			expect(searchEntryFor(width)).toBe('field');
		}
	});

	it('switches exactly between 480 and 481', () => {
		expect(searchEntryFor(SEARCH_ENTRY_MAX_WIDTH)).toBe('page');
		expect(searchEntryFor(SEARCH_ENTRY_MAX_WIDTH + 1)).toBe('field');
	});
});

describe('SEARCH_ENTRY_QUERY', () => {
	// The components ask `matchMedia` with this string; the stylesheet answers the
	// same question from the same number. That agreement used to be asserted by
	// comparing the constant to its own literal, which would have passed with the
	// CSS at any width at all, this reads the stylesheet's media block instead,
	// so the two cannot drift apart without a failure.
	const fieldSource = readFileSync(new URL('../components/SearchField.svelte', import.meta.url), 'utf8');

	it('is the query the stylesheet asks, at the same width', () => {
		const widths = [...fieldSource.matchAll(/@media\s*\(max-width:\s*(\d+)px\)/g)].map((m) => Number(m[1]));
		expect(widths).toContain(SEARCH_ENTRY_MAX_WIDTH);
		expect(SEARCH_ENTRY_QUERY).toBe(`(max-width: ${SEARCH_ENTRY_MAX_WIDTH}px)`);
	});

	it('matches the block that actually drops the field on a phone', () => {
		// The phone rule is the one that hides the bar's input `.wrap`; a media
		// block that exists but hides something else would not be the same split.
		const phoneBlock = [...fieldSource.matchAll(/@media\s*\(max-width:\s*(\d+)px\)\s*\{([\s\S]*?)\n\t\}/g)].find(
			([, , body]) => body.includes('.control.bar .wrap')
		);
		expect(phoneBlock?.[1], 'a narrow block hiding .control.bar .wrap').toBe(
			String(SEARCH_ENTRY_MAX_WIDTH)
		);
	});
});
