/**
 * The `/search` page's URL query, as data.
 *
 * These are the parts that regress without anyone noticing: a prefill that
 * loses a `#`, a submit that navigates to a URL the page then reads
 * differently, or focus stolen on the way back to a result.
 */
import { describe, expect, it } from 'vitest';
import { focusesOnArrival, readSearchQuery, searchHref, searchPrefillHref } from './urlQuery';

function params(search: string): URLSearchParams {
	return new URLSearchParams(search);
}

describe('readSearchQuery', () => {
	it('is empty when the URL carries no query', () => {
		expect(readSearchQuery(params(''))).toBe('');
	});

	it('reads the decoded value', () => {
		expect(readSearchQuery(params('q=sunrise%20over%20the%20bay'))).toBe('sunrise over the bay');
		expect(readSearchQuery(params('q=%23darkroom'))).toBe('#darkroom');
	});

	it('treats a blank or padded query as no query', () => {
		expect(readSearchQuery(params('q='))).toBe('');
		expect(readSearchQuery(params('q=%20%20'))).toBe('');
		expect(readSearchQuery(params('q=%20cats%20'))).toBe('cats');
	});

	it('ignores the other params', () => {
		expect(readSearchQuery(params('kind=post&q=cats&page=2'))).toBe('cats');
	});
});

describe('searchHref', () => {
	it('encodes a query a person typed', () => {
		expect(searchHref('sunrise over the bay')).toBe('/search?q=sunrise%20over%20the%20bay');
	});

	it('keeps punctuation from escaping the query param', () => {
		expect(searchHref('a&b=c#d')).toBe('/search?q=a%26b%3Dc%23d');
		expect(readSearchQuery(new URL(searchHref('a&b=c#d'), 'http://x').searchParams)).toBe('a&b=c#d');
	});

	it('trimmed input and read-back round-trip', () => {
		for (const query of ['cats', '#darkroom', 'from:@tomas', 'sunrise  over', 'ümlaut']) {
			const href = searchHref(query);
			expect(readSearchQuery(new URL(href, 'http://x').searchParams)).toBe(query);
		}
	});

	it('drops the previous scope and page: a new query is a new search', () => {
		// The page builds its own `kind`/`page` links; a submission never
		// inherits them, which is why this builds a fresh URL rather than
		// editing the current one.
		expect(searchHref('cats')).not.toContain('kind=');
		expect(searchHref('cats')).not.toContain('page=');
	});

	it('sends an empty or blank query to the bare page', () => {
		expect(searchHref('')).toBe('/search');
		expect(searchHref('   ')).toBe('/search');
	});
});

describe('searchPrefillHref', () => {
	it('keeps the trailing space a bare-sigil prefill ends with', () => {
		// Places opens search with `!place ` so the caret sits where the place
		// name goes; trimming it would glue the next keystroke to the sigil.
		expect(searchPrefillHref('!place ')).toBe('/search?q=!place%20');
	});

	it('sends an empty prefill to the bare page, which takes the focus', () => {
		expect(searchPrefillHref('')).toBe('/search');
		expect(focusesOnArrival(new URL(searchPrefillHref(''), 'http://x').searchParams)).toBe(true);
	});

	it('encodes a prefill the page reads back unchanged', () => {
		const href = searchPrefillHref('!place Café & Bar');
		expect(readSearchQuery(new URL(href, 'http://x').searchParams)).toBe('!place Café & Bar');
	});
});

describe('focusesOnArrival', () => {
	it('focuses the bare page, which is what the magnifier links to', () => {
		expect(focusesOnArrival(params(''))).toBe(true);
		expect(focusesOnArrival(params('q='))).toBe(true);
	});

	it('leaves a result alone, so Back does not raise the keyboard over it', () => {
		expect(focusesOnArrival(params('q=cats'))).toBe(false);
		expect(focusesOnArrival(params('q=cats&kind=post&page=2'))).toBe(false);
	});
});
