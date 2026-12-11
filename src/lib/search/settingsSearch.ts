/**
 * Settings structure and search metadata.
 *
 * The Settings page is a category list with a detail pane. This module is the
 * single source for that structure: the categories (in nav order), the groups
 * inside each category, and every row with its search data:
 *
 *   { id, group, label, help?, keywords? }
 *
 * The page translates the tags for the current locale and folds them into one
 * haystack per row (label + help + keywords + group title/words + category
 * title/words). A query that matches a category or group name therefore keeps
 * every row in it (the documented `Push` -> *Notifications* behaviour).
 *
 * Everything here is pure (no stores, no Svelte), so the mapping is covered
 * by `settingsSearch.spec.ts`.
 *
 * Keywords are translated per locale; searching across locales is out of
 * scope.
 */
import { NotificationTypes } from '$lib/constants';
import { I18nTags } from '$lib/i18n/tags';
import { matchesQuery, searchHaystack, tokenizeForSearch } from './liveFilter';

export type SettingsCategoryId =
	| 'account'
	| 'posting'
	| 'appearance'
	| 'timeline'
	| 'notifications'
	| 'lists'
	| 'services'
	| 'about';

/** Where a group's settings are stored; shown as a label on the group. */
export type SettingsScope = 'server' | 'browser';

export interface SettingsCategoryDef {
	id: SettingsCategoryId;
	titleTag: string;
	/** One line under the title, rendered by the pane header. */
	subTag: string;
	/** Extra search words that should keep the whole category. */
	keywordsTag: string;
}

export interface SettingsGroupDef {
	id: string;
	category: SettingsCategoryId;
	titleTag: string;
	keywordsTag?: string;
	scope?: SettingsScope;
}

export interface SettingsRowDef {
	id: string;
	group: string;
	labelTag: string;
	helpTag?: string;
	keywordsTag?: string;
}

/**
 * Whether the Settings page renders the theme choice. It lives here, next to
 * the row metadata, so the search index and the template can never disagree:
 * a row that cannot render is not indexed, and vice versa.
 */
export const SHOW_THEME_PICKER = true;

/** Categories in nav order. */
export const SETTINGS_CATEGORIES: readonly SettingsCategoryDef[] = [
	{
		id: 'account',
		titleTag: I18nTags.settings.cat_account,
		subTag: I18nTags.settings.cat_account_sub,
		keywordsTag: I18nTags.settings.search_cat_account
	},
	{
		id: 'posting',
		titleTag: I18nTags.settings.cat_posting,
		subTag: I18nTags.settings.cat_posting_sub,
		keywordsTag: I18nTags.settings.search_cat_posting
	},
	{
		id: 'appearance',
		titleTag: I18nTags.settings.appearance,
		subTag: I18nTags.settings.cat_appearance_sub,
		keywordsTag: I18nTags.settings.search_section_appearance
	},
	{
		id: 'timeline',
		titleTag: I18nTags.settings.timeline,
		subTag: I18nTags.settings.cat_timeline_sub,
		keywordsTag: I18nTags.settings.search_section_timeline
	},
	{
		id: 'notifications',
		titleTag: I18nTags.settings.section_notifications,
		subTag: I18nTags.settings.cat_notifications_sub,
		keywordsTag: I18nTags.settings.search_section_notifications
	},
	{
		id: 'lists',
		titleTag: I18nTags.settings.cat_lists,
		subTag: I18nTags.settings.cat_lists_sub,
		keywordsTag: I18nTags.settings.search_cat_lists
	},
	{
		id: 'services',
		titleTag: I18nTags.settings.cat_services,
		subTag: I18nTags.settings.cat_services_sub,
		keywordsTag: I18nTags.settings.search_section_providers
	},
	{
		id: 'about',
		titleTag: I18nTags.settings.cat_about,
		subTag: I18nTags.settings.cat_about_sub,
		keywordsTag: I18nTags.settings.search_cat_about
	}
];

export const DEFAULT_SETTINGS_CATEGORY: SettingsCategoryId = 'account';

export function isSettingsCategory(value: string): value is SettingsCategoryId {
	return SETTINGS_CATEGORIES.some((category) => category.id === value);
}

export function settingsCategoryHref(id: SettingsCategoryId): string {
	return `/settings/${id}`;
}

