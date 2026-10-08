<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { goto } from '$app/navigation';
	import { browser } from '$app/environment';
	import { tick } from 'svelte';
	import { slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { adminConfig } from '$lib/stores/adminConfig';
	import { effectiveGroupProviders } from '$lib/config';
	import {
		parseAcct,
		resolveGroupAcct,
		discoverGroups,
		groupFilterTerm,
		matchesGroupFilter,
		uniqueSuggestions,
		type GroupSuggestion,
		type ProviderResult,
		type ProviderKind
	} from '$lib/api/groups';
	import { isDiscoveryPaused } from '$lib/api/rateLimit';
	import { DROPDOWN_FADE_MS } from '$lib/motion';
	import { t, translateCurrent } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import MasonryGrid from '$lib/components/MasonryGrid.svelte';
	import GroupTile from '$lib/components/GroupTile.svelte';

	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let query = $state('');
	let searching = $state(false);
	let result = $state<Entity.Account | null>(null);
	let resultError = $state<string | null>(null);

	// The head's single search affordance: `Find a group` slides the handle
	// input open to its left (see the discovery screenshots). The input only
	// exists in the DOM while open, so it is never tab-focusable when closed.
	let searchOpen = $state(false);
	let searchInput = $state<HTMLInputElement | null>(null);
	let actionsEl = $state<HTMLDivElement | null>(null);
	let findButton = $state<HTMLButtonElement | null>(null);

	// Suggestions come from the group providers in Settings. Each provider's
	// suggestions render as Group tiles in a masonry grid.
	const providers = $derived(effectiveGroupProviders($settings.groupProviders, $adminConfig.groupProviders));
	let providerResults = $state<ProviderResult[]>([]);
	let loadingSuggestions = $state(false);
	// Monotonic token so a slow earlier load can never overwrite a newer one
	// (the providers effect and an Enter-to-search can overlap, and a fresh
	// reload must invalidate an in-flight `loadMore` from the previous one).
	let suggestionsLoad = 0;

	// --- Infinite scroll over the provider pages ---------------------------
	//
	// `discoverGroups` fetches one page per provider at a time (`$lib/api/
	// groups.ts`'s `SUGGESTIONS_PER_PROVIDER`). `page` and `knownKinds` are
	// threaded back in on every further call so a domain already identified as
	// a Lemmy instance (or a Mastodon directory) is not re-probed, and so later
	// pages ask the SAME API the first page settled on.
	let page = $state(1);
	let loadingMore = $state(false);
	let loadMoreError = $state<string | null>(null);
	const knownKinds = $derived(
		new Map(
			providerResults
				.filter((res): res is ProviderResult & { kind: ProviderKind } => res.kind !== null)
				.map((res) => [res.provider, res.kind])
		)
	);
	const hasMoreSuggestions = $derived(providerResults.some((res) => res.hasMore));

	// Bounded auto-paging while the sentinel sits in view, same guard as
	// `TimelineWaterfall`'s Fix 5: without a cap, a short page that still
	// leaves the sentinel on screen would auto-load forever on its own.
	let sentinelVisible = $state(false);
	let autoPages = $state(0);
	const MAX_AUTO_PAGES = 2;

	/**
	 * Fetch page 1 of the provider surface, a full reset, not a continuation.
	 * Used both by the providers effect and by Enter-to-search for a plain
	 * term (a real re-query, not a re-filter).
	 */
	async function loadSuggestions(list: readonly string[]): Promise<void> {
		const request = ++suggestionsLoad;
		page = 1;
		loadMoreError = null;
		autoPages = 0;
		if (!list.length) {
			providerResults = [];
			return;
		}
		loadingSuggestions = true;
		try {
			const results = await discoverGroups(list, 1);
			if (request === suggestionsLoad) providerResults = results;
		} finally {
			if (request === suggestionsLoad) loadingSuggestions = false;
		}
	}

	/** The next page, merged onto what each provider already has. */
	async function loadMore(): Promise<void> {
		if (loadingMore || loadingSuggestions || !hasMoreSuggestions) return;
		const request = suggestionsLoad;
		loadingMore = true;
		loadMoreError = null;
		try {
			const nextPage = page + 1;
			const results = await discoverGroups(providers, nextPage, knownKinds);
			if (request !== suggestionsLoad) return; // superseded by a fresh reload
			page = nextPage;
			const byProvider = new Map(results.map((res) => [res.provider, res]));
			providerResults = providerResults.map((existing) => {
				const next = byProvider.get(existing.provider);
				if (!next) return existing;
				return {
					...next,
					// Lemmy's `sort=Active` (and Mastodon's `order=active`) is not a
					// stable sort across requests, a community's activity can bump
					// it across the page boundary between one fetch and the next, so
					// the same acct can come back on two different pages. First
					// occurrence wins: the earlier page already rendered it.
					suggestions: uniqueSuggestions([...existing.suggestions, ...next.suggestions])
				};
			});
		} catch {
			if (request === suggestionsLoad) loadMoreError = $t(I18nTags.groups.load_more_failed);
		} finally {
			if (request === suggestionsLoad) loadingMore = false;
		}
	}

	$effect(() => {
		if (!browser) return;
		void loadSuggestions(providers);
	});

	/** Sentinel in view (and not mid-fetch) → page in, capped at `MAX_AUTO_PAGES`. */
	function observeLoadMore(node: HTMLElement): { destroy: () => void } {
		if (!browser) return { destroy: () => {} };
		const observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) sentinelVisible = entry.isIntersecting;
			},
			{ rootMargin: '400px' }
		);
		observer.observe(node);
		return {
			destroy: () => {
				observer.disconnect();
				sentinelVisible = false;
			}
		};
	}

	$effect(() => {
		if (!browser || !sentinelVisible) return;
		if (loadingSuggestions || loadingMore || !hasMoreSuggestions) return;
		if (autoPages >= MAX_AUTO_PAGES) return;
		if (isDiscoveryPaused()) return;
		autoPages += 1;
		void loadMore();
	});

	// A real user gesture resets the auto-page budget, `scroll` also fires
	// after each appended page's relayout, which would otherwise unwind the
	// cap into unbounded auto-paging.
	$effect(() => {
		if (!browser) return;
		const onUserGesture = () => {
			autoPages = 0;
		};
		window.addEventListener('wheel', onUserGesture, { passive: true });
		window.addEventListener('touchmove', onUserGesture, { passive: true });
		window.addEventListener('keydown', onUserGesture);
		return () => {
			window.removeEventListener('wheel', onUserGesture);
			window.removeEventListener('touchmove', onUserGesture);
			window.removeEventListener('keydown', onUserGesture);
		};
	});

	// The searched group, shaped as a suggestion for the shared tile.
	const resultSuggestion = $derived<GroupSuggestion | null>(
		result
			? {
					acct: result.acct,
					name: result.display_name || result.username,
					avatar: result.avatar,
					header: result.header,
					followers_count: result.followers_count,
					statuses_count: result.statuses_count
				}
			: null
	);

	// --- In-place filter ---------------------------------------------------

	/**
	 * Live filter over the already-rendered suggestion tiles. Derived straight
	 * from the input, so every keystroke narrows the grid locally, no request
	 * is ever fired for typing. The matcher is shared with "My groups"
	 * (`matchesGroupFilter` in `$lib/api/groups`).
	 */
	const filter = $derived(groupFilterTerm(query));

	// Provider results with the filter applied. A provider whose every tile is
	// filtered out is dropped, but an errored/empty provider stays so its
	// honest message is not swallowed by the filter.
	const visibleProviderResults = $derived(
		providerResults
			.map((res) => ({
				...res,
				suggestions: res.suggestions.filter((g) => matchesGroupFilter(g, filter))
			}))
			.filter((res) => Boolean(res.error) || res.suggestions.length > 0)
	);

	const visibleSuggestionCount = $derived(
		visibleProviderResults.reduce((total, res) => total + res.suggestions.length, 0)
	);

	// True only when providers actually listed groups and the filter removed
	// them all, not when every provider errored or listed nothing.
	const noFilterMatches = $derived(
		filter.length > 0 &&
			visibleSuggestionCount === 0 &&
			providerResults.some((res) => res.suggestions.length > 0) &&
			visibleProviderResults.every((res) => !res.error)
	);

	/**
	 * The search affordance (Enter / Search button). The typed text is kept
	 * and the live filter still applies afterwards.
	 *
	 * Handle vs plain term is decided by `parseAcct`: a value is a **handle**
	 * when it has a domain part (`parseAcct(value).domain` is truthy), i.e. an
	 * `@` after the optional leading `@`, so both `eevee@lemmy.world` and
	 * `@eevee@lemmy.world` qualify. Anything else is a **plain term**.
	 *
	 * - handle     → resolve that specific Group actor (`resolveGroupAcct`),
	 * - plain term → re-query the group providers (`discoverGroups`). No
	 *   provider API takes a text query, so the fresh surface is then narrowed
	 *   by the same local filter that typing uses.
	 */
	async function runSearch(): Promise<void> {
		const value = query.trim();
		if (!value || searching) return;
		searching = true;
		resultError = null;
		// A new lookup replaces the previous single result either way.
		result = null;
		try {
			if (parseAcct(value).domain) {
				result = await resolveGroupAcct(value.replace(/^@/, ''));
			} else {
				await loadSuggestions(providers);
			}
		} catch (err: unknown) {
			resultError =
				err instanceof Error
					? err.message
					: translateCurrent(I18nTags.groups.not_found, { acct: value });
		} finally {
			searching = false;
		}
	}

	function openGroup(account: Entity.Account): void {
		void goto(`/groups/${encodeURIComponent(account.id)}`);
	}

	async function openSearch(): Promise<void> {
		searchOpen = true;
		await tick();
		searchInput?.focus();
	}

	function closeSearch(): void {
		if (!searchOpen) return;
		searchOpen = false;
	}

	function toggleSearch(): void {
		if (searchOpen) closeSearch();
		else void openSearch();
	}

	/** Escape closes the search and returns focus to its trigger. */
	function onSearchKeydown(event: KeyboardEvent): void {
		if (event.key !== 'Escape') return;
		event.preventDefault();
		closeSearch();
		findButton?.focus();
	}

	/** Tabbing or clicking out of the head closes the search. */
	function onActionsFocusOut(event: FocusEvent): void {
		const next = event.relatedTarget as Node | null;
		if (!next || !actionsEl?.contains(next)) closeSearch();
	}

	// A pointer down anywhere outside the head closes the open search. Uses
	// composedPath() (fixed at dispatch) like Popover, so a click that mutates
	// the DOM cannot be misread as "inside".
	$effect(() => {
		if (!browser || !searchOpen) return;
		const onPointerDown = (event: PointerEvent) => {
			if (actionsEl && event.composedPath().includes(actionsEl)) return;
			closeSearch();
		};
		document.addEventListener('pointerdown', onPointerDown);
		return () => document.removeEventListener('pointerdown', onPointerDown);
	});
