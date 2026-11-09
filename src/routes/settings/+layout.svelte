<script lang="ts">
	import { browser } from '$app/environment';
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { auth } from '$lib/stores/auth';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { tokenizeForSearch } from '$lib/search/liveFilter';
	import {
		buildSettingsSearchIndex,
		categoriesWithMatches,
		isSettingsCategory,
		matchSettingsRows,
		settingsCategory
	} from '$lib/search/settingsSearch';
	import { SETTINGS_PANES } from '$lib/components/settings/panes';
	import { SettingsPageState, setSettingsPage } from '$lib/settings/settingsPage.svelte';
	import {
		closeSettingsSearch,
		openSettingsSearch,
		settingsSearchOpen
	} from '$lib/stores/settingsSearch';
	import Notice from '$lib/components/Notice.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';

	/**
	 * Settings shell (issues #107, #128 Step 2): one `SettingsPageState` in
	 * context for every pane, and the cross-category search.
	 *
	 * The Menubar strip is the only category list, at every width, the page has
	 * no side nav and no category index of its own. The strip's trailing
	 * magnifier opens the search row above the pane; while a query is active the
	 * pane shows the matching rows of every category, grouped under category
	 * headings (#69 behaviour). The row is the surface; the Menubar action and
	 * `$lib/stores/settingsSearch` are only how it gets opened.
	 */
	let { children } = $props();

	const path = $derived(page.url.pathname);
	const segment = $derived(path.split('/')[2] ?? '');
	const activeCategory = $derived(isSettingsCategory(segment) ? segment : null);
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	// --- Live settings search (#69), cross-category (#107) ------------------
	const initialQuery = page.url.searchParams.get('q') ?? '';
	let rawQuery = $state<string>(initialQuery);
	let query = $state<string>(initialQuery);
	let searchInput = $state<HTMLInputElement | undefined>(undefined);
	let debounceTimer: ReturnType<typeof setTimeout> | undefined;

	// Built once per locale change; the panes filter their own rows from it.
	const searchIndex = $derived<Map<string, string>>(buildSettingsSearchIndex((tag) => $t(tag)));
	/** Matching row ids, or `null` when the query is inactive ("show all"). */
	const visibleRowIds = $derived<Set<string> | null>(matchSettingsRows(searchIndex, query));

	const settingsPage: SettingsPageState = new SettingsPageState(
		(): Set<string> | null => visibleRowIds
	);
	setSettingsPage(settingsPage);

	// A query that tokenises to nothing (e.g. "+") counts as inactive.
	const isQueryActive = $derived(tokenizeForSearch(query).length > 0);
	/**
	 * Results replace the pane on every settings route, the muted management
	 * page included: the row is on all of them, so it must never be a dead
	 * control.
	 */
	const showResults = $derived(settingsPage.searching);
	const matchedCategories = $derived(
		visibleRowIds ? categoriesWithMatches(visibleRowIds) : []
	);
	const visibleCount = $derived(visibleRowIds === null ? searchIndex.size : visibleRowIds.size);

	/**
	 * The row is open while the Menubar magnifier asked for it, and stays open
	 * while it holds text (a `?q=` deep link or a half-typed word): closing a row
	 * that is still filtering the pane would hide the control that says why. It
	 * is derived from the live value, not from `initialQuery`, so closing after a
	 * deep link actually closes.
	 */
	const searchOpen = $derived($settingsSearchOpen || rawQuery !== '');

	/** Page title lives here only: a `svelte:head` title in a child page would duplicate it. */
	const pageTitle = $derived(
		activeCategory
			? `${$t(settingsCategory(activeCategory).titleTag)}, ${$t(I18nTags.drawer.settings)}`
			: $t(I18nTags.drawer.settings)
	);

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

	/** Close the row (and drop its query) once it is empty. */
	function closeSearch(): void {
		clearSearch();
		closeSettingsSearch();
	}

	function onSearchKeydown(event: KeyboardEvent): void {
		const target = event.target as HTMLElement | null;
		const tag = target?.tagName;
		const typing =
			tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(target?.isContentEditable);
		// `/` is the shortcut into the filter row. The row is rendered only while
		// it is open (#128 Step 2), so the key has to open it first: on a closed
		// row `searchInput` is undefined, and without this the handler swallowed
		// the keystroke and did nothing. The focus effect below takes the caret
		// once the row exists.
		if (event.key === '/' && !typing) {
			event.preventDefault();
			if (!searchOpen) openSettingsSearch();
			searchInput?.focus();
			return;
		}
		if (event.key === 'Escape' && target === searchInput) {
			if (rawQuery) clearSearch();
			else closeSearch();
		}
	}

	/**
	 * Picking a category from the strip is a request to see that category, so it
	 * ends the search: the link's own navigation drops `?q=`, and this drops the
	 * in-memory query that would otherwise keep rendering matches under the new
	 * tab.
	 */
	afterNavigate(({ from, to }) => {
		if (!from || !to || from.url.pathname === to.url.pathname) return;
		if (!to.url.searchParams.get('q')) {
			clearTimeout(debounceTimer);
			rawQuery = '';
			query = '';
			closeSettingsSearch();
		}
	});

	// The magnifier opened the row: put the caret in it, so the next keystroke
	// lands in the field instead of nowhere.
	$effect(() => {
		if (!searchOpen) return;
		searchInput?.focus();
	});

	// Account, featured tags and push subscription: one load for every pane.
	$effect(() => {
		if (!isAuthenticated) return;
		return settingsPage.load();
	});

	$effect(() => () => {
		clearTimeout(debounceTimer);
		settingsPage.destroy();
		closeSettingsSearch();
	});
