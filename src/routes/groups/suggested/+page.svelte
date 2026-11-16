<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { goto } from '$app/navigation';
	import { browser } from '$app/environment';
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
	import { t, translateCurrent } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import MasonryGrid from '$lib/components/MasonryGrid.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import GroupTile from '$lib/components/GroupTile.svelte';
	import GroupLookup from '$lib/components/GroupLookup.svelte';

	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let query = $state('');
	let searching = $state(false);
	let result = $state<Entity.Account | null>(null);
	let resultError = $state<string | null>(null);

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
	 * Fetch page 1 of the provider surface: a full reset, not a continuation.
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
					// stable sort across requests: a community's activity can bump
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

	// A real user gesture resets the auto-page budget: `scroll` also fires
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
	 * from the input, so every keystroke narrows the grid locally: no request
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
	 * when it has a domain part (`parseAcct(value).domain` is truthy): i.e. an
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
</script>

<svelte:head>
	<title>{$t(I18nTags.groups.title)}, {APP_NAME}</title>
</svelte:head>

<div class="page-frame page-frame--lake">
	{#if !isAuthenticated}
		<EmptyState tone="signedOut" title={$t(I18nTags.groups.sign_in)} />
	{:else}
		<PageHeader description={$t(I18nTags.groups.recommended_hint)} />

		<!-- Create group stays visible but unavailable. It is not impossible: Lemmy
		     has `POST /api/v3/community`, Mobilizon creates groups over GraphQL and
		     Mbin (the kbin fork) has a magazine creation API (path not verified
		     locally), each behind a linked account of that service, which is the
		     linked-accounts work. Until then it is grey WITH its reason as visible text
		     in its own row (STYLE_GUIDE, Grey needs a visible reason). It stays in the
		     page head, where this page's secondary actions live now that the lookup
		     has moved to the strip. -->
		<header class="discover-head">
			<span
				class="create-link"
				role="link"
				aria-disabled="true"
				aria-describedby="create-group-reason"
			>
				{$t(I18nTags.groups.create_group)}
			</span>
			<p id="create-group-reason" class="create-reason secondary-read-text-color">
				{$t(I18nTags.groups.create_group_hint)}
			</p>
		</header>

		<GroupLookup bind:query onsubmit={() => void runSearch()} />
		{#if searching}
			<p class="status-hint">{$t(I18nTags.groups.searching)}</p>
		{/if}

		<section class="explainer card-surface">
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
			{#if providers.length === 0}
				<EmptyState level={3}
					icon="hub"
					title={$t(I18nTags.pageCopy.empty_no_group_suggestions_title)}
					description={$t(I18nTags.groups.no_providers_hint)}
					actionLabel={$t(I18nTags.groups.open_settings)}
					actionHref="/settings"
				/>
			{:else if loadingSuggestions}
				<EmptyState tone="loading" title={$t(I18nTags.groups.loading_suggestions)} compact />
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
</div>

<style>
	.discover-head {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 4px 12px;
		margin-bottom: 16px;
	}
	.create-link {
		font-size: var(--type-button-size);
		color: var(--secondary);
		opacity: 0.4;
		pointer-events: none;
	}
	.create-reason {
		margin: 0;
		font-size: var(--type-small-size);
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
		font-size: var(--type-section-size);
		font-weight: 700;
		color: var(--text);
	}
	.section-sub {
		margin: 0 0 12px;
		font-size: var(--type-small-size);
	}
	.section-sub.error {
		color: var(--error);
	}

	/* `.card-surface` owns hairline/radius/fill/rest shadow. */
	.explainer {
		max-width: 720px;
		margin-bottom: 24px;
		padding: 16px;
	}
	.explainer-title {
		margin: 0 0 8px;
		font-size: var(--type-section-size);
		font-weight: 700;
		color: var(--text);
	}
	.explainer-body {
		margin: 0;
		font-size: var(--type-body-size);
		line-height: 1.4;
		/* running copy: the prose measure */
		max-inline-size: var(--measure-prose);
	}

	.provider-block + .provider-block {
		margin-top: 20px;
	}
	.provider-name {
		margin: 0 0 12px;
		font-size: var(--type-body-size);
		font-weight: 400;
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
		background: var(--dialog-bg);
		color: var(--text);
		font-family: var(--font-family);
		font-size: var(--type-body-size);
		font-weight: 400;
		cursor: pointer;
	}
	.load-more-retry:hover {
		background: color-mix(in srgb, var(--text) 6%, transparent);
	}
</style>
