/**
 * Search metadata for the Settings page (issue #69).
 *
 * Every row declares its search data next to its definition, so a new setting
 * cannot silently miss the filter:
 *
 *   { id, section, label, help?, keywords? }
 *
 * The page translates the tags for the current locale and folds them into one
 * haystack per row (label + help + keywords + section title + section
 * keywords). A query that matches the section title/words matches every row in
 * it, so typing the section name keeps the whole section (the documented
 * `Push` → *Notifications* behaviour).
 *
 * Keywords are translated per locale; searching across locales is out of
 * scope.
 */
import { I18nTags } from '$lib/i18n/tags';

export type SettingsSectionId =
	| 'interact'
	| 'notifications'
	| 'lists'
	| 'profile'
	| 'hashtags'
	| 'photos'
	| 'accessibility'
	| 'appearance'
	| 'timeline'
	| 'providers'
	| 'muted'
	| 'account';

export interface SettingsSectionDef {
	id: SettingsSectionId;
	titleTag: string;
	/** Extra search words that should keep the whole section. */
	keywordsTag: string;
}

export interface SettingsRowDef {
	id: string;
	section: SettingsSectionId;
	labelTag: string;
	helpTag?: string;
	keywordsTag?: string;
}

/**
 * Whether the Settings page renders the theme picker. It lives here, next to
 * the row metadata, so the search index and the template can never disagree:
 * a row that cannot render is not indexed, and vice versa (issue #69).
 */
export const SHOW_THEME_PICKER = false;

export const SETTINGS_SECTIONS: readonly SettingsSectionDef[] = [
	{
		id: 'interact',
		titleTag: I18nTags.settings.section_interact,
		keywordsTag: I18nTags.settings.search_section_interact
	},
	{
		id: 'notifications',
		titleTag: I18nTags.settings.section_notifications,
		keywordsTag: I18nTags.settings.search_section_notifications
	},
	{
		id: 'lists',
		titleTag: I18nTags.settings.section_lists,
		keywordsTag: I18nTags.settings.search_section_lists
	},
	{
		id: 'profile',
		titleTag: I18nTags.settings.section_profile,
		keywordsTag: I18nTags.settings.search_section_profile
	},
	{
		id: 'hashtags',
		titleTag: I18nTags.settings.section_hashtags,
		keywordsTag: I18nTags.settings.search_section_hashtags
	},
	{
		id: 'photos',
		titleTag: I18nTags.settings.section_photos,
		keywordsTag: I18nTags.settings.search_section_photos
	},
	{
		id: 'accessibility',
		titleTag: I18nTags.settings.section_accessibility,
		keywordsTag: I18nTags.settings.search_section_accessibility
	},
	{
		id: 'appearance',
		titleTag: I18nTags.settings.appearance,
		keywordsTag: I18nTags.settings.search_section_appearance
	},
	{
		id: 'timeline',
		titleTag: I18nTags.settings.timeline,
		keywordsTag: I18nTags.settings.search_section_timeline
	},
	{
		id: 'providers',
		titleTag: I18nTags.settings.section_providers,
		keywordsTag: I18nTags.settings.search_section_providers
	},
	{
		id: 'muted',
		titleTag: I18nTags.settings.muted,
		keywordsTag: I18nTags.settings.search_section_muted
	},
	{
		id: 'account',
		titleTag: I18nTags.settings.account_link_title,
		keywordsTag: I18nTags.settings.search_section_account
	}
];