export const SETTINGS_GROUPS: readonly SettingsGroupDef[] = [
	{ id: 'account.identity', category: 'account', titleTag: I18nTags.settings.group_identity, scope: 'server' },
	{
		id: 'account.profile',
		category: 'account',
		titleTag: I18nTags.settings.account_edit_profile,
		scope: 'server'
	},
	{
		id: 'account.link',
		category: 'account',
		titleTag: I18nTags.settings.account_link,
		scope: 'server'
	},
	{
		id: 'posting.posting',
		category: 'posting',
		titleTag: I18nTags.settings.group_posting,
		scope: 'server'
	},
	{
		id: 'posting.followers',
		category: 'posting',
		titleTag: I18nTags.settings.group_followers,
		scope: 'server'
	},
	{
		id: 'appearance.display',
		category: 'appearance',
		titleTag: I18nTags.settings.group_display,
		scope: 'browser'
	},
	{
		id: 'timeline.layout',
		category: 'timeline',
		titleTag: I18nTags.settings.group_layout,
		scope: 'browser'
	},
	{
		id: 'timeline.catch_up',
		category: 'timeline',
		titleTag: I18nTags.settings.group_catch_up,
		scope: 'browser'
	},
	{
		id: 'notifications.desktop',
		category: 'notifications',
		titleTag: I18nTags.settings.desktop_alerts,
		scope: 'browser'
	},
	{
		id: 'notifications.types',
		category: 'notifications',
		titleTag: I18nTags.settings.receive_notifications,
		scope: 'browser'
	},
	{
		id: 'lists.lists',
		category: 'lists',
		titleTag: I18nTags.settings.section_lists,
		keywordsTag: I18nTags.settings.search_section_lists,
		scope: 'server'
	},
	{
		id: 'lists.hashtags',
		category: 'lists',
		titleTag: I18nTags.settings.featured_tags,
		keywordsTag: I18nTags.settings.search_section_hashtags,
		scope: 'server'
	},
	{
		id: 'lists.muted',
		category: 'lists',
		titleTag: I18nTags.settings.muted,
		keywordsTag: I18nTags.settings.search_section_muted,
		scope: 'browser'
	},
	{
		id: 'services.groups',
		category: 'services',
		titleTag: I18nTags.settings.group_providers,
		scope: 'browser'
	},
	{
		id: 'services.video',
		category: 'services',
		titleTag: I18nTags.settings.video_providers,
		scope: 'browser'
	},
	{
		id: 'services.streams',
		category: 'services',
		titleTag: I18nTags.settings.stream_links,
		scope: 'browser'
	},
	{
		id: 'services.events',
		category: 'services',
		titleTag: I18nTags.settings.event_providers,
		scope: 'browser'
	},
	{
		id: 'services.maps',
		category: 'services',
		titleTag: I18nTags.settings.group_maps,
		scope: 'browser'
	},
	{
		id: 'services.identity',
		category: 'services',
		titleTag: I18nTags.settings.identity_providers,
		scope: 'browser'
	},
	{ id: 'about.app', category: 'about', titleTag: I18nTags.settings.about_group }
];

/** One notification type row in the Notifications table. */
export interface NotificationTypeDef {
	type: NotificationTypes;
	tag: string;
	/** Extra search words for the row. */
	keywordsTag?: string;
	/** Matching server push alert, when the server supports one. */
	push?: 'mention' | 'reblog' | 'favourite' | 'follow' | 'poll';
}

/** A subheading in the Notifications table. */
export interface NotificationGroupDef {
	id: string;
	titleTag: string;
	keywordsTag?: string;
	items: NotificationTypeDef[];
}

