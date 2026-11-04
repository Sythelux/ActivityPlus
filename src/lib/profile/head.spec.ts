/**
 * Profile `<head>` rules.
 *
 * A profile is one document at two URLs: `/accounts/<acct>` and its `/about`
 * alias. Both must carry exactly one `<title>` and one `rel="canonical"`, and
 * the canonical must be the base, not the alias.
 *
 * `vitest.config.ts` runs Node without jsdom and without the SvelteKit plugin,
 * so no component can be rendered here. The values are checked on the pure
 * helpers, and the "exactly one tag" rules on the source, the same approach
 * `src/lib/styles/search-surfaces.spec.ts` takes. Keep it narrow: this guards
 * the profile route tree, it is not a general head linter.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APP_NAME } from '$lib/constants';
import { profileCanonicalPath, profileCanonicalUrl, profileTabTitle } from './head';

function source(path: string): string {
	return readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
}

function count(haystack: string, needle: string): number {
	return haystack.split(needle).length - 1;
}

const PROFILE = 'routes/accounts/[acct]';
const PANE = 'lib/components/ProfileAboutPane.svelte';

describe('profileTabTitle', () => {
	it('names the tab, the person and the app, in that order', () => {
		expect(profileTabTitle('Ada Lovelace', 'About')).toBe(`About, Ada Lovelace, ${APP_NAME}`);
	});

	it('drops the name while the account is still loading, instead of leaving an empty slot', () => {
		for (const name of [undefined, null, '', '   ']) {
			expect(profileTabTitle(name, 'About'), String(name)).toBe(`About, ${APP_NAME}`);
		}
	});
});

describe('profileCanonicalPath', () => {
	it('points at the base profile, which is the URL every avatar and name links to', () => {
		expect(profileCanonicalPath('Gargron')).toBe('/accounts/Gargron');
	});

	it('drops a leading @, since handles are stored without one', () => {
		expect(profileCanonicalPath('@Gargron')).toBe('/accounts/Gargron');
	});

	it('encodes a remote handle the same way the profile links do', () => {
		expect(profileCanonicalPath('user@example.social')).toBe('/accounts/user%40example.social');
	});
});

describe('profileCanonicalUrl', () => {
	it('makes the canonical absolute, because a relative one is ignored', () => {
		expect(profileCanonicalUrl('https://plus.example', 'Gargron')).toBe(
			'https://plus.example/accounts/Gargron'
		);
	});

	it('does not double the slash when the origin carries a trailing one', () => {
		expect(profileCanonicalUrl('https://plus.example/', 'Gargron')).toBe(
			'https://plus.example/accounts/Gargron'
		);
	});
});

describe('profile head tags', () => {
	it('sets no title in the profile layout, so the tab page is the only owner', () => {
		expect(count(source(`${PROFILE}/+layout.svelte`), '<title')).toBe(0);
	});

	it('sets exactly one title in the About pane', () => {
		expect(count(source(PANE), '<title')).toBe(1);
	});

	it('sets exactly one canonical link, built from the account handle', () => {
		const pane = source(PANE);
		expect(count(pane, 'rel="canonical"')).toBe(1);
		// Built from `account.acct`, never from the current path: the alias must
		// canonicalise to the base, not to itself.
		expect(pane).toContain('profileCanonicalUrl(page.url.origin, account.acct)');
		expect(pane).not.toContain('page.url.pathname');
	});

	it('serves the base and the /about alias from that same pane', () => {
		for (const page of ['+page.svelte', 'about/+page.svelte']) {
			expect(source(`routes/accounts/[acct]/${page}`), page).toContain('ProfileAboutPane');
		}
	});

	it('gives every other profile tab exactly one title of its own', () => {
		for (const tab of ['posts', 'photos', 'videos', 'followers', 'following']) {
			expect(count(source(`${PROFILE}/${tab}/+page.svelte`), '<title'), tab).toBe(1);
		}
	});
});