export const SETTINGS_ROWS: readonly SettingsRowDef[] = [
	{
		id: 'interact.default_visibility',
		section: 'interact',
		labelTag: I18nTags.settings.default_visibility,
		helpTag: I18nTags.settings.default_visibility_hint,
		keywordsTag: I18nTags.settings.search_kw_visibility
	},
	{
		id: 'interact.manually_approve',
		section: 'interact',
		labelTag: I18nTags.settings.manually_approve,
		helpTag: I18nTags.settings.manually_approve_hint,
		keywordsTag: I18nTags.settings.search_kw_approve
	},
	{
		id: 'notifications.desktop',
		section: 'notifications',
		labelTag: I18nTags.settings.desktop_notifications,
		helpTag: I18nTags.settings.desktop_notifications_hint,
		keywordsTag: I18nTags.settings.search_kw_push
	},
	{
		id: 'lists.manage',
		section: 'lists',
		labelTag: I18nTags.settings.manage_lists,
		keywordsTag: I18nTags.settings.search_kw_lists
	},
	{
		id: 'profile.show_collections',
		section: 'profile',
		labelTag: I18nTags.settings.show_collections,
		helpTag: I18nTags.settings.show_collections_hint,
		keywordsTag: I18nTags.settings.search_kw_collections
	},
	{
		id: 'profile.discoverable',
		section: 'profile',
		labelTag: I18nTags.settings.discoverable,
		helpTag: I18nTags.settings.discoverable_hint,
		keywordsTag: I18nTags.settings.search_kw_discover
	},
	{
		id: 'profile.indexable',
		section: 'profile',
		labelTag: I18nTags.settings.indexable,
		helpTag: I18nTags.settings.indexable_hint,
		keywordsTag: I18nTags.settings.search_kw_index
	},
	{
		id: 'hashtags.featured',
		section: 'hashtags',
		labelTag: I18nTags.settings.featured_tags,
		helpTag: I18nTags.settings.featured_tags_hint,
		keywordsTag: I18nTags.settings.search_kw_hashtags
	},
	{
		id: 'photos.sensitive_default',
		section: 'photos',
		labelTag: I18nTags.settings.sensitive_default,
		helpTag: I18nTags.settings.sensitive_default_hint,
		keywordsTag: I18nTags.settings.search_kw_sensitive
	},
	{
		id: 'photos.auto_backup',
		section: 'photos',
		labelTag: I18nTags.settings.auto_backup,
		helpTag: I18nTags.settings.auto_backup_hint,
		keywordsTag: I18nTags.settings.search_kw_backup
	},
	{
		id: 'accessibility.reduce_motion',
		section: 'accessibility',
		labelTag: I18nTags.settings.reduce_motion,
		helpTag: I18nTags.settings.reduce_motion_hint,
		keywordsTag: I18nTags.settings.search_kw_motion
	},
	// Only indexed while the theme picker actually renders, so a query that
	// matches only its keyword cannot surface an empty Appearance section
	// (issue #69). `search_section_appearance` still contains "theme", so
	// searching "theme" keeps the section via the language row.
	...(SHOW_THEME_PICKER
		? [
				{
					id: 'appearance.theme',
					section: 'appearance',
					labelTag: I18nTags.settings.theme_label,
					keywordsTag: I18nTags.settings.search_kw_theme
				} satisfies SettingsRowDef
			]
		: []),
	{
		id: 'appearance.language',
		section: 'appearance',
		labelTag: I18nTags.settings.choose_language,
		keywordsTag: I18nTags.settings.search_kw_language
	},
	{
		id: 'timeline.multi_line',
		section: 'timeline',
		labelTag: I18nTags.settings.multi_line_timeline,
		helpTag: I18nTags.settings.multi_line_timeline_hint,
		keywordsTag: I18nTags.settings.search_kw_multiline
	},
	{
		id: 'timeline.maximum_columns',
		section: 'timeline',
		labelTag: I18nTags.settings.maximum_columns,
		helpTag: I18nTags.settings.maximum_columns_hint,
		keywordsTag: I18nTags.settings.search_kw_columns
	},
	{
		id: 'providers.group',
		section: 'providers',
		labelTag: I18nTags.settings.group_providers,
		helpTag: I18nTags.settings.group_providers_sub,
		keywordsTag: I18nTags.settings.search_kw_group_providers
	},
	{
		id: 'providers.video',
		section: 'providers',
		labelTag: I18nTags.settings.video_providers,
		helpTag: I18nTags.settings.video_providers_sub,
		keywordsTag: I18nTags.settings.search_kw_video_providers
	},
	{
		id: 'providers.stream',
		section: 'providers',
		labelTag: I18nTags.settings.stream_links,
		helpTag: I18nTags.settings.stream_links_sub,
		keywordsTag: I18nTags.settings.search_kw_streams
	},
	{
		id: 'providers.identity',
		section: 'providers',
		labelTag: I18nTags.settings.identity_providers,
		helpTag: I18nTags.settings.identity_providers_sub,
		keywordsTag: I18nTags.settings.search_kw_identity
	},
	{
		id: 'providers.event',
		section: 'providers',
		labelTag: I18nTags.settings.event_providers,
		helpTag: I18nTags.settings.event_providers_sub,
		keywordsTag: I18nTags.settings.search_kw_event_providers
	},
	{
		id: 'providers.maps',
		section: 'providers',
		labelTag: I18nTags.settings.maps_search_provider,
		helpTag: I18nTags.settings.maps_search_provider_sub,
		keywordsTag: I18nTags.settings.search_kw_maps
	},
	{
		id: 'muted.users',
		section: 'muted',
		labelTag: I18nTags.settings.muted_users,
		keywordsTag: I18nTags.settings.search_kw_muted_users
	},
	{
		id: 'muted.posts',
		section: 'muted',
		labelTag: I18nTags.settings.muted_posts,
		keywordsTag: I18nTags.settings.search_kw_muted_posts
	},
	{
		id: 'account.link',
		section: 'account',
		labelTag: I18nTags.settings.account_link,
		helpTag: I18nTags.settings.account_link_hint,
		keywordsTag: I18nTags.settings.search_kw_account
	}
];