/** The 9 notification types under 4 subheadings, in table order. */
export const NOTIFICATION_GROUPS: readonly NotificationGroupDef[] = [
	{
		id: 'posts',
		titleTag: I18nTags.settings.notif_group_posts,
		keywordsTag: I18nTags.settings.search_kw_notif_posts,
		items: [
			{
				type: NotificationTypes.MENTION,
				tag: I18nTags.settings.notif_type_mention,
				keywordsTag: I18nTags.settings.search_kw_notif_mention,
				push: 'mention'
			},
			{
				type: NotificationTypes.STATUS,
				tag: I18nTags.settings.notif_type_status,
				keywordsTag: I18nTags.settings.search_kw_notif_status
			},
			{
				type: NotificationTypes.REBLOG,
				tag: I18nTags.settings.notif_type_reblog,
				keywordsTag: I18nTags.settings.search_kw_notif_reblog,
				push: 'reblog'
			},
			{
				type: NotificationTypes.FAVOURITE,
				tag: I18nTags.settings.notif_type_favourite,
				keywordsTag: I18nTags.settings.search_kw_notif_favourite,
				push: 'favourite'
			}
		]
	},
	{
		id: 'people',
		titleTag: I18nTags.settings.notif_group_people,
		keywordsTag: I18nTags.settings.search_kw_notif_people,
		items: [
			{
				type: NotificationTypes.FOLLOW,
				tag: I18nTags.settings.notif_type_follow,
				keywordsTag: I18nTags.settings.search_kw_notif_follow,
				push: 'follow'
			},
			{
				type: NotificationTypes.FOLLOW_REQUEST,
				tag: I18nTags.settings.notif_type_follow_request,
				keywordsTag: I18nTags.settings.search_kw_notif_follow_request
			}
		]
	},
	{
		id: 'polls',
		titleTag: I18nTags.settings.notif_group_polls,
		keywordsTag: I18nTags.settings.search_kw_notif_polls,
		items: [
			{
				type: NotificationTypes.POLL,
				tag: I18nTags.settings.notif_type_poll,
				keywordsTag: I18nTags.settings.search_kw_notif_poll,
				push: 'poll'
			}
		]
	},
	{
		id: 'account',
		titleTag: I18nTags.settings.notif_group_account,
		keywordsTag: I18nTags.settings.search_kw_notif_account,
		items: [
			{
				type: NotificationTypes.UPDATE,
				tag: I18nTags.settings.notif_type_update,
				keywordsTag: I18nTags.settings.search_kw_notif_update
			},
			{
				type: NotificationTypes.MOVE,
				tag: I18nTags.settings.notif_type_move,
				keywordsTag: I18nTags.settings.search_kw_notif_move
			}
		]
	}
];

/** Stable row id for a notification type. */
export function notificationRowId(type: string): string {
	return `notifications.type.${type}`;
}