</script>

<svelte:head>
	<title>{$t(I18nTags.groups.title)}, {APP_NAME}</title>
</svelte:head>

<main class="groups-page">
	{#if !isAuthenticated}
		<p class="status-hint">{$t(I18nTags.groups.sign_in)}</p>
	{:else}
		<header class="discover-head">
			<h1 class="discover-title">{$t(I18nTags.groups.suggested_head)}</h1>
			<div
				class="discover-actions"
				bind:this={actionsEl}
				onfocusout={onActionsFocusOut}
			>
				{#if searchOpen}
					<form
						class="search-row dialog-theme-bg-color"
						transition:slide={{ duration: DROPDOWN_FADE_MS, easing: cubicOut, axis: 'x' }}
						onsubmit={(e) => {
							e.preventDefault();
							void runSearch();
						}}
					>
						<span class="material-icons search-icon secondary-read-text-color" aria-hidden="true"
							>search</span
						>
						<input
							class="search-input"
							type="text"
							placeholder={$t(I18nTags.groups.search_placeholder)}
							aria-label={$t(I18nTags.groups.search_aria)}
							bind:this={searchInput}
							bind:value={query}
							onkeydown={onSearchKeydown}
						/>
						<button
							class="search-btn primary-theme-bg-color"
							type="submit"
							disabled={searching || !query.trim()}
						>
							{searching ? $t(I18nTags.groups.searching) : $t(I18nTags.groups.search_btn)}
						</button>
					</form>
				{/if}
				<button
					class="find-btn"
					type="button"
					bind:this={findButton}
					aria-expanded={searchOpen}
					onclick={toggleSearch}
				>
					<span class="material-icons" aria-hidden="true">search</span>
					{$t(I18nTags.groups.find_a_group)}
				</button>
				<!-- Grey-not-hide: no Group-creation endpoint exists, so this stays
				     visible but disabled (Ref/mocks/groups README → Unsupported). -->
				<span
					class="create-link disabled"
					role="link"
					aria-disabled="true"
					title={$t(I18nTags.groups.create_group_hint)}
				>
					{$t(I18nTags.groups.create_group)}
				</span>
			</div>
		</header>

		<section class="explainer dialog-theme-bg-color">
			<h2 class="explainer-title">{$t(I18nTags.groups.explainer_title)}</h2>
			<p class="explainer-body secondary-read-text-color">{$t(I18nTags.groups.explainer_body)}</p>
		</section>

		{#if resultError}
			<p class="status-hint error">{resultError}</p>
		{/if}

		{#if result && resultSuggestion}
			<section class="result-section">
				<h2 class="section-title">{$t(I18nTags.groups.result_label)}</h2>
				<div class="single-tile">
					<GroupTile
						suggestion={resultSuggestion}
						account={result}
						prefetchMembership
						onview={openGroup}
					/>
				</div>
			</section>
		{/if}

		<section class="recommended-section">
			<h2 class="section-title">{$t(I18nTags.groups.recommended_label)}</h2>
			<p class="section-sub secondary-read-text-color">{$t(I18nTags.groups.recommended_hint)}</p>
			{#if providers.length === 0}
				<div class="providers-callout">
					<span class="material-icons providers-callout-icon" aria-hidden="true">info_outline</span>
					<div class="providers-callout-body">
						<p class="providers-callout-text">{$t(I18nTags.groups.no_providers_hint)}</p>
						<a class="providers-callout-action" href="/settings">
							<span class="material-icons" aria-hidden="true">settings</span>
							{$t(I18nTags.groups.open_settings)}
						</a>
					</div>
				</div>
			{:else if loadingSuggestions}
				<p class="section-sub secondary-read-text-color">{$t(I18nTags.groups.loading_suggestions)}</p>
			{:else if noFilterMatches}
				<p class="section-sub secondary-read-text-color">
					{$t(I18nTags.groups.no_matches, { term: query.trim() })}
				</p>
			{:else}
				{#each visibleProviderResults as res (res.provider)}
					<div class="provider-block">
						<h3 class="provider-name">{res.provider}</h3>
						{#if res.error}
							<p class="section-sub secondary-read-text-color">{res.error}</p>
						{:else}
							<MasonryGrid itemCount={res.suggestions.length}>
								{#each res.suggestions as g (g.acct)}
									<div class="masonry-item">
										<GroupTile suggestion={g} onview={openGroup} />
									</div>
								{/each}
							</MasonryGrid>
						{/if}
					</div>
				{/each}
				{#if visibleProviderResults.length > 0}
					<!--
						End-of-list sentinel. `aria-live` announces the paging-in /
						failed / end-of-list hint as it changes, same convention as
						`TimelineWaterfall`'s own `.load-more-sentinel`.
					-->
					<div class="load-more-sentinel" aria-live="polite" use:observeLoadMore>
						{#if loadingMore}
							<p class="section-sub secondary-read-text-color">{$t(I18nTags.groups.loading_more)}</p>
						{:else if loadMoreError}
							<p class="section-sub error">{loadMoreError}</p>
							<button class="load-more-retry" type="button" onclick={() => void loadMore()}>
								{$t(I18nTags.timeLines.load_more_retry)}
							</button>
						{:else if !hasMoreSuggestions}
							<p class="section-sub secondary-read-text-color">{$t(I18nTags.groups.load_more_end)}</p>
						{/if}
					</div>
				{/if}
			{/if}
		</section>
	{/if}
</main>

<style>
	.groups-page {
		padding: 20px 0;
	}

	.discover-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 12px;
		margin-bottom: 16px;
	}
	.discover-title {
		margin: 0;
		font-size: 22px;
		font-weight: 300;
		color: var(--text);
	}
	.discover-actions {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		flex-wrap: wrap;
		gap: 12px;
		min-width: 0;
	}
	.find-btn {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 6px 12px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		background: #fff;
		color: var(--text);
		font-family: var(--font-family);
		font-size: 12px;
		font-weight: 600;
		cursor: pointer;
	}
	.find-btn:hover {
		background: color-mix(in srgb, var(--text) 6%, transparent);
	}
	.find-btn .material-icons {
		font-size: 16px;
	}
	.create-link {
		font-size: 12px;
		color: var(--secondary);
	}
	/* Grey-not-hide, visible but disabled (README → Unsupported). */
	.create-link.disabled {
		opacity: 0.4;
		pointer-events: none;
	}

	/* The sliding handle search, inline to the left of `Find a group`. */
	.search-row {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 320px;
		max-width: 44vw;
		padding: 5px 6px 5px 12px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
	}
	.search-icon {
		font-size: 18px;
		flex-shrink: 0;
	}
	.search-input {
		flex: 1;
		min-width: 0;
		border: none;
		outline: none;
		background: none;
		font-family: var(--font-family);
		font-size: 14px;
		color: var(--text);
	}
	.search-btn {
		border: none;
		border-radius: 4px;
		padding: 6px 12px;
		color: var(--alternate-text);
		font-family: var(--font-family);
		font-size: 13px;
		font-weight: 600;
		cursor: pointer;
		flex-shrink: 0;
	}
	.search-btn:disabled {
		opacity: 0.6;
		cursor: default;
	}

	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}

	.result-section,
	.recommended-section {
		margin-bottom: 24px;
	}
	.single-tile {
		max-width: 386px;
	}
	.section-title {
		margin: 0 0 4px;
		font-size: 15px;
		font-weight: 600;
		color: var(--text);
	}
	.section-sub {
		margin: 0 0 12px;
		font-size: 13px;
	}
	.section-sub.error {
		color: var(--error);
	}

	/* Empty-providers attention callout, reads as a tile, not body text. */
	.providers-callout {
		display: flex;
		align-items: flex-start;
		gap: 12px;
		padding: 14px 16px;
		border: 1px solid color-mix(in srgb, var(--warning) 55%, var(--border-color));
		border-left: 4px solid var(--warning);
		border-radius: 2px;
		background-color: color-mix(in srgb, var(--warning) 12%, var(--dialog-bg));
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
	}
	.providers-callout-icon {
		flex-shrink: 0;
		font-size: 22px;
		line-height: 1;
		color: var(--warning);
	}
	.providers-callout-body {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.providers-callout-text {
		margin: 0;
		font-size: 13px;
		line-height: 1.5;
		color: var(--text);
	}
	.providers-callout-action {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		align-self: flex-start;
		margin-top: 10px;
		padding: 6px 14px;
		border-radius: 4px;
		background-color: var(--primary);
		color: var(--alternate-text);
		font-size: 13px;
		font-weight: 600;
		text-decoration: none;
	}
	.providers-callout-action .material-icons {
		font-size: 16px;
	}
	.providers-callout-action:hover {
		text-decoration: none;
		box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.26);
	}

	.explainer {
		max-width: 720px;
		margin-bottom: 24px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
		padding: 16px;
	}
	.explainer-title {
		margin: 0 0 8px;
		font-size: 15px;
		font-weight: 600;
		color: var(--text);
	}
	.explainer-body {
		margin: 0;
		font-size: 13px;
		line-height: 1.5;
	}

	.provider-block + .provider-block {
		margin-top: 20px;
	}
	.provider-name {
		margin: 0 0 12px;
		font-size: 13px;
		font-weight: 600;
		color: var(--secondary-text);
	}

	.load-more-sentinel {
		margin-top: 20px;
		text-align: center;
	}
	.load-more-retry {
		margin-top: 8px;
		padding: 6px 14px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		background: #fff;
		color: var(--text);
		font-family: var(--font-family);
		font-size: 13px;
		font-weight: 600;
		cursor: pointer;
	}
	.load-more-retry:hover {
		background: color-mix(in srgb, var(--text) 6%, transparent);
	}
</style>
