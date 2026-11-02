/**
 * Notification filters: the four Menubar tabs above
 * `/notifications`.
 *
 * One page, one request. The tabs are query params on the same route
 * (`/notifications?filter=mentions`), and the page narrows the list it already
 * fetched instead of asking the server again, so switching tabs costs nothing
 * on the wire and the in-app notification policy stays the single source of
 * what may appear at all.
 *
 * Pure (no stores, no Svelte) so the shell, the page and the spec can share it.
 */
import { NotificationTypes } from '$lib/constants';
import { I18nTags } from '$lib/i18n/tags';

export type NotificationFilterId = 'all' | 'mentions' | 'faved' | 'boosted';

export interface NotificationFilterDef {
	id: NotificationFilterId;
	/** I18n tag for the tab label. */
	labelTag: string;
	/** `?filter=` value; `null` for the default tab, which keeps the plain path. */
	param: string | null;
	/**
	 * Types this tab keeps, or `null` for "everything the policy allows".
	 * `reblog` is the boost type on every backend the app talks to; there is no
	 * separate GoToSocial spelling already handled elsewhere.
	 */
	types: readonly string[] | null;
	/** Material Symbols icon for the filter's empty state. */
	emptyIcon: string;
}

/** Tab order: the unfiltered feed first, then the three classic verbs. */
export const NOTIFICATION_FILTERS: readonly NotificationFilterDef[] = [
	{
		id: 'all',
		labelTag: I18nTags.notifications.filter_all,
		param: null,
		types: null,
		emptyIcon: 'notifications_none'
	},
	{
		id: 'mentions',
		labelTag: I18nTags.notifications.filter_mentions,
		param: 'mentions',
		types: [NotificationTypes.MENTION],
		emptyIcon: 'alternate_email'
	},
	{
		id: 'faved',
		labelTag: I18nTags.notifications.filter_faved,
		param: 'faved',
		types: [NotificationTypes.FAVOURITE],
		emptyIcon: 'star'
	},
	{
		id: 'boosted',
		labelTag: I18nTags.notifications.filter_boosted,
		param: 'boosted',
		types: [NotificationTypes.REBLOG],
		emptyIcon: 'repeat'
	}
];

/** The tab with no `?filter=` value. */
export const DEFAULT_NOTIFICATION_FILTER: NotificationFilterId = 'all';

export function notificationFilterDef(id: NotificationFilterId): NotificationFilterDef {
	const def = NOTIFICATION_FILTERS.find((filter) => filter.id === id);
	if (!def) throw new Error(`Unknown notification filter "${id}"`);
	return def;
}

/**
 * The href a tab links to. `All` is the route itself, so the canonical
 * notifications URL never carries a redundant `?filter=all`.
 */
export function notificationFilterHref(id: NotificationFilterId): string {
	const { param } = notificationFilterDef(id);
	return param ? `/notifications?filter=${param}` : '/notifications';
}

/**
 * The filter a `?filter=` value means. Unknown, missing and empty values all
 * fall back to `All`: a hand-edited or stale URL still shows the full list
 * rather than an empty page under a tab that cannot be selected.
 */
export function notificationFilterOf(param: string | null | undefined): NotificationFilterId {
	if (!param) return DEFAULT_NOTIFICATION_FILTER;
	const match = NOTIFICATION_FILTERS.find((filter) => filter.param === param);
	return match ? match.id : DEFAULT_NOTIFICATION_FILTER;
}

/** Whether a notification of `type` belongs to `filter`'s tab. */
export function notificationFilterMatches(filter: NotificationFilterId, type: string): boolean {
	const { types } = notificationFilterDef(filter);
	return types === null || types.includes(type);
}