export const SETTINGS_ROWS: readonly SettingsRowDef[] = [
	// Account. One row per tile: the identity block, the profile link and the
	// account link each get their own card on the right.
	{
		id: 'account.identity',
		group: 'account.identity',
		labelTag: I18nTags.settings.group_identity,
		keywordsTag: I18nTags.settings.search_kw_account
	},
	{
		id: 'account.profile',
		group: 'account.profile',
		labelTag: I18nTags.settings.account_edit_profile,
		helpTag: I18nTags.settings.account_edit_profile_hint,
		keywordsTag: I18nTags.settings.search_kw_profile_edit
	},
	{
		id: 'account.link',
		group: 'account.link',
		labelTag: I18nTags.settings.account_link,
		helpTag: I18nTags.settings.account_link_hint,
		keywordsTag: I18nTags.settings.search_kw_account
	},
	// Posting and privacy
	{
		id: 'posting.default_visibility',
		group: 'posting.posting',
		labelTag: I18nTags.settings.default_visibility,
		helpTag: I18nTags.settings.default_visibility_hint,
		keywordsTag: I18nTags.settings.search_kw_visibility
	},
	{
		id: 'posting.sensitive_default',
		group: 'posting.posting',
		labelTag: I18nTags.settings.sensitive_default,
		helpTag: I18nTags.settings.sensitive_default_hint,
		keywordsTag: I18nTags.settings.search_kw_sensitive
	},
	{
		id: 'posting.manually_approve',
		group: 'posting.followers',
		labelTag: I18nTags.settings.manually_approve,
		helpTag: I18nTags.settings.manually_approve_hint,
		keywordsTag: I18nTags.settings.search_kw_approve
	},
	{
		id: 'posting.show_collections',
		group: 'posting.followers',
		labelTag: I18nTags.settings.show_collections,
		helpTag: I18nTags.settings.show_collections_hint,
		keywordsTag: I18nTags.settings.search_kw_collections
	},
	{
		id: 'posting.discoverable',
		group: 'posting.followers',
		labelTag: I18nTags.settings.discoverable,
		helpTag: I18nTags.settings.discoverable_hint,
		keywordsTag: I18nTags.settings.search_kw_discover
	},
	{
		id: 'posting.indexable',
		group: 'posting.followers',
		labelTag: I18nTags.settings.indexable,
		helpTag: I18nTags.settings.indexable_hint,
		keywordsTag: I18nTags.settings.search_kw_index
	},
	// Appearance
	{
		id: 'appearance.language',
		group: 'appearance.display',
		labelTag: I18nTags.settings.choose_language,
		helpTag: I18nTags.settings.language_sub,
		keywordsTag: I18nTags.settings.search_kw_language
	},
	// Only indexed while the theme choice actually renders, so a query that
	// matches only its keyword cannot surface an empty group.
	...(SHOW_THEME_PICKER
		? [
				{
					id: 'appearance.theme',
					group: 'appearance.display',
					labelTag: I18nTags.settings.theme_label,
					keywordsTag: I18nTags.settings.search_kw_theme
				} satisfies SettingsRowDef
			]
		: []),
	{
		id: 'appearance.reduce_motion',
		group: 'appearance.display',
		labelTag: I18nTags.settings.reduce_motion,
		helpTag: I18nTags.settings.reduce_motion_hint,
		keywordsTag: I18nTags.settings.search_kw_motion
	},
	// Timeline
	{
		id: 'timeline.layout',
		group: 'timeline.layout',
		labelTag: I18nTags.settings.layout_label,
		helpTag: I18nTags.settings.layout_multi_hint,
		keywordsTag: I18nTags.settings.search_kw_multiline
	},
	{
		id: 'timeline.maximum_columns',
		group: 'timeline.layout',
		labelTag: I18nTags.settings.maximum_columns,
		helpTag: I18nTags.settings.maximum_columns_hint,
		keywordsTag: I18nTags.settings.search_kw_columns
	},
	{
		id: 'timeline.catch_up_middle',
		group: 'timeline.catch_up',
		labelTag: I18nTags.settings.catch_up_middle,
		helpTag: I18nTags.settings.catch_up_middle_hint,
		keywordsTag: I18nTags.settings.search_kw_catch_up
	},
	{
		id: 'timeline.catch_up_across',
		group: 'timeline.catch_up',
		labelTag: I18nTags.settings.catch_up_across,
		helpTag: I18nTags.settings.catch_up_across_hint,
		keywordsTag: I18nTags.settings.search_kw_catch_up_tile
	},
	{
		id: 'timeline.wrapped_tile',
		group: 'timeline.catch_up',
		labelTag: I18nTags.settings.wrapped_tile,
		helpTag: I18nTags.settings.wrapped_tile_hint,
		keywordsTag: I18nTags.settings.search_kw_wrapped_tile
	},
	// Notifications
	{
		id: 'notifications.desktop',
		group: 'notifications.desktop',
		labelTag: I18nTags.settings.desktop_alerts,
		helpTag: I18nTags.settings.desktop_notifications_hint,
		keywordsTag: I18nTags.settings.search_kw_push
	},
	...NOTIFICATION_GROUPS.flatMap((group) =>
		group.items.map(
			(item): SettingsRowDef => ({
				id: notificationRowId(item.type),
				group: 'notifications.types',
				labelTag: item.tag,
				// The subheading's title travels with each item, so a
				// subheading match keeps all its rows.
				helpTag: group.titleTag,
				keywordsTag: item.keywordsTag
			})
		)
	),
	// Lists, tags and filters
	{
		id: 'lists.manage',
		group: 'lists.lists',
		labelTag: I18nTags.settings.manage_lists,
		helpTag: I18nTags.settings.lists_sub,
		keywordsTag: I18nTags.settings.search_kw_lists
	},
	{
		id: 'lists.featured',
		group: 'lists.hashtags',
		labelTag: I18nTags.settings.featured_tags,
		helpTag: I18nTags.settings.featured_tags_hint,
		keywordsTag: I18nTags.settings.search_kw_hashtags
	},
	{
		id: 'lists.muted',
		group: 'lists.muted',
		labelTag: I18nTags.settings.muted_manage,
		helpTag: I18nTags.settings.muted_sub,
		keywordsTag: I18nTags.settings.search_kw_muted_users
	},
	// Advanced: Services
	{
		id: 'services.groups',
		group: 'services.groups',
		labelTag: I18nTags.settings.group_providers,
		helpTag: I18nTags.settings.group_providers_sub,
		keywordsTag: I18nTags.settings.search_kw_group_providers
	},
	{
		id: 'services.video',
		group: 'services.video',
		labelTag: I18nTags.settings.video_providers,
		helpTag: I18nTags.settings.video_providers_sub,
		keywordsTag: I18nTags.settings.search_kw_video_providers
	},
	{
		id: 'services.streams',
		group: 'services.streams',
		labelTag: I18nTags.settings.stream_links,
		helpTag: I18nTags.settings.stream_links_sub,
		keywordsTag: I18nTags.settings.search_kw_streams
	},
	{
		id: 'services.events',
		group: 'services.events',
		labelTag: I18nTags.settings.event_providers,
		helpTag: I18nTags.settings.event_providers_sub,
		keywordsTag: I18nTags.settings.search_kw_event_providers
	},
	{
		id: 'services.maps_search',
		group: 'services.maps',
		labelTag: I18nTags.settings.maps_search_provider,
		helpTag: I18nTags.settings.maps_search_provider_sub,
		keywordsTag: I18nTags.settings.search_kw_maps
	},
	{
		id: 'services.maps_tiles',
		group: 'services.maps',
		labelTag: I18nTags.settings.maps_tile_template,
		helpTag: I18nTags.settings.maps_tile_template_sub,
		keywordsTag: I18nTags.settings.search_kw_maps
	},
	{
		id: 'services.maps_home',
		group: 'services.maps',
		labelTag: I18nTags.settings.maps_home_area,
		helpTag: I18nTags.settings.maps_home_area_sub,
		keywordsTag: I18nTags.settings.search_kw_maps
	},
	{
		id: 'services.identity',
		group: 'services.identity',
		labelTag: I18nTags.settings.identity_providers,
		helpTag: I18nTags.settings.identity_providers_sub,
		keywordsTag: I18nTags.settings.search_kw_identity
	},
	// About
	{
		id: 'about.version',
		group: 'about.app',
		labelTag: I18nTags.settings.about_version_label,
		keywordsTag: I18nTags.settings.search_kw_about
	}
];

