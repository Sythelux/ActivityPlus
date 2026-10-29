<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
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
		SETTINGS_CATEGORIES,
		settingsCategory,
		settingsCategoryHref
	} from '$lib/search/settingsSearch';
	import { SETTINGS_PANES } from '$lib/components/settings/panes';
	import { SettingsPageState, setSettingsPage } from '$lib/settings/settingsPage.svelte';
	import Notice from '$lib/components/Notice.svelte';

	/**
	 * Settings shell (issue #107): one `SettingsPageState` in context for every
	 * pane, the live search field, and the category list. On desktop the list
	 * sits beside the pane; on mobile the list is `/settings` and each category
	 * is its own page. While a query is active the pane shows the matching rows
	 * of every category, grouped under category headings (#69 behaviour).
	 */
	let { children } = $props();

	const path = $derived(page.url.pathname);
	const segment = $derived(path.split('/')[2] ?? '');
	const activeCategory = $derived(isSettingsCategory(segment) ? segment : null);
	const isIndex = $derived(path === '/settings' || path === '/settings/');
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
	 * page included: the search field is on all of them, so it must never be
	 * a dead control.
	 */
	const showResults = $derived(settingsPage.searching);
	const matchedCategories = $derived(
		visibleRowIds ? categoriesWithMatches(visibleRowIds) : []
	);
	const visibleCount = $derived(visibleRowIds === null ? searchIndex.size : visibleRowIds.size);

	// Nav order follows the ticket: the six everyday categories, then the
	// Advanced block, then About last.
	const mainCategories = SETTINGS_CATEGORIES.filter(
		(category) => !category.advanced && category.id !== 'about'
	);
	const advancedCategories = SETTINGS_CATEGORIES.filter((category) => category.advanced);
	const aboutCategories = SETTINGS_CATEGORIES.filter((category) => category.id === 'about');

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

	function onSearchKeydown(event: KeyboardEvent): void {
		const target = event.target as HTMLElement | null;
		const tag = target?.tagName;
		const typing =
			tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(target?.isContentEditable);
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

	/**
	 * Picking a category is a request to see that category, so it ends the
	 * search. The link's own navigation drops `?q=` from the URL.
	 */
	function onCategoryClick(): void {
		if (!query && !rawQuery) return;
		clearTimeout(debounceTimer);
		rawQuery = '';
		query = '';
	}

	// Account, featured tags and push subscription: one load for every pane.
	$effect(() => {
		if (!isAuthenticated) return;
		return settingsPage.load();
	});

	$effect(() => () => {
		clearTimeout(debounceTimer);
		settingsPage.destroy();
	});
</script>

<svelte:head>
	<title>{pageTitle}, Activity+</title>
</svelte:head>

<svelte:window onkeydown={onSearchKeydown} />

<div class="settings">
	{#if !isAuthenticated}
		<div class="status-hint">{$t(I18nTags.settings.sign_in)}</div>
	{:else}
		<header class="page-header">
			<!-- Decorative: the h1 below repeats it word for word. -->
			<span class="page-eyebrow" aria-hidden="true">{$t(I18nTags.drawer.settings)}</span>
			<h1 class="page-title">{$t(I18nTags.drawer.settings)}</h1>
			<p class="page-sub">{$t(I18nTags.settings.page_sub)}</p>
		</header>

		{#if settingsPage.loading && !settingsPage.account}
			<p class="status-hint">{$t(I18nTags.settings.loading)}</p>
		{:else if settingsPage.loadError}
			<p class="status-hint error">{settingsPage.loadError}</p>
		{/if}

		<div class="settings-body" class:index={isIndex} class:searching={showResults}>
			<aside class="side">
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

				<nav class="categories" aria-label={$t(I18nTags.settings.nav_label)}>
					<ul class="nav-list">
						{#each mainCategories as category (category.id)}
							<li>
								<a
									class="nav-item"
									class:active={activeCategory === category.id}
									href={settingsCategoryHref(category.id)}
									onclick={onCategoryClick}
									aria-current={activeCategory === category.id ? 'page' : undefined}
								>
									<span class="material-symbols-outlined" aria-hidden="true">{category.icon}</span>
									<span class="nav-label">{$t(category.titleTag)}</span>
									<span class="material-symbols-outlined nav-chevron" aria-hidden="true"
										>chevron_right</span
									>
								</a>
							</li>
						{/each}
					</ul>
					{#if advancedCategories.length > 0}
						<p class="nav-heading">{$t(I18nTags.settings.cat_advanced)}</p>
						<ul class="nav-list">
							{#each advancedCategories as category (category.id)}
								<li>
									<a
										class="nav-item"
										class:active={activeCategory === category.id}
										href={settingsCategoryHref(category.id)}
										onclick={onCategoryClick}
										aria-current={activeCategory === category.id ? 'page' : undefined}
									>
										<span class="material-symbols-outlined" aria-hidden="true">{category.icon}</span>
										<span class="nav-label">{$t(category.titleTag)}</span>
										<span class="material-symbols-outlined nav-chevron" aria-hidden="true"
											>chevron_right</span
										>
									</a>
								</li>
							{/each}
						</ul>
					{/if}
					{#if aboutCategories.length > 0}
						<ul class="nav-list">
							{#each aboutCategories as category (category.id)}
								<li>
									<a
										class="nav-item"
										class:active={activeCategory === category.id}
										href={settingsCategoryHref(category.id)}
										onclick={onCategoryClick}
										aria-current={activeCategory === category.id ? 'page' : undefined}
									>
										<span class="material-symbols-outlined" aria-hidden="true">{category.icon}</span>
										<span class="nav-label">{$t(category.titleTag)}</span>
										<span class="material-symbols-outlined nav-chevron" aria-hidden="true"
											>chevron_right</span
										>
									</a>
								</li>
							{/each}
						</ul>
					{/if}
				</nav>
			</aside>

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
	.settings {
		max-width: 1080px;
		margin: 0 auto;
		padding: 16px 20px 40px;
	}

	.page-header {
		margin-bottom: 16px;
	}
	/* The eyebrow over the title, as Explore > Tags carries EXPLORE. */
	.page-eyebrow {
		display: block;
		margin-bottom: 4px;
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--primary);
	}
	.page-title {
		margin: 0;
		font-size: 28px;
		font-weight: 700;
		color: var(--text);
	}
	.page-sub {
		margin: 4px 0 0;
		font-size: 14px;
		color: var(--secondary-text);
	}

	/* Two panes, not one card: the category list is its own card on the left,
	   the settings tiles stack in the right column (Explore > Tags shape). */
	.settings-body {
		display: grid;
		grid-template-columns: 300px minmax(0, 1fr);
		gap: 20px;
		align-items: start;
	}

	/* The nav card sticks while the right column scrolls past it. */
	.side {
		position: sticky;
		top: 124px; /* below Topbar + Menubar */
		max-height: calc(100vh - 148px); /* fallback: no dvh support */
		max-height: calc(100dvh - 148px);
		overflow-y: auto;
		padding: 8px 0 10px;
		background: var(--card-bg);
		border: 1px solid var(--border-color);
		border-radius: 2px;
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
	}

	.search-field {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 6px 10px;
		margin: 2px 10px 8px;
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

	.nav-list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	/* The divider rule the approved mock puts above Advanced > Services. */
	.nav-heading {
		margin: 12px 12px 4px;
		padding-top: 12px;
		border-top: 1px solid var(--border-color);
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: var(--secondary-text);
	}
	.nav-item {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 9px 14px;
		color: var(--text);
		text-decoration: none;
		font-size: 14px;
	}
	.nav-item > .material-symbols-outlined {
		font-size: 20px;
		color: var(--secondary-text);
		flex-shrink: 0;
	}
	.nav-label {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* Trailing chevron, the way a trending tag row points into its detail. */
	.nav-chevron {
		font-size: 18px;
		color: var(--secondary-text);
		opacity: 0.7;
	}
	.nav-item:hover {
		background: color-mix(in srgb, var(--text) 5%, transparent);
	}
	.nav-item.active {
		background: color-mix(in srgb, var(--secondary) 10%, transparent);
		color: var(--secondary);
		font-weight: 600;
	}
	.nav-item.active > .material-symbols-outlined {
		color: var(--secondary);
		opacity: 1;
	}
	.nav-item:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: -2px;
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
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: var(--secondary-text);
	}

	.toast-undo {
		border: none;
		background: none;
		padding: 0 0 0 4px;
		font-family: var(--font-family);
		font-size: 14px;
		font-weight: 700;
		color: inherit;
		text-decoration: underline;
		cursor: pointer;
	}
	.toast-undo:focus-visible {
		outline: 2px solid currentColor;
		outline-offset: 2px;
	}

	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}

	/* Mobile: the list IS `/settings`; a category page shows the pane alone. */
	@media (max-width: 899px) {
		.settings {
			padding: 12px;
		}
		.settings-body {
			display: block;
		}
		.side {
			position: static;
			max-height: none;
			overflow: visible;
			padding: 8px 0 10px;
		}
		.pane {
			display: none;
			padding-top: 12px;
		}
		.settings-body:not(.index) .side {
			display: none;
		}
		.settings-body:not(.index) .pane {
			display: block;
		}
		.nav-item {
			padding: 12px 14px;
		}
		/* While searching on a list or category page the results replace the
		   list; the search field stays so the query can be cleared. */
		.settings-body.searching .nav-list,
		.settings-body.searching .nav-heading {
			display: none;
		}
		.settings-body.searching .side,
		.settings-body.searching .pane {
			display: block;
		}
	}
</style>
