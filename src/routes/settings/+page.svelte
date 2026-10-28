<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import {
		settings,
		isNotificationInAppEnabled,
		isNotificationDesktopEnabled,
		MAX_COLUMNS_AUTO,
		MAX_COLUMNS_MAX
	} from '$lib/stores/settings';
	import { adminConfig } from '$lib/stores/adminConfig';
	import { ownEntries } from '$lib/config';
	import { get } from 'svelte/store';
	import {
		getAccount,
		getCredentialAccount,
		updateAccountSettings,
		getFeaturedTags,
		createFeaturedTag,
		deleteFeaturedTag,
		getPushSubscription,
		updatePushAlerts,
		type AccountSettingsPatch,
		type CredentialAccount
	} from '$lib/api';
	import { sanitizeHtml } from '$lib/sanitize';
	import ThemePicker from '$lib/components/ThemePicker.svelte';
	import AudienceSelect from '$lib/components/AudienceSelect.svelte';
	import Notice from '$lib/components/Notice.svelte';
	import { searchPlaces } from '$lib/api/places';
	import { requestNotificationPermission } from '$lib/notifications';
	import { t, setLocale, locale } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { LOCALE_LABELS, SUPPORTED_LOCALES, type LocaleCode } from '$lib/i18n/locales';
	import { NotificationTypes } from '$lib/constants';
	import { matchesQuery, searchHaystack, tokenizeForSearch } from '$lib/search/liveFilter';
	import {
		SETTINGS_ROWS,
		SETTINGS_SECTIONS,
		SHOW_THEME_PICKER,
		type SettingsSectionId
	} from '$lib/search/settingsSearch';

	/**
	 * Settings page: rebuilt on the 2013 the old network settings page
	 * (docs/research/reference-2013-2013-settings.md).
	 *
	 * One scrolling card of bold sections with thin dividers. Privacy
	 * questions use one shared `AudienceSelect`; server-backed settings
	 * autosave (no Save button) and show a small floating toast; the
	 * notification types are collapsible groups with "In-app" / "Desktop"
	 * columns. The client-only settings (appearance, language, timeline,
	 * providers, muted) are kept in the same card so there is a single place
	 * to look.
	 */

	const isAuthenticated = $derived(Boolean($auth.accessToken));

	// --- Server account state ----------------------------------------------
	let account = $state<CredentialAccount | null>(null);
	let loading = $state(false);
	let loadError = $state<string | null>(null);
	let saveError = $state<string | null>(null);
	let featuredTags = $state<Entity.FeaturedTag[]>([]);
	let pushSub = $state<Entity.PushSubscription | null>(null);
	let newTag = $state('');

	const privacy = $derived((account?.source?.privacy as Entity.StatusVisibility) ?? 'public');
	const sensitiveDefault = $derived(Boolean(account?.source?.sensitive));
	const locked = $derived(Boolean(account?.locked));
	const discoverable = $derived(Boolean(account?.discoverable));
	// `indexable` defaults to true and `hide_collections` to false.
	const indexable = $derived(account?.indexable !== false);
	const showCollections = $derived(account?.hide_collections !== true);

	// --- Autosave toast -----------------------------------------------------
	let toast = $state<string | null>(null);
	let toastTimer: ReturnType<typeof setTimeout> | undefined;
	let permissionDenied = $state(false);

	function flashToast(key: string = I18nTags.settings.updated): void {
		toast = $t(key);
		saveError = null;
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => (toast = null), 3000);
	}

	async function saveAccount(patch: AccountSettingsPatch): Promise<void> {
		saveError = null;
		try {
			const updated = await updateAccountSettings(patch);
			// Keep the untyped fields the PATCH response omits.
			account = { ...account, ...updated } as CredentialAccount;
			auth.setCurrentUserAccount(updated);
			flashToast();
		} catch (err: unknown) {
			saveError = err instanceof Error ? err.message : $t(I18nTags.settings.save_failed);
			toast = null;
		}
	}

	$effect(() => {
		return () => clearTimeout(toastTimer);
	});

	// Load the account, featured tags and push subscription once signed in.
	$effect(() => {
		if (!browser || !isAuthenticated) return;
		let cancelled = false;
		loading = true;
		loadError = null;
		(async () => {
			try {
				const acc = await getCredentialAccount();
				if (cancelled) return;
				account = acc;
				auth.setCurrentUserAccount(acc);
			} catch (err: unknown) {
				if (cancelled) return;
				loadError = err instanceof Error ? err.message : $t(I18nTags.settings.loading);
			} finally {
				if (!cancelled) loading = false;
			}
		})();
		getFeaturedTags()
			.then((tags) => {
				if (!cancelled) featuredTags = tags;
			})
			.catch(() => {});
		getPushSubscription()
			.then((sub) => {
				if (!cancelled) pushSub = sub;
			})
			.catch(() => {});
		return () => {
			cancelled = true;
		};
	});

	// --- Server-backed handlers --------------------------------------------
	function onAudienceChange(next: Entity.StatusVisibility): void {
		void saveAccount({ privacy: next });
	}

	function toggleLocked(): void {
		void saveAccount({ locked: !locked });
	}

	function toggleSensitive(): void {
		void saveAccount({ sensitive: !sensitiveDefault });
	}

	function toggleDiscoverable(): void {
		void saveAccount({ discoverable: !discoverable });
	}

	function toggleIndexable(): void {
		void saveAccount({ indexable: !indexable });
	}

	function toggleShowCollections(): void {
		void saveAccount({ hideCollections: !showCollections });
	}

	async function addFeaturedTag(): Promise<void> {
		const name = newTag.trim().replace(/^#+/, '');
		if (!name) return;
		try {
			const tag = await createFeaturedTag(name);
			featuredTags = [...featuredTags, tag];
			newTag = '';
			flashToast();
		} catch (err: unknown) {
			saveError = err instanceof Error ? err.message : $t(I18nTags.settings.save_failed);
		}
	}

	async function removeFeaturedTag(id: string): Promise<void> {
		try {
			await deleteFeaturedTag(id);
			featuredTags = featuredTags.filter((tag) => tag.id !== id);
			flashToast();
		} catch (err: unknown) {
			saveError = err instanceof Error ? err.message : $t(I18nTags.settings.save_failed);
		}
	}

	// --- Notifications ------------------------------------------------------
	interface NotifItem {
		type: string;
		tag: string;
		/** Extra search words for the row (issue #69). */
		keywordsTag?: string;
		/** Matching server push alert, when the server supports one. */
		push?: keyof Entity.Alerts;
	}
	interface NotifGroup {
		id: string;
		titleTag: string;
		/** Search words that keep the whole group while filtering. */
		keywordsTag?: string;
		items: NotifItem[];
	}

	const NOTIF_GROUPS: NotifGroup[] = [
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

	async function toggleDesktopMaster(): Promise<void> {
		if ($settings.desktopNotifications) {
			settings.setDesktopNotifications(false);
			return;
		}
		const granted = await requestNotificationPermission();
		if (granted) {
			settings.setDesktopNotifications(true);
			permissionDenied = false;
		} else {
			permissionDenied = true;
		}
	}

	function toggleInApp(type: string): void {
		settings.setNotificationInApp(type, !isNotificationInAppEnabled($settings, type));
		flashToast();
	}

	/** Mirror the per-type desktop policy to the server push subscription, if any. */
	async function syncPushAlerts(): Promise<void> {
		if (!pushSub) return;
		const state = get(settings);
		const alerts: Entity.Alerts = {
			mention: isNotificationDesktopEnabled(state, NotificationTypes.MENTION),
			favourite: isNotificationDesktopEnabled(state, NotificationTypes.FAVOURITE),
			reblog: isNotificationDesktopEnabled(state, NotificationTypes.REBLOG),
			follow: isNotificationDesktopEnabled(state, NotificationTypes.FOLLOW),
			poll: isNotificationDesktopEnabled(state, NotificationTypes.POLL)
		};
		try {
			const updated = await updatePushAlerts(alerts);
			if (updated) pushSub = updated;
		} catch {
			// Best-effort: the local policy still applies while the app is open.
		}
	}

	function toggleDesktopType(type: string): void {
		settings.setNotificationDesktop(type, !isNotificationDesktopEnabled($settings, type));
		flashToast();
		void syncPushAlerts();
	}

	// --- Client-only settings (existing store) ------------------------------

	const multiLineMode = $derived($settings.multiLineMode);
	const maxColumns = $derived($settings.maximumNumberOfColumnsInMultiLineMode);
	const mutedUserIds = $derived($settings.mutedUserIds);
	const mutedStatusIds = $derived($settings.mutedStatusIds);
	const streamLinks = $derived($settings.streamLinks);
	const eventProviders = $derived($settings.eventProviders);

	// Scalar (not a list), so local state mirrors the store and persists on
	// blur rather than via the add/remove pattern the other providers use.
	let mapsSearchProvider = $state($settings.mapsSearchProvider);
	let mapsTileTemplate = $state($settings.mapsTileTemplate);
	function saveMapsSearchProvider(): void {
		settings.setMapsSearchProvider(mapsSearchProvider);
		mapsSearchProvider = get(settings).mapsSearchProvider;
	}
	function saveMapsTileTemplate(): void {
		settings.setMapsTileTemplate(mapsTileTemplate);
		mapsTileTemplate = get(settings).mapsTileTemplate;
	}

	// Home area: geocoded once on save (submit-only, per the Nominatim usage policy).
	let homeAreaQuery = $state($settings.mapsHomeArea?.name ?? '');
	let homeAreaError = $state<string | null>(null);
	async function saveHomeArea(): Promise<void> {
		homeAreaError = null;
		const query = homeAreaQuery.trim();
		if (!query) {
			settings.setMapsHomeArea(null);
			flashToast();
			return;
		}
		if (query === $settings.mapsHomeArea?.name || !$settings.mapsSearchProvider) return;
		const [hit] = await searchPlaces($settings.mapsSearchProvider, query, 1).catch(() => []);
		if (!hit) {
			homeAreaError = $t(I18nTags.settings.maps_home_area_not_found, { query });
			return;
		}
		const name = hit.locality ?? hit.name;
		settings.setMapsHomeArea({ name, latitude: hit.latitude, longitude: hit.longitude });
		homeAreaQuery = name;
		flashToast();
	}

	// Deployment-level (admin) entries, shown read-only.
	const adminGroupProviders = $derived($adminConfig.groupProviders);
	const adminVideoProviders = $derived($adminConfig.videoProviders);
	const adminIdentityProviders = $derived($adminConfig.identityProviders);
	// What the user can actually edit: their own entries, minus admin duplicates.
	const ownGroupProviders = $derived(ownEntries($settings.groupProviders, $adminConfig.groupProviders));
	const ownVideoProviders = $derived(ownEntries($settings.videoProviders, $adminConfig.videoProviders));
	const ownIdentityProviders = $derived(
		ownEntries($settings.identityProviders, $adminConfig.identityProviders)
	);

	let newProvider = $state('');
	let newVideoProvider = $state('');
	let newStreamLink = $state('');
	let newIdentityProvider = $state('');
	let newEventProvider = $state('');

	const initial = get(settings);
	const gatheringsConfigured = $derived(
		initial.videoProviders.length > 0 ||
			initial.streamLinks.length > 0 ||
			$adminConfig.videoProviders.length > 0
	);

	function addProvider(): void {
		settings.addGroupProvider(newProvider);
		newProvider = '';
	}
	function addVideoProvider(): void {
		settings.addVideoProvider(newVideoProvider);
		newVideoProvider = '';
	}
	function addStreamLink(): void {
		settings.addStreamLink(newStreamLink);
		newStreamLink = '';
	}
	function addIdentityProvider(): void {
		settings.addIdentityProvider(newIdentityProvider);
		newIdentityProvider = '';
	}
	function addEventProvider(): void {
		settings.addEventProvider(newEventProvider);
		newEventProvider = '';
	}

	const currentLocale = $derived($locale);
	const columnsFootnote = $derived(
		$t(I18nTags.settings.columns_footnote, { max: String(MAX_COLUMNS_MAX) })
	);

	function onLocaleChange(event: Event): void {
		const code = (event.currentTarget as HTMLSelectElement).value as LocaleCode;
		setLocale(code);
	}
	function onToggleMultiLine(event: Event): void {
		settings.setMultiLineMode((event.currentTarget as HTMLInputElement).checked);
	}
	function stepColumns(delta: number): void {
		settings.setMaximumNumberOfColumns(maxColumns + delta);
	}
	function toggleReduceMotion(): void {
		settings.setReduceMotion(!$settings.reduceMotion);
		flashToast();
	}

	// The instance's own account page (delete / migrate lives there).
	const accountUrl = $derived(
		`${($auth.mastodonServerUri || '').replace(/\/$/, '')}/auth/edit`
	);

	// Resolve muted user ids to accounts (avatar + name) for a friendlier list.
	let mutedAccounts = $state<Record<string, Entity.Account | null>>({});

	$effect(() => {
		const ids = $settings.mutedUserIds;
		if (!browser || !isAuthenticated || ids.length === 0) {
			mutedAccounts = {};
			return;
		}
		let cancelled = false;
		Promise.all(
			ids.map(async (id) => {
				try {
					return { id, account: await getAccount(id) };
				} catch {
					return { id, account: null };
				}
			})
		).then((results) => {
			if (cancelled) return;
			mutedAccounts = Object.fromEntries(results.map((r) => [r.id, r.account]));
		});
		return () => {
			cancelled = true;
		};
	});

	// --- Live settings search (issue #69) ----------------------------------
	//
	// One helper (`$lib/search/liveFilter`) drives both this and the group
	// filter. Every row declares `{ id, section, label, help?, keywords? }` in
	// `$lib/search/settingsSearch`; here those tags are translated per locale
	// and folded, once per locale change, into one haystack per row. The
	// template then guards each row / section with the visibility set.

	/** Stable row id for a notification type (shares the `notifications.` prefix). */
	function notifRowId(type: string): string {
		return `notifications.notif.${type}`;
	}

	const initialQuery = page.url.searchParams.get('q') ?? '';
	let rawQuery = $state(initialQuery);
	let query = $state(initialQuery);
	let searchInput = $state<HTMLInputElement | undefined>(undefined);
	let debounceTimer: ReturnType<typeof setTimeout> | undefined;

	// A query that tokenises to nothing (e.g. "+") is treated as inactive: it
	// would otherwise match every row while still counting as "searching".
	const isQueryActive = $derived(tokenizeForSearch(query).length > 0);

	// Built once per locale change (label + help + keywords + section title and
	// words; notification items also carry their group's title and words, so a
	// group-name match keeps the whole group).
	const searchIndex = $derived.by(() => {
		const sectionText = new Map<SettingsSectionId, string>();
		for (const section of SETTINGS_SECTIONS) {
			sectionText.set(section.id, searchHaystack($t(section.titleTag), $t(section.keywordsTag)));
		}
		const rows = new Map<string, string>();
		for (const row of SETTINGS_ROWS) {
			rows.set(
				row.id,
				searchHaystack(
					$t(row.labelTag),
					row.helpTag ? $t(row.helpTag) : undefined,
					row.keywordsTag ? $t(row.keywordsTag) : undefined,
					sectionText.get(row.section)
				)
			);
		}
		for (const group of NOTIF_GROUPS) {
			const groupText = searchHaystack(
				$t(group.titleTag),
				group.keywordsTag ? $t(group.keywordsTag) : undefined
			);
			for (const item of group.items) {
				rows.set(
					notifRowId(item.type),
					searchHaystack(
						$t(item.tag),
						item.keywordsTag ? $t(item.keywordsTag) : undefined,
						sectionText.get('notifications'),
						groupText
					)
				);
			}
		}
		return rows;
	});

	/** Ids of matching rows while a query is active; `null` means "show all". */
	const visibleRowIds = $derived.by(() => {
		if (!isQueryActive) return null;
		const visible = new Set<string>();
		for (const [id, haystack] of searchIndex) {
			if (matchesQuery(haystack, query)) visible.add(id);
		}
		return visible;
	});

	function isRowVisible(id: string): boolean {
		return visibleRowIds === null || visibleRowIds.has(id);
	}

	/** Sections with at least one matching row; `null` means "show all". */
	const visibleSectionIds = $derived.by(() => {
		if (visibleRowIds === null) return null;
		const visible = new Set<SettingsSectionId>();
		for (const row of SETTINGS_ROWS) {
			if (visibleRowIds.has(row.id)) visible.add(row.section);
		}
		for (const group of NOTIF_GROUPS) {
			if (group.items.some((item) => visibleRowIds.has(notifRowId(item.type)))) {
				visible.add('notifications');
				break;
			}
		}
		return visible;
	});

	function isSectionVisible(id: SettingsSectionId): boolean {
		return visibleSectionIds === null || visibleSectionIds.has(id);
	}

	// A group heading stays when any item matches (the group's title and words
	// are folded into every item haystack), and expands itself while searching.
	let manualGroupOpen = $state<Record<string, boolean>>({});

	function groupHasMatches(group: NotifGroup): boolean {
		return group.items.some((item) => isRowVisible(notifRowId(item.type)));
	}
	function isGroupVisible(group: NotifGroup): boolean {
		return groupHasMatches(group);
	}
	function isGroupOpen(group: NotifGroup): boolean {
		if (isQueryActive) return groupHasMatches(group);
		return manualGroupOpen[group.id] ?? false;
	}
	function onGroupToggle(event: Event): void {
		if (isQueryActive) return;
		const el = event.currentTarget as HTMLDetailsElement;
		const id = el.dataset.groupId;
		if (!id) return;
		manualGroupOpen = { ...manualGroupOpen, [id]: el.open };
	}

	const visibleCount = $derived(visibleRowIds === null ? searchIndex.size : visibleRowIds.size);

	function syncSearchUrl(): void {
		if (!browser) return;
		const current = page.url.searchParams.get('q') ?? '';
		if (current === query) return;
		const url = new URL(page.url);
		if (query) url.searchParams.set('q', query);
		else url.searchParams.delete('q');
		void goto(url, { replaceState: true, keepFocus: true, noScroll: true });
	}

	function onSearchInput(event: Event): void {
		rawQuery = (event.currentTarget as HTMLInputElement).value;
		clearTimeout(debounceTimer);
		debounceTimer = setTimeout(() => {
			query = rawQuery;
			syncSearchUrl();
		}, 100);
	}

	function clearSearch(): void {
		clearTimeout(debounceTimer);
		rawQuery = '';
		query = '';
		syncSearchUrl();
	}

	function onSearchKeydown(event: KeyboardEvent): void {
		const target = event.target as HTMLElement | null;
		const tag = target?.tagName;
		const typing =
			tag === 'INPUT' ||
			tag === 'TEXTAREA' ||
			tag === 'SELECT' ||
			Boolean(target?.isContentEditable);
		if (event.key === '/' && !typing) {
			event.preventDefault();
			searchInput?.focus();
			return;
		}
		if (event.key === 'Escape' && target === searchInput) {
			if (rawQuery) clearSearch();
			else searchInput?.blur();
		}
	}

	$effect(() => () => clearTimeout(debounceTimer));
</script>

<svelte:head>
	<title>{$t(I18nTags.drawer.settings)}, {APP_NAME}</title>
</svelte:head>

<svelte:window onkeydown={onSearchKeydown} />

{#snippet adminProviders(items: string[])}
	{#if items.length > 0}
		<div class="admin-block">
			<p class="admin-lead">
				<span class="material-symbols-outlined admin-lock" aria-hidden="true">lock</span>
				{$t(I18nTags.settings.admin_providers)}
			</p>
			<ul class="muted-list" aria-label={$t(I18nTags.settings.admin_providers)}>
				{#each items as entry (entry)}
					<li class="muted-row">
						<span class="muted-id">{entry}</span>
					</li>
				{/each}
			</ul>
			<p class="setting-footnote secondary-read-text-color">
				{$t(I18nTags.settings.admin_providers_hint)}
			</p>
		</div>
	{/if}
{/snippet}

<main class="settings">
	{#if !isAuthenticated}
		<div class="status-hint">{$t(I18nTags.settings.sign_in)}</div>
	{:else}
		<header class="page-header">
			<h1 class="page-title">{$t(I18nTags.drawer.settings)}</h1>
			<p class="page-sub secondary-read-text-color">{$t(I18nTags.settings.page_sub)}</p>
		</header>

		{#if loading && !account}
			<p class="status-hint">{$t(I18nTags.settings.loading)}</p>
		{:else if loadError}
			<p class="status-hint error">{loadError}</p>
		{/if}

		<div class="settings-card dialog-theme-bg-color" id="settings-list">
			<!-- Live search (issue #69). Filters rows in place; nothing moves. -->
			<div class="settings-search">
				<div class="search-field">
					<span class="material-symbols-outlined search-icon" aria-hidden="true">search</span>
					<input
						bind:this={searchInput}
						class="search-input"
						type="search"
						value={rawQuery}
						oninput={onSearchInput}
						placeholder={$t(I18nTags.settings.search_placeholder)}
						aria-label={$t(I18nTags.settings.search_aria)}
						aria-controls="settings-list"
					/>
					{#if rawQuery}
						<button
							type="button"
							class="search-clear"
							onclick={clearSearch}
							aria-label={$t(I18nTags.settings.search_clear)}
						>
							<span class="material-symbols-outlined" aria-hidden="true">close</span>
						</button>
					{/if}
				</div>
				{#if isQueryActive}
					<p class="sr-only" aria-live="polite">
						{$t(I18nTags.settings.search_count, { count: visibleCount })}
					</p>
				{/if}
			</div>

			{#if isQueryActive && visibleCount === 0}
				<div class="search-empty">
					<Notice tone="info" placement="inline">
						{$t(I18nTags.settings.search_no_matches, { query: query.trim() })}
					</Notice>
				</div>
			{/if}

			<!-- Who can interact ------------------------------------------------->
			{#if isSectionVisible('interact')}
				<section class="settings-section">
					<h2 class="section-title">{$t(I18nTags.settings.section_interact)}</h2>
					<p class="section-sub secondary-read-text-color">
						{$t(I18nTags.settings.interact_sub)}
					</p>

					{#if isRowVisible('interact.default_visibility')}
						<div class="setting-row">
							<div class="setting-text">
								<span class="setting-label">{$t(I18nTags.settings.default_visibility)}</span>
								<span class="setting-hint secondary-read-text-color">
									{$t(I18nTags.settings.default_visibility_hint)}
								</span>
							</div>
							<AudienceSelect
								value={privacy}
								onchange={onAudienceChange}
								disabled={!account}
								ariaLabel={$t(I18nTags.settings.default_visibility)}
							/>
						</div>
					{/if}

					{#if isRowVisible('interact.manually_approve')}
						<div class="setting-row">
							<div class="setting-text">
								<span class="setting-label">{$t(I18nTags.settings.manually_approve)}</span>
								<span class="setting-hint secondary-read-text-color">
									{$t(I18nTags.settings.manually_approve_hint)}
								</span>
							</div>
							<label class="switch">
								<input
									type="checkbox"
									checked={locked}
									disabled={!account}
									onchange={toggleLocked}
									aria-label={$t(I18nTags.settings.manually_approve)}
								/>
								<span class="track"><span class="knob"></span></span>
							</label>
						</div>
					{/if}
				</section>
			{/if}

			<!-- Notifications ---------------------------------------------------->
			{#if isSectionVisible('notifications')}
				<section class="settings-section">
					<h2 class="section-title">{$t(I18nTags.settings.section_notifications)}</h2>
					<p class="section-sub secondary-read-text-color">
						{$t(I18nTags.settings.notifications_sub)}
					</p>

					{#if isRowVisible('notifications.desktop')}
						<div class="setting-row">
							<div class="setting-text">
								<span class="setting-label">{$t(I18nTags.settings.desktop_notifications)}</span>
								<span class="setting-hint secondary-read-text-color">
									{$t(I18nTags.settings.desktop_notifications_hint)}
								</span>
								{#if permissionDenied}
									<span class="setting-hint error">
										{$t(I18nTags.notifications.blocked_hint)}
									</span>
								{/if}
							</div>
							<label class="switch">
								<input
									type="checkbox"
									checked={$settings.desktopNotifications}
									onchange={toggleDesktopMaster}
									aria-label={$t(I18nTags.settings.desktop_notifications)}
								/>
								<span class="track"><span class="knob"></span></span>
							</label>
						</div>
					{/if}

					<p class="notif-lead secondary-read-text-color">
						{$t(I18nTags.settings.receive_notifications)}
					</p>

					<div
						class="notif-groups"
						role="group"
						aria-label={$t(I18nTags.settings.receive_notifications)}
					>
						{#each NOTIF_GROUPS as group (group.id)}
							{#if isGroupVisible(group)}
								<details
									class="notif-group"
									open={isGroupOpen(group)}
									data-group-id={group.id}
									ontoggle={onGroupToggle}
								>
									<summary class="notif-group-summary">
										<span class="material-symbols-outlined chevron" aria-hidden="true"
											>chevron_right</span
										>
										<span class="notif-group-title">{$t(group.titleTag)}</span>
									</summary>
									<div class="notif-group-body">
										<div class="notif-cols" aria-hidden="true">
											<span class="notif-col-label"></span>
											<span class="notif-col-label">{$t(I18nTags.settings.notif_in_app)}</span>
											<span class="notif-col-label">{$t(I18nTags.settings.notif_desktop)}</span>
										</div>
										{#each group.items as item (item.type)}
											{#if isRowVisible(notifRowId(item.type))}
												<div class="notif-row">
													<span class="notif-label">{$t(item.tag)}</span>
													<span class="notif-check">
														<input
															type="checkbox"
															checked={isNotificationInAppEnabled($settings, item.type)}
															onchange={() => toggleInApp(item.type)}
															aria-label={`${$t(item.tag)}: ${$t(I18nTags.settings.notif_in_app)}`}
														/>
													</span>
													<span
														class="notif-check"
														class:unsupported={pushSub !== null && !item.push}
														title={pushSub !== null && !item.push
															? $t(I18nTags.settings.notif_unsupported)
															: undefined}
													>
														<input
															type="checkbox"
															checked={isNotificationDesktopEnabled($settings, item.type)}
															disabled={!$settings.desktopNotifications}
															onchange={() => toggleDesktopType(item.type)}
															aria-label={`${$t(item.tag)}: ${$t(I18nTags.settings.notif_desktop)}`}
														/>
													</span>
												</div>
											{/if}
										{/each}
									</div>
								</details>
							{/if}
						{/each}
					</div>
				</section>
			{/if}

			<!-- Lists ------------------------------------------------------------>
			{#if isSectionVisible('lists')}
				<section class="settings-section">
					<h2 class="section-title">{$t(I18nTags.settings.section_lists)}</h2>
					<p class="section-sub secondary-read-text-color">{$t(I18nTags.settings.lists_sub)}</p>
					{#if isRowVisible('lists.manage')}
						<div class="setting-row">
							<div class="setting-text">
								<span class="setting-label">{$t(I18nTags.settings.manage_lists)}</span>
							</div>
							<a class="row-btn" href="/lists">{$t(I18nTags.settings.manage_lists)}</a>
						</div>
					{/if}
				</section>
			{/if}

			<!-- Profile ---------------------------------------------------------->
			{#if isSectionVisible('profile')}
				<section class="settings-section">
					<h2 class="section-title">{$t(I18nTags.settings.section_profile)}</h2>
					<p class="section-sub secondary-read-text-color">{$t(I18nTags.settings.profile_sub)}</p>

					{#if isRowVisible('profile.show_collections')}
						<div class="setting-row">
							<div class="setting-text">
								<span class="setting-label">{$t(I18nTags.settings.show_collections)}</span>
								<span class="setting-hint secondary-read-text-color">
									{$t(I18nTags.settings.show_collections_hint)}
								</span>
							</div>
							<label class="switch">
								<input
									type="checkbox"
									checked={showCollections}
									disabled={!account}
									onchange={toggleShowCollections}
									aria-label={$t(I18nTags.settings.show_collections)}
								/>
								<span class="track"><span class="knob"></span></span>
							</label>
						</div>
					{/if}

					{#if isRowVisible('profile.discoverable')}
						<div class="setting-row">
							<div class="setting-text">
								<span class="setting-label">{$t(I18nTags.settings.discoverable)}</span>
								<span class="setting-hint secondary-read-text-color">
									{$t(I18nTags.settings.discoverable_hint)}
								</span>
							</div>
							<label class="switch">
								<input
									type="checkbox"
									checked={discoverable}
									disabled={!account}
									onchange={toggleDiscoverable}
									aria-label={$t(I18nTags.settings.discoverable)}
								/>
								<span class="track"><span class="knob"></span></span>
							</label>
						</div>
					{/if}

					{#if isRowVisible('profile.indexable')}
						<div class="setting-row">
							<div class="setting-text">
								<span class="setting-label">{$t(I18nTags.settings.indexable)}</span>
								<span class="setting-hint secondary-read-text-color">
									{$t(I18nTags.settings.indexable_hint)}
								</span>
							</div>
							<label class="switch">
								<input
									type="checkbox"
									checked={indexable}
									disabled={!account}
									onchange={toggleIndexable}
									aria-label={$t(I18nTags.settings.indexable)}
								/>
								<span class="track"><span class="knob"></span></span>
							</label>
						</div>
					{/if}
				</section>
			{/if}

			<!-- Hashtags --------------------------------------------------------->
			{#if isSectionVisible('hashtags')}
				<section class="settings-section">
					<h2 class="section-title">{$t(I18nTags.settings.section_hashtags)}</h2>
					<p class="section-sub secondary-read-text-color">{$t(I18nTags.settings.hashtags_sub)}</p>

					{#if isRowVisible('hashtags.featured')}
						<div class="setting-text">
							<span class="setting-label">{$t(I18nTags.settings.featured_tags)}</span>
							<span class="setting-hint secondary-read-text-color">
								{$t(I18nTags.settings.featured_tags_hint)}
							</span>
						</div>

						{#if featuredTags.length > 0}
							<ul class="chip-list" aria-label={$t(I18nTags.settings.featured_tags)}>
								{#each featuredTags as tag (tag.id)}
									<li class="chip">
										<span class="chip-label">#{tag.name}</span>
										<button
											type="button"
											class="chip-remove"
											onclick={() => removeFeaturedTag(tag.id)}
											aria-label={`${$t(I18nTags.settings.featured_tag_remove)} #${tag.name}`}
										>×</button>
									</li>
								{/each}
							</ul>
						{:else}
							<p class="setting-footnote secondary-read-text-color">
								{$t(I18nTags.settings.no_featured_tags)}
							</p>
						{/if}

						<form
							class="provider-form"
							onsubmit={(e) => {
								e.preventDefault();
								void addFeaturedTag();
							}}
						>
							<input
								class="provider-input"
								type="text"
								bind:value={newTag}
								placeholder={$t(I18nTags.settings.featured_tag_placeholder)}
								aria-label={$t(I18nTags.settings.featured_tag_placeholder)}
							/>
							<button class="row-btn" type="submit" disabled={!newTag.trim()}>
								{$t(I18nTags.settings.featured_tag_add)}
							</button>
						</form>
					{/if}
				</section>
			{/if}

			<!-- Photos and media ------------------------------------------------->
			{#if isSectionVisible('photos')}
				<section class="settings-section">
					<h2 class="section-title">{$t(I18nTags.settings.section_photos)}</h2>
					<p class="section-sub secondary-read-text-color">{$t(I18nTags.settings.photos_sub)}</p>

					{#if isRowVisible('photos.sensitive_default')}
						<div class="setting-row">
							<div class="setting-text">
								<span class="setting-label">{$t(I18nTags.settings.sensitive_default)}</span>
								<span class="setting-hint secondary-read-text-color">
									{$t(I18nTags.settings.sensitive_default_hint)}
								</span>
							</div>
							<label class="switch">
								<input
									type="checkbox"
									checked={sensitiveDefault}
									disabled={!account}
									onchange={toggleSensitive}
									aria-label={$t(I18nTags.settings.sensitive_default)}
								/>
								<span class="track"><span class="knob"></span></span>
							</label>
						</div>
					{/if}

					{#if isRowVisible('photos.auto_backup')}
						<div class="setting-row disabled">
							<div class="setting-text">
								<span class="setting-label">{$t(I18nTags.settings.auto_backup)}</span>
								<span class="setting-hint secondary-read-text-color">
									{$t(I18nTags.settings.auto_backup_hint)}
								</span>
							</div>
							<label class="switch">
								<input type="checkbox" disabled aria-label={$t(I18nTags.settings.auto_backup)} />
								<span class="track"><span class="knob"></span></span>
							</label>
						</div>
					{/if}
				</section>
			{/if}

			<!-- Accessibility ---------------------------------------------------->
			{#if isSectionVisible('accessibility')}
				<section class="settings-section">
					<h2 class="section-title">{$t(I18nTags.settings.section_accessibility)}</h2>
					<p class="section-sub secondary-read-text-color">
						{$t(I18nTags.settings.accessibility_sub)}
					</p>

					{#if isRowVisible('accessibility.reduce_motion')}
						<div class="setting-row">
							<div class="setting-text">
								<span class="setting-label">{$t(I18nTags.settings.reduce_motion)}</span>
								<span class="setting-hint secondary-read-text-color">
									{$t(I18nTags.settings.reduce_motion_hint)}
								</span>
							</div>
							<label class="switch">
								<input
									type="checkbox"
									checked={$settings.reduceMotion}
									onchange={toggleReduceMotion}
									aria-label={$t(I18nTags.settings.reduce_motion)}
								/>
								<span class="track"><span class="knob"></span></span>
							</label>
						</div>
					{/if}
				</section>
			{/if}

			<!-- Appearance + Language -------------------------------------------->
			{#if isSectionVisible('appearance')}
				<section class="settings-section">
					<h2 class="section-title">{$t(I18nTags.settings.appearance)}</h2>
					<p class="section-sub secondary-read-text-color">{$t(I18nTags.settings.appearance_sub)}</p>
					{#if SHOW_THEME_PICKER && isRowVisible('appearance.theme')}
						<div class="setting-row">
							<span class="setting-label">{$t(I18nTags.settings.theme_label)}</span>
							<div class="setting-control theme-control"><ThemePicker /></div>
						</div>
					{/if}
					{#if isRowVisible('appearance.language')}
						<div class="setting-row">
							<span class="setting-label">{$t(I18nTags.settings.choose_language)}</span>
							<div class="setting-control">
								<select
									class="locale-select"
									value={currentLocale}
									onchange={onLocaleChange}
									aria-label={$t(I18nTags.settings.choose_language)}
								>
									{#each SUPPORTED_LOCALES as code (code)}
										<option value={code}>{LOCALE_LABELS[code]}</option>
									{/each}
								</select>
							</div>
						</div>
					{/if}
				</section>
			{/if}

			<!-- Timeline ---------------------------------------------------------->
			{#if isSectionVisible('timeline')}
				<section class="settings-section">
					<h2 class="section-title">{$t(I18nTags.settings.timeline)}</h2>
					<p class="section-sub secondary-read-text-color">{$t(I18nTags.settings.timeline_sub)}</p>

					{#if isRowVisible('timeline.multi_line')}
						<div class="setting-row">
							<div class="setting-text">
								<span class="setting-label">{$t(I18nTags.settings.multi_line_timeline)}</span>
								<span class="setting-hint secondary-read-text-color">
									{$t(I18nTags.settings.multi_line_timeline_hint)}
								</span>
							</div>
							<label class="switch">
								<input
									type="checkbox"
									checked={multiLineMode}
									onchange={onToggleMultiLine}
									aria-label={$t(I18nTags.settings.multi_line_timeline)}
								/>
								<span class="track"><span class="knob"></span></span>
							</label>
						</div>
					{/if}

					{#if isRowVisible('timeline.maximum_columns')}
						<div class="setting-row" class:disabled={!multiLineMode}>
							<div class="setting-text">
								<span class="setting-label">{$t(I18nTags.settings.maximum_columns)}</span>
								<span class="setting-hint secondary-read-text-color">
									{$t(I18nTags.settings.maximum_columns_hint)}
								</span>
							</div>
							<div class="stepper" aria-label={$t(I18nTags.settings.max_columns_aria)}>
								<button
									type="button"
									class="stepper-btn"
									onclick={() => stepColumns(-1)}
									disabled={!multiLineMode || maxColumns <= MAX_COLUMNS_AUTO}
									aria-label={$t(I18nTags.settings.fewer_columns)}
								>−</button>
								<span class="stepper-value">
									{maxColumns === MAX_COLUMNS_AUTO ? $t(I18nTags.settings.columns_auto) : maxColumns}
								</span>
								<button
									type="button"
									class="stepper-btn"
									onclick={() => stepColumns(1)}
									disabled={!multiLineMode || maxColumns >= MAX_COLUMNS_MAX}
									aria-label={$t(I18nTags.settings.more_columns)}
								>+</button>
							</div>
						</div>
						<p class="setting-footnote secondary-read-text-color">{columnsFootnote}</p>
					{/if}
				</section>
			{/if}

			<!-- Providers --------------------------------------------------------->
			{#if isSectionVisible('providers')}
				<section class="settings-section">
					<h2 class="section-title">{$t(I18nTags.settings.section_providers)}</h2>
					<p class="section-sub secondary-read-text-color">{$t(I18nTags.settings.providers_sub)}</p>

					{#if isRowVisible('providers.group')}
						<div class="muted-block">
							<h3 class="muted-heading">{$t(I18nTags.settings.group_providers)}</h3>
					<p class="section-sub secondary-read-text-color">
						{$t(I18nTags.settings.group_providers_sub)}
					</p>
					{@render adminProviders(adminGroupProviders)}
					<form
						class="provider-form"
						onsubmit={(e) => {
							e.preventDefault();
							addProvider();
						}}
					>
						<input
							class="provider-input"
							type="text"
							bind:value={newProvider}
							placeholder={$t(I18nTags.settings.group_provider_placeholder)}
							aria-label={$t(I18nTags.settings.group_provider_placeholder)}
						/>
						<button class="row-btn" type="submit" disabled={!newProvider.trim()}>
							{$t(I18nTags.settings.group_provider_add)}
						</button>
					</form>
					{#if ownGroupProviders.length === 0 && adminGroupProviders.length === 0}
						<p class="setting-footnote secondary-read-text-color">
							{$t(I18nTags.settings.no_group_providers)}
						</p>
					{:else}
						<ul class="muted-list">
							{#each ownGroupProviders as provider (provider)}
								<li class="muted-row">
									<span class="muted-id">{provider}</span>
									<button
										class="row-btn"
										type="button"
										onclick={() => settings.removeGroupProvider(provider)}
									>{$t(I18nTags.settings.group_provider_remove)}</button>
								</li>
							{/each}
						</ul>
					{/if}
				</div>
					{/if}

					{#if isRowVisible('providers.video')}
						<div class="muted-block">
							<h3 class="muted-heading">{$t(I18nTags.settings.video_providers)}</h3>
					<p class="section-sub secondary-read-text-color">
						{$t(I18nTags.settings.video_providers_sub)}
					</p>
					{@render adminProviders(adminVideoProviders)}
					<form
						class="provider-form"
						onsubmit={(e) => {
							e.preventDefault();
							addVideoProvider();
						}}
					>
						<input
							class="provider-input"
							type="text"
							bind:value={newVideoProvider}
							placeholder={$t(I18nTags.settings.video_provider_placeholder)}
							aria-label={$t(I18nTags.settings.video_provider_placeholder)}
						/>
						<button class="row-btn" type="submit" disabled={!newVideoProvider.trim()}>
							{$t(I18nTags.settings.group_provider_add)}
						</button>
					</form>
					{#if ownVideoProviders.length === 0 && adminVideoProviders.length === 0}
						<p class="setting-footnote secondary-read-text-color">
							{$t(I18nTags.settings.no_video_providers)}
						</p>
					{:else}
						<ul class="muted-list">
							{#each ownVideoProviders as provider (provider)}
								<li class="muted-row">
									<span class="muted-id">{provider}</span>
									<button
										class="row-btn"
										type="button"
										onclick={() => settings.removeVideoProvider(provider)}
									>{$t(I18nTags.settings.group_provider_remove)}</button>
								</li>
							{/each}
						</ul>
					{/if}
				</div>
					{/if}

					{#if isRowVisible('providers.stream')}
						<div class="muted-block">
							<h3 class="muted-heading">{$t(I18nTags.settings.stream_links)}</h3>
					<p class="section-sub secondary-read-text-color">{$t(I18nTags.settings.stream_links_sub)}</p>
					<form
						class="provider-form"
						onsubmit={(e) => {
							e.preventDefault();
							addStreamLink();
						}}
					>
						<input
							class="provider-input"
							type="text"
							bind:value={newStreamLink}
							placeholder={$t(I18nTags.settings.stream_link_placeholder)}
							aria-label={$t(I18nTags.settings.stream_link_placeholder)}
						/>
						<button class="row-btn" type="submit" disabled={!newStreamLink.trim()}>
							{$t(I18nTags.settings.group_provider_add)}
						</button>
					</form>
					{#if streamLinks.length === 0}
						<p class="setting-footnote secondary-read-text-color">
							{$t(I18nTags.settings.no_stream_links)}
						</p>
					{:else}
						<ul class="muted-list">
							{#each streamLinks as link (link)}
								<li class="muted-row">
									<span class="muted-id">{link}</span>
									<button
										class="row-btn"
										type="button"
										onclick={() => settings.removeStreamLink(link)}
									>{$t(I18nTags.settings.group_provider_remove)}</button>
								</li>
							{/each}
						</ul>
					{/if}
				</div>
					{/if}

					{#if isRowVisible('providers.event')}
						<div class="muted-block">
							<h3 class="muted-heading">{$t(I18nTags.settings.event_providers)}</h3>
						<p class="section-sub secondary-read-text-color">{$t(I18nTags.settings.event_providers_sub)}</p>
						<form
							class="provider-form"
							onsubmit={(e) => {
								e.preventDefault();
								addEventProvider();
							}}
						>
							<input
								class="provider-input"
								type="text"
								bind:value={newEventProvider}
								placeholder={$t(I18nTags.settings.event_provider_placeholder)}
								aria-label={$t(I18nTags.settings.event_provider_placeholder)}
							/>
							<button class="row-btn" type="submit" disabled={!newEventProvider.trim()}>
								{$t(I18nTags.settings.event_provider_add)}
							</button>
						</form>
						{#if eventProviders.length === 0}
							<p class="setting-footnote secondary-read-text-color">
								{$t(I18nTags.settings.no_event_providers)}
							</p>
						{:else}
							<ul class="muted-list">
								{#each eventProviders as domain (domain)}
									<li class="muted-row">
										<span class="muted-id">{domain}</span>
										<button
											class="row-btn"
											type="button"
											onclick={() => settings.removeEventProvider(domain)}
										>{$t(I18nTags.settings.event_provider_remove)}</button>
									</li>
								{/each}
							</ul>
						{/if}
						</div>
					{/if}

					{#if isRowVisible('providers.maps')}
						<div class="muted-block">
							<h3 class="muted-heading">{$t(I18nTags.settings.maps_search_provider)}</h3>
					<p class="section-sub secondary-read-text-color">{$t(I18nTags.settings.maps_search_provider_sub)}</p>
					<form
						class="provider-form"
						onsubmit={(e) => {
							e.preventDefault();
							saveMapsSearchProvider();
						}}
					>
						<input
							class="provider-input"
							type="text"
							bind:value={mapsSearchProvider}
							onblur={saveMapsSearchProvider}
							placeholder={$t(I18nTags.settings.maps_search_provider_placeholder)}
							aria-label={$t(I18nTags.settings.maps_search_provider_placeholder)}
						/>
					</form>
					<h3 class="muted-heading">{$t(I18nTags.settings.maps_tile_template)}</h3>
					<p class="section-sub secondary-read-text-color">{$t(I18nTags.settings.maps_tile_template_sub)}</p>
					<form
						class="provider-form"
						onsubmit={(e) => {
							e.preventDefault();
							saveMapsTileTemplate();
						}}
					>
						<input
							class="provider-input"
							type="text"
							bind:value={mapsTileTemplate}
							onblur={saveMapsTileTemplate}
							placeholder={$t(I18nTags.settings.maps_tile_template_placeholder)}
							aria-label={$t(I18nTags.settings.maps_tile_template_placeholder)}
						/>
					</form>
					<h3 class="muted-heading">{$t(I18nTags.settings.maps_home_area)}</h3>
					<p class="section-sub secondary-read-text-color">{$t(I18nTags.settings.maps_home_area_sub)}</p>
					<form
						class="provider-form"
						onsubmit={(e) => {
							e.preventDefault();
							void saveHomeArea();
						}}
					>
						<input
							class="provider-input"
							type="text"
							bind:value={homeAreaQuery}
							onblur={() => void saveHomeArea()}
							disabled={!$settings.mapsSearchProvider}
							placeholder={$t(I18nTags.settings.maps_home_area_placeholder)}
							aria-label={$t(I18nTags.settings.maps_home_area_placeholder)}
						/>
					</form>
					{#if homeAreaError}
						<Notice tone="error" placement="inline">{homeAreaError}</Notice>
					{/if}
				</div>
					{/if}

				{#if isRowVisible('providers.identity')}
					<details class="accordion" open={gatheringsConfigured}>
						<summary class="accordion-summary">
							<span class="muted-heading">{$t(I18nTags.settings.identity_providers)}</span>
							<span class="material-symbols-outlined accordion-chevron" aria-hidden="true">expand_more</span>
						</summary>
					<p class="section-sub secondary-read-text-color">
						{$t(I18nTags.settings.identity_providers_sub)}
					</p>
					{@render adminProviders(adminIdentityProviders)}
					<form
						class="provider-form"
						onsubmit={(e) => {
							e.preventDefault();
							addIdentityProvider();
						}}
					>
						<input
							class="provider-input"
							type="text"
							bind:value={newIdentityProvider}
							placeholder={$t(I18nTags.settings.identity_provider_placeholder)}
							aria-label={$t(I18nTags.settings.identity_provider_placeholder)}
						/>
						<button class="row-btn" type="submit" disabled={!newIdentityProvider.trim()}>
							{$t(I18nTags.settings.group_provider_add)}
						</button>
					</form>
					{#if ownIdentityProviders.length === 0 && adminIdentityProviders.length === 0}
						<p class="setting-footnote secondary-read-text-color">
							{$t(I18nTags.settings.no_identity_providers)}
						</p>
					{:else}
						<ul class="muted-list">
							{#each ownIdentityProviders as provider (provider)}
								<li class="muted-row">
									<span class="muted-id">{provider}</span>
									<button
										class="row-btn"
										type="button"
										onclick={() => settings.removeIdentityProvider(provider)}
									>{$t(I18nTags.settings.group_provider_remove)}</button>
								</li>
							{/each}
						</ul>
					{/if}
				</details>
				{/if}
			</section>
			{/if}

			<!-- Muted ------------------------------------------------------------->
			{#if isSectionVisible('muted')}
				<section class="settings-section">
					<h2 class="section-title">{$t(I18nTags.settings.muted)}</h2>
					<p class="section-sub secondary-read-text-color">{$t(I18nTags.settings.muted_sub)}</p>

					{#if isRowVisible('muted.users')}
						<div class="muted-block">
							<h3 class="muted-heading">{$t(I18nTags.settings.muted_users)}</h3>
					{#if mutedUserIds.length === 0}
						<p class="setting-footnote secondary-read-text-color">
							{$t(I18nTags.settings.no_muted_users)}
						</p>
					{:else}
						<ul class="muted-list">
							{#each mutedUserIds as id (id)}
								{@const muted = mutedAccounts[id] ?? null}
								<li class="muted-row">
									{#if muted}
										<img class="muted-avatar" src={muted.avatar} alt="" />
										<span class="muted-name">{@html sanitizeHtml(muted.display_name || muted.username)}</span>
										<span class="muted-handle secondary-read-text-color">@{muted.acct}</span>
									{:else}
										<span class="muted-id">{$t(I18nTags.settings.user_id_label, { id })}</span>
									{/if}
									<button type="button" class="row-btn" onclick={() => settings.unmuteUser(id)}>
										{$t(I18nTags.settings.unmute)}
									</button>
								</li>
							{/each}
						</ul>
					{/if}
				</div>
					{/if}

					{#if isRowVisible('muted.posts')}
						<div class="muted-block">
							<h3 class="muted-heading">{$t(I18nTags.settings.muted_posts)}</h3>
					{#if mutedStatusIds.length === 0}
						<p class="setting-footnote secondary-read-text-color">
							{$t(I18nTags.settings.no_muted_posts)}
						</p>
					{:else}
						<ul class="muted-list">
							{#each mutedStatusIds as id (id)}
								<li class="muted-row">
									<span class="muted-id">{$t(I18nTags.settings.post_id_label, { id })}</span>
									<button type="button" class="row-btn" onclick={() => settings.unmuteStatus(id)}>
										{$t(I18nTags.settings.unmute)}
									</button>
								</li>
							{/each}
						</ul>
					{/if}
				</div>
					{/if}
				</section>
			{/if}

			<!-- Account ----------------------------------------------------------->
			{#if isSectionVisible('account')}
				<section class="settings-section account-section">
					<h2 class="section-title">{$t(I18nTags.settings.account_link_title)}</h2>
					<p class="section-sub secondary-read-text-color">
						{$t(I18nTags.settings.account_link_hint)}
					</p>
					{#if isRowVisible('account.link')}
						<a class="account-link" href={accountUrl} target="_blank" rel="noopener noreferrer">
							{$t(I18nTags.settings.account_link)}
						</a>
					{/if}
				</section>
			{/if}
		</div>

		{#if saveError}
			<Notice tone="error" placement="inline">{saveError}</Notice>
		{/if}
	{/if}
</main>

{#if toast}
	<Notice tone="warning" placement="floating">{toast}</Notice>
{/if}

<style>
	.settings {
		max-width: 720px;
		margin: 0 auto;
		padding: 20px;
	}

	.page-header {
		margin-bottom: 16px;
	}
	.page-title {
		margin: 0;
		font-size: 24px;
		font-weight: 600;
		color: var(--text);
	}
	.page-sub {
		margin: 4px 0 0;
		font-size: 14px;
	}

	/* Live search field, pinned at the top of the card (issue #69). */
	.settings-search {
		padding: 12px 0 8px;
	}
	.search-field {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 6px 12px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		background: var(--card-bg);
	}
	.search-field:focus-within {
		border-color: var(--secondary);
	}
	.search-icon {
		font-size: 20px;
		color: var(--secondary-text);
		flex-shrink: 0;
	}
	.search-input {
		flex: 1;
		min-width: 0;
		border: none;
		outline: none;
		background: none;
		font-family: var(--font-family);
		font-size: 15px;
		color: var(--text);
	}
	.search-clear {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 24px;
		height: 24px;
		padding: 0;
		border: none;
		border-radius: 50%;
		background: none;
		color: var(--secondary-text);
		cursor: pointer;
		flex-shrink: 0;
	}
	.search-clear:hover {
		background: color-mix(in srgb, var(--text) 8%, transparent);
	}
	.search-clear .material-symbols-outlined {
		font-size: 18px;
	}
	.search-empty {
		padding: 4px 0 12px;
	}
	/* Announce the result count to screen readers without showing it. */
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	/* One single-column card for the whole page (the old network §1). */
	.settings-card {
		border: 1px solid var(--border-color);
		border-radius: 2px;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
		padding: 4px 20px;
	}
	.settings-section {
		padding: 16px 0;
		border-top: 1px solid color-mix(in srgb, var(--border-color) 60%, transparent);
	}
	.settings-section:first-child {
		border-top: none;
	}
	.section-title {
		margin: 0;
		font-size: 16px;
		font-weight: 700;
		color: var(--text);
	}
	.section-sub {
		margin: 4px 0 12px;
		font-size: 14px;
	}

	/* Row: label block on the left, control on the right. */
	.setting-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		padding: 10px 0;
		border-top: 1px solid color-mix(in srgb, var(--border-color) 60%, transparent);
	}
	.setting-row:first-of-type {
		border-top: none;
	}
	.setting-row.disabled {
		opacity: 0.55;
	}
	.setting-text {
		min-width: 0;
	}
	.setting-label {
		display: block;
		font-size: 15px;
		font-weight: 600;
		color: var(--text);
	}
	.setting-hint {
		display: block;
		font-size: 13px;
		margin-top: 2px;
	}
	.setting-hint.error {
		color: var(--error);
	}
	.setting-footnote {
		margin: 4px 0 0;
		font-size: 13px;
	}
	.setting-control {
		flex-shrink: 0;
	}
	.theme-control {
		min-width: 220px;
	}
	.theme-control :global(.theme-picker) {
		margin: 0;
	}

	/* Notification groups. */
	.notif-lead {
		margin: 8px 0 4px;
		font-size: 13px;
		font-weight: 600;
	}
	.notif-groups {
		border-top: 1px solid color-mix(in srgb, var(--border-color) 60%, transparent);
	}
	.notif-group {
		border-bottom: 1px solid color-mix(in srgb, var(--border-color) 60%, transparent);
	}
	.notif-group-summary {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 10px 2px;
		cursor: pointer;
		list-style: none;
	}
	.notif-group-summary::-webkit-details-marker {
		display: none;
	}
	.notif-group-summary .chevron {
		font-size: 20px;
		color: var(--secondary-text);
		transition: transform 150ms ease;
	}
	.notif-group[open] .chevron {
		transform: rotate(90deg);
	}
	.notif-group-title {
		font-size: 14px;
		font-weight: 600;
		color: var(--text);
	}
	.notif-group-body {
		padding: 0 2px 10px 26px;
	}
	.notif-cols {
		display: grid;
		grid-template-columns: 1fr 56px 56px;
		padding-bottom: 4px;
		border-bottom: 1px solid color-mix(in srgb, var(--border-color) 50%, transparent);
	}
	.notif-col-label {
		font-size: 11px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.03em;
		color: var(--secondary-text);
		text-align: center;
	}
	.notif-row {
		display: grid;
		grid-template-columns: 1fr 56px 56px;
		align-items: center;
		padding: 6px 0;
	}
	.notif-label {
		font-size: 13px;
		color: var(--text);
	}
	.notif-check {
		display: flex;
		justify-content: center;
	}
	.notif-check input {
		accent-color: var(--secondary);
	}
	.notif-check.unsupported {
		opacity: 0.4;
	}

	/* Chips (featured hashtags). */
	.chip-list {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		list-style: none;
		margin: 8px 0 12px;
		padding: 0;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		padding: 3px 4px 3px 10px;
		border: 1px solid var(--border-color);
		border-radius: 9999px;
		background: color-mix(in srgb, var(--text) 4%, transparent);
		font-size: 13px;
	}
	.chip-label {
		color: var(--secondary);
		font-weight: 600;
	}
	.chip-remove {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 18px;
		height: 18px;
		border: none;
		border-radius: 50%;
		background: none;
		color: var(--secondary-text);
		font-size: 15px;
		line-height: 1;
		cursor: pointer;
	}
	.chip-remove:hover {
		background: color-mix(in srgb, var(--text) 10%, transparent);
	}

	.accordion-summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		cursor: pointer;
		list-style: none;
	}
	.accordion-summary::-webkit-details-marker {
		display: none;
	}
	.accordion-chevron {
		color: var(--text);
		transition: transform 150ms ease;
	}
	.accordion[open] .accordion-chevron {
		transform: rotate(180deg);
	}

	.provider-form {
		display: flex;
		gap: 8px;
		margin: 8px 0 12px;
	}
	.provider-input {
		flex: 1;
		min-width: 0;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		padding: 6px 8px;
		font-family: inherit;
		font-size: 14px;
		color: var(--text);
		background: var(--card-bg);
	}
	.provider-input:focus {
		outline: none;
		border-color: var(--secondary);
	}

	.locale-select {
		flex-shrink: 0;
		min-width: 200px;
		padding: 8px 10px;
		border: 1px solid var(--border-color);
		border-radius: 4px;
		background: var(--dialog-bg);
		color: var(--text);
		font-family: var(--font-family);
		font-size: 14px;
	}
	.locale-select:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: 1px;
	}

	/* 2013-style switch with a round knob. */
	.switch {
		position: relative;
		display: inline-block;
		width: 40px;
		height: 20px;
		flex-shrink: 0;
		cursor: pointer;
	}
	.switch input {
		position: absolute;
		opacity: 0;
		width: 0;
		height: 0;
	}
	.switch .track {
		position: absolute;
		inset: 0;
		border-radius: 10px;
		background: var(--track);
		transition: background 0.2s;
	}
	.switch .knob {
		position: absolute;
		top: 2px;
		left: 2px;
		width: 16px;
		height: 16px;
		border-radius: 50%;
		background: #fff;
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
		transition: transform 0.2s;
	}
	.switch input:checked + .track {
		background: var(--secondary);
	}
	.switch input:checked + .track .knob {
		transform: translateX(20px);
	}
	.switch input:focus-visible + .track {
		outline: 2px solid var(--secondary);
		outline-offset: 2px;
	}

	/* Column stepper. */
	.stepper {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		flex-shrink: 0;
	}
	.stepper-btn {
		width: 30px;
		height: 30px;
		border: 1px solid var(--border-color);
		border-radius: 4px;
		background: none;
		color: var(--text);
		font-size: 16px;
		line-height: 1;
		cursor: pointer;
		font-family: var(--font-family);
	}
	.stepper-btn:hover:not(:disabled) {
		background: color-mix(in srgb, var(--text) 6%, transparent);
	}
	.stepper-btn:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.stepper-btn:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: 1px;
	}
	.stepper-value {
		min-width: 20px;
		text-align: center;
		font-size: 15px;
		font-weight: 600;
		color: var(--text);
	}

	/* Read-only deployment-level ("server admin") provider block. */
	.admin-block {
		margin: 8px 0 12px;
		padding: 8px 10px;
		border: 1px dashed var(--border-color);
		border-radius: 2px;
		background: color-mix(in srgb, var(--text) 3%, transparent);
	}
	.admin-lead {
		display: flex;
		align-items: center;
		gap: 6px;
		margin: 0 0 4px;
		font-size: 13px;
		font-weight: 600;
		color: var(--secondary-text);
	}
	.admin-lock {
		font-size: 16px;
	}
	.admin-block .muted-row {
		border-top: none;
	}
	.admin-block .muted-id {
		color: var(--secondary-text);
	}

	/* Muted lists / provider entries. */
	.muted-block {
		margin-top: 12px;
	}
	.muted-heading {
		margin: 0 0 6px;
		font-size: 14px;
		font-weight: 600;
		color: var(--text);
	}
	.muted-list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.muted-row {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 0;
		border-top: 1px solid color-mix(in srgb, var(--border-color) 60%, transparent);
	}
	.muted-row:first-child {
		border-top: none;
	}
	.muted-avatar {
		width: 32px;
		height: 32px;
		border-radius: 50%;
		flex-shrink: 0;
	}
	.muted-name {
		font-size: 14px;
		font-weight: 600;
		color: var(--text);
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.muted-handle {
		font-size: 13px;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		flex: 1;
	}
	.muted-id {
		font-size: 14px;
		color: var(--text);
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.row-btn {
		flex-shrink: 0;
		display: inline-block;
		border: 1px solid var(--border-color);
		border-radius: 4px;
		background: none;
		padding: 4px 14px;
		font-family: var(--font-family);
		font-size: 13px;
		font-weight: 600;
		color: var(--secondary);
		text-decoration: none;
		cursor: pointer;
	}
	.row-btn:hover {
		background: color-mix(in srgb, var(--secondary) 8%, transparent);
	}
	.row-btn:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.row-btn:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: 1px;
	}

	.account-section {
		padding-bottom: 20px;
	}
	.account-link {
		font-size: 14px;
		font-weight: 600;
	}

	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}

	@media (max-width: 600px) {
		.setting-row {
			flex-direction: column;
			align-items: flex-start;
			gap: 8px;
		}
		.setting-row .switch,
		.setting-row .stepper,
		.setting-row .row-btn {
			align-self: flex-end;
		}
		.notif-group-body {
			padding-left: 4px;
		}
	}
</style>