const GROUP_BY_ID = new Map(SETTINGS_GROUPS.map((group) => [group.id, group]));
const CATEGORY_BY_ID = new Map(SETTINGS_CATEGORIES.map((category) => [category.id, category]));

export function settingsGroup(id: string): SettingsGroupDef | undefined {
	return GROUP_BY_ID.get(id);
}

const ROW_BY_ID = new Map(SETTINGS_ROWS.map((row) => [row.id, row]));

export function settingsRow(id: string): SettingsRowDef | undefined {
	return ROW_BY_ID.get(id);
}

export function settingsCategory(id: SettingsCategoryId): SettingsCategoryDef {
	const category = CATEGORY_BY_ID.get(id);
	if (!category) throw new Error(`Unknown settings category "${id}"`);
	return category;
}

/** The category a row lives in. */
export function categoryOfRow(row: SettingsRowDef): SettingsCategoryId {
	const group = GROUP_BY_ID.get(row.group);
	if (!group) throw new Error(`Unknown settings group "${row.group}" for row "${row.id}"`);
	return group.category;
}

/** Row ids of one group, in declaration order. */
export function rowIdsOfGroup(groupId: string): string[] {
	return SETTINGS_ROWS.filter((row) => row.group === groupId).map((row) => row.id);
}

/**
 * Build the search haystack per row id for one locale. `translate` maps an
 * i18n tag to its string (the page passes `$t`).
 */
export function buildSettingsSearchIndex(translate: (tag: string) => string): Map<string, string> {
	const categoryText = new Map<SettingsCategoryId, string>();
	for (const category of SETTINGS_CATEGORIES) {
		categoryText.set(
			category.id,
			searchHaystack(translate(category.titleTag), translate(category.keywordsTag))
		);
	}
	const index = new Map<string, string>();
	for (const row of SETTINGS_ROWS) {
		const group = GROUP_BY_ID.get(row.group);
		index.set(
			row.id,
			searchHaystack(
				translate(row.labelTag),
				row.helpTag ? translate(row.helpTag) : undefined,
				row.keywordsTag ? translate(row.keywordsTag) : undefined,
				group ? translate(group.titleTag) : undefined,
				group?.keywordsTag ? translate(group.keywordsTag) : undefined,
				group ? categoryText.get(group.category) : undefined
			)
		);
	}
	// Notification subheading words (e.g. "push") are folded into each item.
	for (const group of NOTIFICATION_GROUPS) {
		if (!group.keywordsTag) continue;
		for (const item of group.items) {
			const id = notificationRowId(item.type);
			index.set(id, searchHaystack(index.get(id), translate(group.keywordsTag)));
		}
	}
	return index;
}

/** Whether a query has at least one searchable token. */
export function isSettingsQueryActive(query: string): boolean {
	return tokenizeForSearch(query).length > 0;
}

/** Matching row ids, or `null` when the query is inactive ("show all"). */
export function matchSettingsRows(index: Map<string, string>, query: string): Set<string> | null {
	if (!isSettingsQueryActive(query)) return null;
	const visible = new Set<string>();
	for (const [id, haystack] of index) {
		if (matchesQuery(haystack, query)) visible.add(id);
	}
	return visible;
}

/** Categories with at least one matching row, in nav order. */
export function categoriesWithMatches(visible: Set<string>): SettingsCategoryId[] {
	const hit = new Set<SettingsCategoryId>();
	for (const row of SETTINGS_ROWS) {
		if (visible.has(row.id)) hit.add(categoryOfRow(row));
	}
	return SETTINGS_CATEGORIES.map((category) => category.id).filter((id) => hit.has(id));
}
