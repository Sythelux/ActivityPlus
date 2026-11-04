/**
 * The status page's one Menubar tab exists in every shipped locale.
 *
 * `/statuses/<id>` used to fall through to the home tab set with nothing lit;
 * it now owns a single "Thread" tab, the Gatherings precedent. A tab that names
 * the page is navigation, so it is copy and not a substrate: English standing
 * in for a Japanese reader makes the bar lie about where they are.
 */
import { describe, expect, it } from 'vitest';
import { translate } from './index';
import { I18nTags } from './tags';
import { messages } from './messages';
import { SUPPORTED_LOCALES } from './locales';

describe('status page strings', () => {
	it('resolves in every shipped locale', () => {
		const key = I18nTags.statuses.thread;
		const missing = SUPPORTED_LOCALES.filter((locale) => !messages[locale][key]);
		expect(missing).toEqual([]);
	});

	it('is translated rather than English standing in', () => {
		const english = translate('en', I18nTags.statuses.thread);
		expect(english).toBe('Thread');
		const fallingBack = SUPPORTED_LOCALES.filter(
			(locale) => locale !== 'en' && translate(locale, I18nTags.statuses.thread) === english
		);
		// German keeps the loanword "Thread", which is the word a German reader
		// uses; it is not the English catalogue standing in.
		expect(fallingBack.filter((locale) => locale !== 'de')).toEqual([]);
	});
});
