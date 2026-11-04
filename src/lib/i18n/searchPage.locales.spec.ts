/**
 * The search page's one Menubar tab exists in every shipped locale.
 *
 * `/search` and `/search/operators` used to fall through to the home tab set
 * with nothing lit; they now own a single "Search" tab. A tab that names the
 * page is navigation, so it is copy and not a substrate: English standing in
 * for a Japanese reader makes the bar lie about where they are. The page's own
 * `<h1>` is the same string, hidden once the bar says it.
 */
import { describe, expect, it } from 'vitest';
import { translate } from './index';
import { I18nTags } from './tags';
import { messages } from './messages';
import { SUPPORTED_LOCALES } from './locales';

describe('search page strings', () => {
	it('resolves in every shipped locale', () => {
		const key = I18nTags.search.page_title;
		const missing = SUPPORTED_LOCALES.filter((locale) => !messages[locale][key]);
		expect(missing).toEqual([]);
	});

	it('is translated rather than English standing in', () => {
		const english = translate('en', I18nTags.search.page_title);
		expect(english).toBe('Search');
		const fallingBack = SUPPORTED_LOCALES.filter(
			(locale) => locale !== 'en' && translate(locale, I18nTags.search.page_title) === english
		);
		expect(fallingBack).toEqual([]);
	});
});
