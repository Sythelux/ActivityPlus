import { describe, expect, it } from 'vitest';
import { isHomePath, matchesPath, WAFFLE_ONLY_AREAS, waffleAreaFor } from './navigation';

describe('isHomePath', () => {
	it('treats every home timeline tab as home', () => {
		for (const path of ['/', '/local', '/public', '/lists']) {
			expect(isHomePath(path), path).toBe(true);
		}
	});

	it('keeps list pages, including encoding, on the home tab set', () => {
		expect(isHomePath('/lists/42')).toBe(true);
		expect(isHomePath('/lists/abc%2Fdef')).toBe(true);
		expect(isHomePath('/lists/')).toBe(true);
	});

	it('accepts a trailing slash on the timeline routes', () => {
		expect(isHomePath('/local/')).toBe(true);
		expect(isHomePath('/public/')).toBe(true);
	});

	it('leaves the other destinations to their own tab sets', () => {
		for (const path of ['/explore', '/explore/tags', '/explore/tags/fursuit', '/groups', '/events', '/places', '/settings', '/accounts/a%40b']) {
			expect(isHomePath(path), path).toBe(false);
		}
	});

	it('does not match an unrelated prefix of a home route', () => {
		for (const path of ['/listing', '/locals', '/publicity', '/publics', '/lists-of-things']) {
			expect(isHomePath(path), path).toBe(false);
		}
	});
});

describe('matchesPath', () => {
	it('matches the base itself and its children', () => {
		expect(matchesPath('/groups', '/groups')).toBe(true);
		expect(matchesPath('/groups/suggested', '/groups')).toBe(true);
	});

	it('requires a segment boundary', () => {
		expect(matchesPath('/groupshow', '/groups')).toBe(false);
		expect(matchesPath('/', '/groups')).toBe(false);
	});
});

describe('waffleAreaFor', () => {
	it('finds the Waffle-only area for its own page and children', () => {
		expect(waffleAreaFor('/settings')?.base).toBe('/settings');
		expect(waffleAreaFor('/settings/account')?.base).toBe('/settings');
		expect(waffleAreaFor('/settings/muted')?.base).toBe('/settings');
		expect(waffleAreaFor('/notifications')?.base).toBe('/notifications');
		expect(waffleAreaFor('/gatherings/call')?.base).toBe('/gatherings');
		expect(waffleAreaFor('/places/12')?.base).toBe('/places');
		expect(waffleAreaFor('/admin')?.base).toBe('/admin');
	});

	it('leaves the five permanent destinations alone', () => {
		for (const path of ['/', '/local', '/public', '/lists/42', '/explore/tags', '/events', '/groups']) {
			expect(waffleAreaFor(path), path).toBeNull();
		}
	});

	it('never matches an unrelated prefix', () => {
		for (const path of ['/settingsplus', '/notification', '/place', '/administrate']) {
			expect(waffleAreaFor(path), path).toBeNull();
		}
	});

	it('describes every area with a label and an icon', () => {
		for (const area of WAFFLE_ONLY_AREAS) {
			expect(area.labelTag, area.base).not.toBe('');
			expect(area.icon, area.base).not.toBe('');
		}
		// `/notifications` must not also be claimed by a permanent destination.
		expect(new Set(WAFFLE_ONLY_AREAS.map((area) => area.base)).size).toBe(WAFFLE_ONLY_AREAS.length);
	});
});
