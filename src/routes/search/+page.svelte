<script lang="ts">
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import { afterNavigate, goto } from '$app/navigation';
	import { tick, untrack } from 'svelte';
	import { APP_NAME } from '$lib/constants';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { searchSurface } from '$lib/stores/searchSurface';
	import { recentSearches } from '$lib/search/recentSearches';
	import { executeSearch } from '$lib/search/execute';
	import { blockingProblems, parseQuery } from '$lib/search/query';
	import { focusesOnArrival, searchHref } from '$lib/search/urlQuery';
	import {
		cachedSearchProfile,
		loadSearchProfile,
		sameSearchProfile,
		type ProfileRequest
	} from '$lib/search/profile';
	import { serverBackends } from '$lib/search/backends';
	import {
		SEARCH_KINDS,
		type KindStatus,
		type SearchKind,
		type SearchProfile,
		type SearchResult
	} from '$lib/search/types';
	import Notice from '$lib/components/Notice.svelte';
	import SearchField from '$lib/components/SearchField.svelte';
	import GroupedSearchResults from '$lib/components/GroupedSearchResults.svelte';

	/**
	 * `/search`: the full, shareable results page.
	 *
	 * The query lives in the URL (`?q=`), so a search can be bookmarked, shared
	 * and reloaded, and so the back button returns to it. It renders the same
	 * lake and tiles as the panel, through the same component: there is no
	 * second design for the big page.
	 *
	 * Paging is the SCOPED form (`&kind=person&page=2`): the protocol ignores
	 * `offset` on an unscoped search, so the page offers deep paging only once
	 * one kind is chosen. Kinds added by later tickets appear here without this
	 * page changing, because both the tabs and the lake are driven by
	 * `SEARCH_KINDS`.
	 */
	const PAGE_LIMITS: Record<SearchKind, number> = {
		person: 24,
		post: 24,
		tag: 24,
		event: 24,
		place: 24,
		group: 24
	};

	const params = $derived(page.url.searchParams);
	const rawQuery = $derived(params.get('q') ?? '');
	const scopedKind = $derived(validKind(params.get('kind')));
	const pageNumber = $derived(Math.max(1, Number(params.get('page') ?? '1') || 1));

	let results = $state<SearchResult[]>([]);
	let status = $state<Partial<Record<SearchKind, KindStatus>>>({});
	/** Kinds the server had more of than one page shows. */
	let truncated = $state<SearchKind[]>([]);
	let noticed = $state<string[]>([]);
	let loading = $state(false);
	let sequence = 0;

	/**
	 * The page's own query field, its first row at every width.
	 *
	 * The URL is the page's state, so the field mirrors `?q=` and a submission
	 * writes it back: the search stays bookmarkable, shareable, and the back
	 * button returns to the previous query instead of to a stale field. Arriving
	 * on the bare page is what the bar's magnifier does, so the field takes the
	 * focus and the caret; a URL that already carries a query is a result
	 * someone came back to, and is left alone.
	 */
	let fieldValue = $state(untrack(() => rawQuery));
	let fieldEl = $state<HTMLInputElement | null>(null);

	$effect(() => {
		// Back, a shared link and a fresh submission all land here as a new
		// `?q=`, and the field follows the URL rather than the other way round.
		fieldValue = rawQuery;
	});

	// The arrival focus belongs to the navigation, not to the mount: SvelteKit
	// resets the focus itself once a navigation completes, so a focus set from
	// the first effect is undone a tick later. `afterNavigate` runs after that
	// reset, on the first load as well as on every later one, which also covers
	// tapping the magnifier while already on this page.
	afterNavigate((nav) => {
		if (!browser) return;
		const arrived = nav.to?.url ?? page.url;
		if (!focusesOnArrival(arrived.searchParams)) return;
		void tick().then(() => {
			const end = fieldEl?.value.length ?? 0;
			fieldEl?.focus();
			fieldEl?.setSelectionRange(end, end);
		});
	});

	function submitField(): void {
		void goto(searchHref(fieldValue));
	}

	/** The providers settings, as the capability profile wants them. */
	function providerFlags(): ProfileRequest['providers'] {
		return {
			eventProviders: $settings.eventProviders.length > 0,
			groupProviders: $settings.groupProviders.length > 0,
			mapsProvider: Boolean($settings.mapsSearchProvider)
		};
	}

	/**
	 * Seed from the caches when they are warm, so the first search already uses
	 * this server's real prefixes and kinds instead of running twice (once
	 * optimistically, once refined). `null` on a cold cache: detection finishes
	 * later and the first search is optimistic, which is never a block.
	 */
	let profile = $state<SearchProfile | null>(
		browser
			? cachedSearchProfile({
					serverUri: $auth.mastodonServerUri ?? '',
					accessToken: $auth.accessToken ?? '',
					providers: providerFlags()
				})
			: null
	);

	const loggedIn = $derived(Boolean($auth.accessToken));

	/**
	 * The same parse the box does, with the same capability filter: a prefix
	 * this server does not parse is dropped here too, so pressing Enter cannot
	 * re-send what the box already stripped.
	 */
	const parsed = $derived(parseQuery(rawQuery, { forwardedPrefixes: profile?.forwardedPrefixes }));
	const fixes = $derived(blockingProblems(parsed.problems));
	const text = $derived(parsed.text.trim());
	/** A bare sigil browses that kind, exactly as it does in the panel. */
	const browseOnly = $derived(text.length === 0 && parsed.kinds.length > 0);
	const ready = $derived((text.length >= 2 || browseOnly) && fixes.length === 0);
	const kinds = $derived<SearchKind[]>(scopedKind ? [scopedKind] : [...SEARCH_KINDS]);

	/** Why this server cannot answer the kinds the query asked for. */
	const capabilityNotes = $derived(
		kinds
			.map((kind) => profile?.kinds[kind])
			.filter((capability) => capability && !capability.available && capability.reasonTag)
			.map((capability) => capability!.reasonTag!)
	);
	const failedAll = $derived(
		!loading &&
			kinds.length > 0 &&
			kinds.every((kind) => status[kind] === 'error' || status[kind] === 'rate-limited')
	);

	function validKind(value: string | null): SearchKind | null {
		return value && (SEARCH_KINDS as readonly string[]).includes(value) ? (value as SearchKind) : null;
	}

	function href(next: { kind?: SearchKind | null; page?: number }): string {
		const search = new URLSearchParams();
		search.set('q', rawQuery);
		const kind = next.kind === undefined ? scopedKind : next.kind;
		if (kind) search.set('kind', kind);
		if (next.page && next.page > 1) search.set('page', String(next.page));
		return `/search?${search.toString()}`;
	}

	$effect(() => {
		if (!browser) return;
		const request: ProfileRequest = {
			serverUri: $auth.mastodonServerUri ?? '',
			accessToken: $auth.accessToken ?? '',
			providers: providerFlags()
		};
		let cancelled = false;
		void loadSearchProfile(request).then((loaded) => {
			// Assign only a real change: an identical profile would re-run the
			// search for nothing, doubling the cost of a page load.
			if (!cancelled && !sameSearchProfile(profile, loaded)) profile = loaded;
		});
		return () => {
			cancelled = true;
		};
	});

	$effect(() => {
		if (!browser) return;
		const wanted = text;
		const wantedKinds = kinds;
		const offset = (pageNumber - 1) * PAGE_LIMITS[scopedKind ?? 'post'];
		// Signed out, nothing can be searched: the search endpoint needs a token,
		// so a request here could only fail and read as "check your connection"
		// The page says it needs a sign-in instead.
		if (!loggedIn || !ready || (wanted.length < 2 && !browseOnly)) {
			results = [];
			status = {};
			noticed = [];
			loading = false;
			return;
		}
		const id = ++sequence;
		loading = true;
		const collected: string[] = [];
		const backends = serverBackends({
			eventProviders: $settings.eventProviders,
			groupProviders: $settings.groupProviders,
			mapsProvider: $settings.mapsSearchProvider,
			// This page IS the explicit submission, so an unknown remote handle or a
			// pasted URL may be resolved here and only here.
			resolve: true,
			// Deep paging only means anything for one kind at a time.
			offset: scopedKind ? offset : 0,
			onNotice: (tag) => {
				if (!collected.includes(tag)) collected.push(tag);
			}
		});
		executeSearch({ text: wanted, kinds: wantedKinds }, backends, {
			profile: profile ?? undefined,
			limits: PAGE_LIMITS
		}).then((outcome) => {
			if (id !== sequence) return;
			results = outcome.results;
			status = outcome.status;
			truncated = outcome.truncated;
			noticed = collected;
			loading = false;
		});
		return () => {
			// A newer query (or a new page) supersedes this one.
			sequence += 1;
		};
	});

	$effect(() => {
		if (!browser) return;
		function onKeydown(event: KeyboardEvent) {
			if (event.key !== 'Escape') return;
			const target = event.target as HTMLElement | null;
			if (target && /^(INPUT|TEXTAREA)$/.test(target.tagName)) return;
			event.preventDefault();
			if (history.length > 1) history.back();
			else searchSurface.open(rawQuery);
		}
		window.addEventListener('keydown', onKeydown);
		return () => window.removeEventListener('keydown', onKeydown);
	});

	$effect(() => {
		if (ready) recentSearches.remember(rawQuery);
	});

	const count = $derived(results.length);

	/** Tab labels, one per kind, so a new kind gets a tab without touching markup. */
	const scopeLabel: Record<SearchKind, string> = {
		person: I18nTags.drawer.search_result_people_label,
		post: I18nTags.search.kind_post,
		tag: I18nTags.drawer.search_result_hashtag_label,
		event: I18nTags.search.kind_event,
		place: I18nTags.search.kind_place,
		group: I18nTags.search.kind_group
	};