</script>

<svelte:head>
	<title>{pageTitle}, Activity+</title>
</svelte:head>

<svelte:window onkeydown={onSearchKeydown} />

<div class="page-frame page-frame--grid settings">
	{#if !isAuthenticated}
		<EmptyState tone="signedOut" title={$t(I18nTags.settings.sign_in)} />
	{:else}
		{#if searchOpen}
			<div class="search-row">
				<div class="search-field">
					<span class="material-symbols-outlined search-icon" aria-hidden="true">search</span>
					<input
						bind:this={searchInput}
						class="search-input"
						type="search"
						name="settings_search"
						value={rawQuery}
						oninput={onSearchInput}
						placeholder={$t(I18nTags.settings.search_placeholder)}
						aria-label={$t(I18nTags.settings.search_aria)}
					/>
					<button
						type="button"
						class="search-clear"
						onclick={rawQuery ? clearSearch : closeSearch}
						aria-label={rawQuery
							? $t(I18nTags.settings.search_clear)
							: $t(I18nTags.settings.search_close)}
					>
						<span class="material-symbols-outlined" aria-hidden="true">close</span>
					</button>
				</div>
				{#if isQueryActive}
					<p class="sr-only" aria-live="polite">
						{$t(I18nTags.settings.search_count, { count: visibleCount })}
					</p>
				{/if}
			</div>
		{/if}

		{#if settingsPage.loading && !settingsPage.account}
			<EmptyState tone="loading" title={$t(I18nTags.settings.loading)} />
		{:else if settingsPage.loadError}
			<EmptyState tone="error" title={$t(I18nTags.common.error)} description={settingsPage.loadError} />
		{/if}

		<div class="pane" id="settings-pane">
			{#if showResults}
				{#if visibleCount === 0}
					<Notice tone="info" placement="inline">
						{$t(I18nTags.settings.search_no_matches, { query: query.trim() })}
					</Notice>
				{:else}
					{#each matchedCategories as id (id)}
						{@const category = settingsCategory(id)}
						{@const Pane = SETTINGS_PANES[id]}
						<section class="result-category" aria-labelledby={`settings-result-${id}`}>
							<h2 class="result-title" id={`settings-result-${id}`}>{$t(category.titleTag)}</h2>
							<Pane />
						</section>
					{/each}
				{/if}
			{:else}
				{@render children()}
			{/if}
		</div>
	{/if}
</div>

{#if settingsPage.toast}
	{@const toast = settingsPage.toast}
	<Notice tone="primary" placement="floating">
		{toast.message}
		{#snippet action()}
			{#if toast.undo}
				<button type="button" class="toast-undo" onclick={() => settingsPage.undo()}>
					{$t(I18nTags.settings.toast_undo)}
				</button>
			{/if}
		{/snippet}
	</Notice>
{/if}

<style>
	/* The measure is the frame's 1080px grid role (#128); only the block steps
	   are this page's own: 16px under the Menubar, 40px of tail. */
	.settings {
		padding-block: 16px 40px;
	}

	/* The cross-category search surface: a row above the pane, opened from the
	   Menubar strip's magnifier. It is not a card: it is the page's filter, so
	   it sits directly on the frame like a Topbar field would. */
	.search-row {
		margin-bottom: 16px;
	}
	.search-field {
		display: flex;
		align-items: center;
		gap: 8px;
		max-width: 420px;
		padding: 6px 10px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		background: var(--card-bg);
	}
	.search-field:focus-within {
		border-color: var(--area-settings-ink, var(--secondary));
	}
	.search-icon {
		font-size: var(--icon-nav);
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
		font-size: var(--type-button-size);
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
		font-size: var(--icon-nav);
	}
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

	.pane {
		min-width: 0;
	}

	.result-category {
		margin-bottom: 16px;
	}
	.result-category:last-child {
		margin-bottom: 0;
	}
	.result-title {
		margin: 0 0 6px;
		font-size: var(--type-body-size);
		font-weight: 400;
		color: var(--secondary-text);
	}

	.toast-undo {
		border: none;
		background: none;
		padding: 0 0 0 4px;
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		font-weight: 600;
		color: inherit;
		text-decoration: underline;
		cursor: pointer;
	}
	.toast-undo:focus-visible {
		outline: 2px solid currentColor;
		outline-offset: 2px;
	}

	@media (max-width: 899px) {
		.settings {
			/* Block only: the shell already owns the horizontal gutter (#128). */
			padding-block: 12px;
		}
		.search-field {
			max-width: none;
		}
	}
</style>
