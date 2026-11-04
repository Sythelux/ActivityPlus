/**
 * The muted-posts copy exists in every shipped locale.
 *
 * The muted view's honesty is the ticket's whole point: it has to say that the
 * list is partial. A statement like that is useless in a language the reader
 * does not read, so it follows the same rule and shape as `search.locales.spec.ts`:
 * every tag the surface renders must resolve in all six catalogs, and the
 * partiality statement must be actually translated rather than English
 * standing in.
 */
import { describe, expect, it } from 'vitest';
import { translate } from './index';
import { I18nTags } from './tags';
import { messages } from './messages';
import { SUPPORTED_LOCALES } from './locales';

/**
 * Every tag the muted view's honesty rests on, whatever namespace it is filed
 * under. The list covers the copy the muted view introduces or rewrites; the older
 * settings strings around it (headings, "Unmute", the id labels) are
 * pre-existing translation debt and stay out of this spec's scope.
 */
function mutedSurfaceTags(): string[] {
	return [
		I18nTags.settings.muted_sub,
		I18nTags.settings.muted_posts_partial,
		I18nTags.settings.no_muted_posts,
		I18nTags.settings.unmute_failed,
		// The category summary that counts what the view lists.
		I18nTags.settings.muted_summary_posts
	];
}

describe('muted-posts strings', () => {
	it('has no duplicate catalogue keys', () => {
		const tags = mutedSurfaceTags();
		expect(new Set(tags).size).toBe(tags.length);
	});

	it('resolves in every shipped locale', () => {
		const missing: string[] = [];
		for (const locale of SUPPORTED_LOCALES) {
			const catalog = messages[locale];
			for (const tag of mutedSurfaceTags()) {
				if (!catalog[tag]) missing.push(`${locale}:${tag}`);
			}
		}
		expect(missing).toEqual([]);
	});

	it('does not fall back to English for the partiality statement', () => {
		const key = I18nTags.settings.muted_posts_partial;
		const english = translate('en', key);
		expect(english).not.toBe(key);
		const fallingBack = SUPPORTED_LOCALES.filter(
			(locale) => locale !== 'en' && translate(locale, key) === english
		);
		expect(fallingBack).toEqual([]);
	});

	it('does not describe the muted list as complete', () => {
		// The empty state must not read as "nothing is muted"; it may only say
		// that nothing was muted from this app.
		const empty = translate('en', I18nTags.settings.no_muted_posts);
		const partial = translate('en', I18nTags.settings.muted_posts_partial);
		expect(empty.toLowerCase()).not.toContain('no muted posts');
		expect(partial.toLowerCase()).toContain('your server');
	});
});