</script>

<svelte:head>
	<title>{rawQuery ? `${rawQuery} · ` : ''}{$t(I18nTags.search.page_title)}, {APP_NAME}</title>
</svelte:head>

<div class="page-frame page-frame--lake page-frame--tight">
	<div class="entry-row">
		<SearchField
			variant="page"
			bind:value={fieldValue}
			bind:inputEl={fieldEl}
			onsubmit={submitField}
		/>
	</div>

	<header class="page-head">
		<!-- The Menubar's one Search tab names this page, so the heading is the
		     redundant-title pattern Settings refuses: it stays in the tree for
		     assistive tech, out of sight. -->
		<h1 class="sr-only">{$t(I18nTags.search.page_title)}</h1>
		{#if rawQuery}
			<p class="page-sub secondary-read-text-color">
				{$t(I18nTags.search.page_results_for, { query: rawQuery })}
			</p>
		{/if}
	</header>

	{#if !loggedIn}
		<Notice tone="info">{$t(I18nTags.search.sign_in)}</Notice>
	{:else if fixes.length > 0}
		<Notice tone="warning">
			<ul class="fixups">
				{#each fixes as problem, index (index)}
					<li>{$t(problem.hintTag)}</li>
				{/each}
			</ul>
		</Notice>
	{:else if !rawQuery}
		<p class="status-hint">{$t(I18nTags.search.hint_empty)}</p>
	{:else}
		<nav class="scope-tabs" aria-label={$t(I18nTags.search.scope_label)}>
			<a class="scope-tab" class:active={!scopedKind} href={href({ kind: null, page: 1 })}>
				{$t(I18nTags.search.kind_all)}
			</a>
			{#each SEARCH_KINDS as kind (kind)}
				<a
					class="scope-tab"
					class:active={scopedKind === kind}
					href={href({ kind, page: 1 })}
				>
					{$t(scopeLabel[kind])}
				</a>
			{/each}
		</nav>

		{#if loading && results.length === 0}
			<p class="status-hint">{$t(I18nTags.search.searching)}</p>
		{:else if failedAll && results.length === 0}
			<Notice tone="error">{$t(I18nTags.search.failed)}</Notice>
		{:else if results.length === 0}
			<p class="status-hint">{$t(I18nTags.search.no_results)}</p>
			{#each capabilityNotes as noteTag (noteTag)}
				<p class="status-hint">{$t(noteTag)}</p>
			{/each}
		{:else}
			<p class="status-hint" aria-live="polite">
				{$t(I18nTags.search.result_count, { count })}
			</p>
			<GroupedSearchResults {results} />

			{#if truncated.length > 0}
				<p class="status-hint">{$t(I18nTags.search.truncated)}</p>
			{/if}

			{#if scopedKind}
				<nav class="pager" aria-label={$t(I18nTags.search.pager_label)}>
					{#if pageNumber > 1}
						<a class="pager-link" href={href({ page: pageNumber - 1 })}>
							{$t(I18nTags.search.page_previous)}
						</a>
					{/if}
					<span class="pager-position">{$t(I18nTags.search.page_number, { page: pageNumber })}</span>
					{#if truncated.includes(scopedKind)}
						<a class="pager-link" href={href({ page: pageNumber + 1 })}>
							{$t(I18nTags.search.page_next)}
						</a>
					{/if}
				</nav>
			{/if}
		{/if}

		{#each noticed as noticeTag (noticeTag)}
			<p class="status-hint">{$t(noticeTag)}</p>
		{/each}
	{/if}
</div>

<style>
	/* The entry row is in normal flow at the top of the page, so the on-screen
	   keyboard shrinks the viewport beneath it: no fixed offset, no `vh`, and the
	   field stays where the thumb left it. Capped at the bar's own 600px search
	   measure, so a wide screen gets a composed query rather than a full-bleed
	   bar of input. */
	.entry-row {
		max-width: 600px;
		margin-bottom: 12px;
	}
	.page-head {
		margin-bottom: 12px;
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
	.page-sub {
		margin: 4px 0 0;
		font-size: var(--type-small-size);
	}
	.scope-tabs {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
		margin: 12px 0;
		border-bottom: 1px solid var(--border-color);
	}
	.scope-tab {
		padding: 6px 12px;
		font-size: var(--type-body-size);
		font-weight: 400;
		color: var(--secondary-text);
		text-decoration: none;
		border-bottom: 2px solid transparent;
	}
	.scope-tab:hover {
		color: var(--text);
		text-decoration: none;
	}
	.scope-tab.active {
		color: var(--primary);
		border-bottom-color: var(--primary);
	}
	.status-hint {
		color: var(--secondary-text);
		font-size: var(--type-small-size);
	}
	.fixups {
		margin: 0;
		padding-left: 18px;
	}
	.pager {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-top: 16px;
	}
	.pager-link {
		font-size: var(--type-button-size);
		font-weight: 600;
		color: var(--primary);
	}
	.pager-position {
		font-size: var(--type-body-size);
		color: var(--secondary-text);
	}
</style>
