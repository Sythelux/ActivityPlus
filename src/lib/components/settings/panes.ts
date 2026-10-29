/**
 * Category id -> pane component. The `/settings/[category]` route
 * renders one of these; the cross-category search view renders the matching
 * ones under their category headings.
 */
import type { Component } from 'svelte';
import type { SettingsCategoryId } from '$lib/search/settingsSearch';
import AboutSettings from './AboutSettings.svelte';
import AccountSettings from './AccountSettings.svelte';
import AppearanceSettings from './AppearanceSettings.svelte';
import ListsSettings from './ListsSettings.svelte';
import NotificationSettings from './NotificationSettings.svelte';
import PostingSettings from './PostingSettings.svelte';
import ServicesSettings from './ServicesSettings.svelte';
import TimelineSettings from './TimelineSettings.svelte';

export const SETTINGS_PANES: Record<SettingsCategoryId, Component> = {
	account: AccountSettings,
	posting: PostingSettings,
	appearance: AppearanceSettings,
	timeline: TimelineSettings,
	notifications: NotificationSettings,
	lists: ListsSettings,
	services: ServicesSettings,
	about: AboutSettings
};
