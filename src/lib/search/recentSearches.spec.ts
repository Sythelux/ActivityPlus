/**
 * Recent searches: pure list rules, no store, no DOM.
 */
import { describe, expect, it } from 'vitest';
import { addRecentSearch, MAX_RECENT_SEARCHES } from './recentSearches';

describe('addRecentSearch', () => {
	it('puts the newest first', () => {
		expect(addRecentSearch(['cats'], 'dogs')).toEqual(['dogs', 'cats']);
	});

	it('moves a repeated query to the front instead of duplicating it', () => {
		expect(addRecentSearch(['dogs', 'cats'], 'cats')).toEqual(['cats', 'dogs']);
	});

	it('ignores case and surrounding whitespace when de-duplicating', () => {
		expect(addRecentSearch(['Cats'], '  cats ')).toEqual(['cats']);
	});

	it('ignores an empty query', () => {
		expect(addRecentSearch(['cats'], '   ')).toEqual(['cats']);
	});

	it('caps the list', () => {
		const list = Array.from({ length: MAX_RECENT_SEARCHES }, (_, index) => `q${index}`);
		const next = addRecentSearch(list, 'new');
		expect(next).toHaveLength(MAX_RECENT_SEARCHES);
		expect(next[0]).toBe('new');
	});
});
