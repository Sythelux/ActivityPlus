import { describe, expect, it } from 'vitest';
import {
	DEFAULT_NOTIFICATION_FILTER,
	NOTIFICATION_FILTERS,
	notificationFilterDef,
	notificationFilterHref,
	notificationFilterMatches,
	notificationFilterOf
} from './notificationFilters';
import { NotificationTypes } from '$lib/constants';

describe('notificationFilterHref / notificationFilterOf', () => {
	it('keeps the default tab on the bare route', () => {
		expect(notificationFilterHref('all')).toBe('/notifications');
		expect(notificationFilterOf(null)).toBe(DEFAULT_NOTIFICATION_FILTER);
		expect(notificationFilterOf('')).toBe(DEFAULT_NOTIFICATION_FILTER);
	});

	it('round-trips every filter through its href', () => {
		for (const filter of NOTIFICATION_FILTERS) {
			expect(notificationFilterOf(filter.param), filter.id).toBe(filter.id);
		}
	});

	it('falls back to All for an unknown or hand-edited value', () => {
		expect(notificationFilterOf('boosts')).toBe('all');
		expect(notificationFilterOf('mentions ')).toBe('all');
	});

	it('uses one query param per verb', () => {
		expect(notificationFilterHref('mentions')).toBe('/notifications?filter=mentions');
		expect(notificationFilterHref('faved')).toBe('/notifications?filter=faved');
		expect(notificationFilterHref('boosted')).toBe('/notifications?filter=boosted');
	});
});

describe('notificationFilterMatches', () => {
	it('lets All keep every type the policy allowed', () => {
		for (const type of Object.values(NotificationTypes)) {
			expect(notificationFilterMatches('all', type), type).toBe(true);
		}
	});

	it('narrows each verb to its own type', () => {
		expect(notificationFilterMatches('mentions', NotificationTypes.MENTION)).toBe(true);
		expect(notificationFilterMatches('mentions', NotificationTypes.FAVOURITE)).toBe(false);
		expect(notificationFilterMatches('faved', NotificationTypes.FAVOURITE)).toBe(true);
		expect(notificationFilterMatches('faved', NotificationTypes.REBLOG)).toBe(false);
		expect(notificationFilterMatches('boosted', NotificationTypes.REBLOG)).toBe(true);
		expect(notificationFilterMatches('boosted', NotificationTypes.MENTION)).toBe(false);
	});

	it('does not leak follows, poll results or account moves into a verb tab', () => {
		for (const filter of ['mentions', 'faved', 'boosted'] as const) {
			for (const type of [NotificationTypes.FOLLOW, NotificationTypes.POLL, NotificationTypes.MOVE]) {
				expect(notificationFilterMatches(filter, type), `${filter}/${type}`).toBe(false);
			}
		}
	});
});

describe('NOTIFICATION_FILTERS', () => {
	it('is in Menubar order and has a unique label tag per tab', () => {
		expect(NOTIFICATION_FILTERS.map((filter) => filter.id)).toEqual([
			'all',
			'mentions',
			'faved',
			'boosted'
		]);
		const tags = NOTIFICATION_FILTERS.map((filter) => filter.labelTag);
		expect(new Set(tags).size).toBe(tags.length);
	});

	it('has an icon for every empty state', () => {
		for (const filter of NOTIFICATION_FILTERS) {
			expect(filter.emptyIcon, filter.id).not.toBe('');
		}
	});

	it('throws on an id that is not a filter', () => {
		expect(() => notificationFilterDef('nope' as never)).toThrow();
	});
});
