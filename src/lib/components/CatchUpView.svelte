<script lang="ts">
	import { untrack } from 'svelte';
	import { browser } from '$app/environment';
	import type { Entity } from 'megalodon';
	import MasonryGrid from '$lib/components/MasonryGrid.svelte';
	import StatusCard from '$lib/components/StatusCard.svelte';
	import EventCard from '$lib/components/EventCard.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import CatchUpEnd from '$lib/components/CatchUpEnd.svelte';
	import CatchUpWindowControl from '$lib/components/CatchUpWindowControl.svelte';
	import CatchUpControls from '$lib/components/CatchUpControls.svelte';
	import CatchUpListCard from '$lib/components/CatchUpListCard.svelte';
	import CatchUpTrendingTile from '$lib/components/CatchUpTrendingTile.svelte';
	import CatchUpAcrossTile from '$lib/components/CatchUpAcrossTile.svelte';
	import { settings, columnCeiling } from '$lib/stores/settings';
	import { upsertStatuses } from '$lib/data/entities';
	import { collectBoosters } from '$lib/boosters';
	import { detectEventStatus } from '$lib/api/events';
	import { spanColumns } from '$lib/packer/spans';
	import { locale, t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import {
		buildCatchUp,
		rowFromStatus,
		type CatchUpRow,
		type CatchUpScope,
		type CatchUpWindow,
		type FetchOutcome
	} from '$lib/catchUp/model';
	import { railFor, actorsInWindow, railMembers } from '$lib/catchUp/rail';
	import { get } from 'svelte/store';
	import { auth } from '$lib/stores/auth';
	import { coverageOf, emptyKindOf } from '$lib/catchUp/coverage';
	import { markReconciled } from '$lib/stores/catchUpReconciled';
	import { facetCounts } from '$lib/catchUp/facets';
	import { DEFAULT_VIEW_STATE, arrange, type CatchUpViewState } from '$lib/catchUp/order';
	import { timelineSource, type CatchUpSource } from '$lib/catchUp/source';
	import {
		elsewhereOf,
		placeTiles,
		statusTagNames,
		tagsInWindow,
		type Elsewhere,
		type TileKind
	} from '$lib/catchUp/tiles';
	import { acrossDismissed, dismissAcross } from '$lib/stores/catchUpTiles';
	import { getAccountsInList, getHomeTimeline } from '$lib/api';
	import { isDiscoveryPaused } from '$lib/api/rateLimit';
	import type { CatchUpStep } from '$lib/catchUp/scope';

	/**
	 * A catch-up view: a bounded slice of one stream, drawn in the
	 * ordinary waterfall with the ordinary cards, ending visibly.
	 *
	 * This component renders decisions; it makes none. Which rows survive, what
	 * kind they are, who contributed how much and whether the set is complete
	 * all come from `buildCatchUp` (`$lib/catchUp/model`). Rows come from a
	 * `CatchUpSource`, so the counting ledger can replace the timeline
	 * walk without touching this file.
	 *
	 * It is a query, not a subscription. The live `TimelineWaterfall` is not
	 * mounted while this is, so no stream is open and nothing arrives; the
	 * instant `now` is fixed once per visit and the set never moves under you.
	 */
	let {
		scope = 'home',
		window,
		label,
		onDone,
		onSelect,
		source = timelineSource,
		homePage = () => (isDiscoveryPaused() ? Promise.resolve([]) : getHomeTimeline())
	}: {
		scope?: CatchUpScope;
		window: CatchUpWindow;
		/** The list's title for a `list:<id>` scope; the other scopes name themselves. */
		label?: string;
		/** Return the tab to its live stream. */
		onDone: () => void;
		/** The window control chose a step (the route re-enters with the new window). */
		onSelect: (step: CatchUpStep, window: CatchUpWindow) => void;
		source?: CatchUpSource;
		/** One page of the home timeline, for the "Across all your lists" count. */
		homePage?: () => Promise<Entity.Status[]>;
	} = $props();

	const maxColumns = $derived($settings.multiLineMode ? columnCeiling($settings.maximumNumberOfColumnsInMultiLineMode) : 1);

	let rows: CatchUpRow<Entity.Status>[] = $state([]);
	let outcome: FetchOutcome | null = $state(null);
	// Fixed once per fetch: the window is anchored here for the whole visit.
	let now = $state(0);

	$effect(() => {
		if (!browser) return;
		const visitStart = Date.now();
		const cutoff = visitStart - parseInt(window, 10) * 3_600_000;
		let cancelled = false;
		rows = [];
		outcome = null;
		now = visitStart;
		void source(scope, cutoff, { cancelled: () => cancelled }).then((result) => {
			if (cancelled) return;
			upsertStatuses(result.statuses);
			collectBoosters(result.statuses);
			rows = result.statuses
				.map(rowFromStatus)
				.filter((r): r is CatchUpRow<Entity.Status> => r !== null);
			outcome = result.outcome;
		});
		return () => {
			cancelled = true;
		};
	});

	const listId = $derived(scope.startsWith('list:') ? scope.slice('list:'.length) : null);
	const isList = $derived(listId !== null);

	// "Across all your lists": ONE bounded request, never a crawl. One page of the
	// home timeline, minus what this list already holds. When the page does not reach the
	// window's start the number is a floor and the tile says "at least".
	let elsewhere = $state<Elsewhere | null>(null);
	$effect(() => {
		elsewhere = null;
		if (!browser || !isList || !outcome || $acrossDismissed) return;
		const visit = now;
		const cutoff = visit - parseInt(window, 10) * 3_600_000;
		const keys = untrack(() => new Set(rows.map((r) => r.postKey)));
		let cancelled = false;
		void homePage()
			.then((page) => {
				if (!cancelled) elsewhere = elsewhereOf(page, keys, cutoff, visit);
			})
			.catch(() => {
				// A failed look hides the tile rather than guessing a number.
			});
		return () => {
			cancelled = true;
		};
	});

	const view = $derived(outcome ? buildCatchUp({ rows, outcome, window, now }) : null);

	// The scope card names the stream: a fixed tab by its own word, a list by its title.
	const feedLabel = $derived(
		scope === 'local'
			? $t(I18nTags.catchUp.feed_local)
			: scope === 'public'
				? $t(I18nTags.catchUp.feed_public)
				: scope.startsWith('list:')
					? (label ?? '')
					: $t(I18nTags.catchUp.feed_home)
	);

	// A list's rail checks the list's real roster (one request per visit); home,
	// local and public have none, so "the list" is everyone in the window.
	// The viewer always counts, so an answer to you is marked too.
	let roster = $state<Set<string> | null>(null);
	$effect(() => {
		const id = listId;
		roster = null;
		if (!id) return;
		let stale = false;
		getAccountsInList(id)
			.then((accounts) => {
				if (!stale) roster = new Set(accounts.map((a) => a.id));
			})
			.catch(() => {
				// Fail soft: the window's own people stand in for the roster.
			});
		return () => {
			stale = true;
		};
	});
	// Read once, not as `$auth`: a `$store` read inside this view's deriveds
	// silently stopped it from mounting (no error, blank route). The signed-in
	// account cannot change during one visit; an account switch remounts the view.
	const viewerId = get(auth).currentUserAccount?.id ?? null;
	const members = $derived(
		railMembers(roster ?? (view ? actorsInWindow(view.rows) : []), viewerId)
	);
	const coverage = $derived(view ? coverageOf(view, now) : null);
	const emptyKind = $derived(view ? emptyKindOf(view) : 'none');

	function done() {
		// A real state change: remember when this scope was reconciled.
		markReconciled(scope, now);
		onDone();
	}

	const coverLine = $derived(
		!coverage
			? ''
			: coverage.kind === 'complete'
				? $t(I18nTags.catchUp.covers_complete, { from: clock(coverage.from), to: clock(coverage.to) })
				: coverage.kind === 'partial'
					? $t(I18nTags.catchUp.covers_partial, { from: clock(coverage.from) })
					: $t(I18nTags.catchUp.covers_unknown)
	);

	// Facet, sort and group are component state, not URL state: they are lenses on
	// a frozen visit, so they must not add history entries or survive a reload
	// that would re-fetch a different set. They reset with the visit.
	let viewState: CatchUpViewState = $state({ ...DEFAULT_VIEW_STATE });
	const counts = $derived(facetCounts(view?.rows ?? []));
	// Facet, sort, group over the loaded rows. Never a request.
	const arranged = $derived(view ? arrange(view.rows, viewState, now) : null);

	const tags = $derived(view ? tagsInWindow(view.rows, (r) => statusTagNames(r.payload)) : []);
	const wantedTiles = $derived<TileKind[]>(
		!isList || !view
			? []
			: [
					'list',
					...(tags.length > 0 ? (['trending'] as const) : []),
					...(elsewhere && elsewhere.count > 0 && !$acrossDismissed ? (['across'] as const) : [])
				]
	);
	// Flat waterfall: tiles are lake items between the posts. Grouped or filtered-empty views
	// have no single waterfall, so the same tiles lead in a grid of their own.
	const lake = $derived(arranged && !arranged.blocks ? placeTiles(arranged.rows, wantedTiles) : []);

	function clock(ms: number): string {
		return new Intl.DateTimeFormat($locale, { hour: '2-digit', minute: '2-digit' }).format(ms);
	}

	const summary = $derived(
		view?.range
			? $t(I18nTags.catchUp.summary, {
					posts: $t(I18nTags.catchUp.posts, { count: view.postCount }),
					people: $t(I18nTags.catchUp.people, { count: view.peopleCount }),
					from: clock(view.range.from),
					to: clock(view.range.to)
				})
			: ''
	);
</script>

{#snippet card(row: CatchUpRow<Entity.Status>)}
	{@const status = row.payload}
	<div class="status-card-container masonry-item" data-span={spanColumns(status)}>
		<div class="packer-fill">
			{#if detectEventStatus(status.reblog ?? status)}
				<EventCard {status} />
			{:else}
				<StatusCard {status} rail={railFor(row, members)} />
			{/if}
		</div>
	</div>
{/snippet}

{#snippet tile(kind: TileKind)}
	<div class="masonry-item lake-tile">
		{#if kind === 'list' && view && listId !== null}
			<CatchUpListCard
				label={label ?? ''}
				{listId}
				people={view.people}
				postCount={view.postCount}
				{window}
				middleHours={$settings.catchUpMiddleHours}
				onselect={onSelect}
			/>
		{:else if kind === 'trending'}
			<CatchUpTrendingTile list={label ?? ''} {tags} />
		{:else if kind === 'across' && elsewhere}
			<CatchUpAcrossTile
				list={label ?? ''}
				count={elsewhere.count}
				approximate={elsewhere.approximate}
				{window}
				ondismiss={dismissAcross}
			/>
		{/if}
	</div>
{/snippet}

{#snippet leadTiles()}
	{#if wantedTiles.length > 0}
		<div class="status-cards-container">
			<MasonryGrid fit="waterfall" {maxColumns} rowGap={20} itemCount={wantedTiles.length}>
				{#each wantedTiles as kind (kind)}
					{@render tile(kind)}
				{/each}
			</MasonryGrid>
		</div>
	{/if}
{/snippet}

<div class="timeline">
	<section class="scope" aria-labelledby="catch-up-title">
		<div class="top card-surface">
			<div class="txt">
				<h1 id="catch-up-title">{$t(I18nTags.catchUp.scope_title, { feed: feedLabel })}</h1>
				<p role="status">
					{#if !view}
						{$t(I18nTags.catchUp.loading)}
					{:else}
						{#if summary}{summary}{/if}
						{coverLine}
					{/if}
				</p>
			</div>
			{#if !isList}
				<CatchUpWindowControl {window} middleHours={$settings.catchUpMiddleHours} onselect={onSelect} />
			{/if}
			<button type="button" class="secondary-action" onclick={done}>
				{$t(I18nTags.catchUp.done)}
			</button>
		</div>
	</section>

	{#if view && arranged}
		{#if view.postCount > 0}
			<CatchUpControls bind:state={viewState} {counts} />
			{#if arranged.rows.length === 0}
				{@render leadTiles()}
				<EmptyState compact icon="filter_list_off" title={$t(I18nTags.catchUp.facet_empty)} />
			{:else if arranged.blocks}
				{@render leadTiles()}
				<!-- Grouped: one waterfall per person under a heading. A header tile inside one
				     packer would drift away from its posts (the packer fills the shortest column). -->
				{#each arranged.blocks as block (block.id)}
					<section class="block" aria-label={block.name}>
						<h2 class="block-head">
							{#if block.avatar}<img class="block-av" src={block.avatar} alt="" />{/if}
							<span class="block-name">{block.name}</span>
							<span class="block-count">{$t(I18nTags.catchUp.posts, { count: block.rows.length })}</span>
						</h2>
						<div class="status-cards-container">
							<MasonryGrid fit="waterfall" {maxColumns} rowGap={20} itemCount={block.rows.length}>
								{#each block.rows as row (row.id)}
									{@render card(row)}
								{/each}
							</MasonryGrid>
						</div>
					</section>
				{/each}
			{:else}
				<div class="status-cards-container">
					<MasonryGrid fit="waterfall" {maxColumns} rowGap={20} itemCount={lake.length}>
						{#each lake as item (item.key)}
							{#if item.kind === 'tile'}
								{@render tile(item.tile)}
							{:else}
								{@render card(item.row)}
							{/if}
						{/each}
					</MasonryGrid>
				</div>
			{/if}
		{:else if emptyKind === 'caught-up'}
			{@render leadTiles()}
			<EmptyState icon="notifications_none" title={$t(I18nTags.catchUp.caught_up)} />
		{:else if emptyKind === 'unreadable'}
			{@render leadTiles()}
			<EmptyState
				icon="cloud_off"
				title={$t(I18nTags.catchUp.unreadable)}
				description={view.completeness.reason === 'error'
					? $t(I18nTags.catchUp.failed)
					: $t(I18nTags.catchUp.partial)}
			/>
		{/if}
		{#if !view.completeness.complete}
			{#if view.postCount > 0}
			<p class="status-hint error">
				{view.completeness.reason === 'error'
					? $t(I18nTags.catchUp.failed)
					: $t(I18nTags.catchUp.partial)}
			</p>
			{/if}
		{:else if view.postCount > 0}
			<CatchUpEnd />
		{/if}
	{/if}
</div>

<style>
	.timeline {
		padding: 0 20px;
		background: var(--background);
		min-height: 100svh;
	}
	.scope {
		max-width: var(--content-max-width);
		margin: 0 auto;
		padding: 20px 4px 0;
	}
	.scope .top {
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 16px;
	}
	.txt {
		flex: 1;
		min-width: 0;
	}
	h1 {
		margin: 0;
		font-size: var(--type-section-size);
		font-weight: 700;
		line-height: var(--type-section-leading);
	}
	.txt p {
		margin: 0;
		color: var(--secondary-text);
		font-size: var(--type-small-size);
		line-height: var(--type-small-leading);
	}
	.status-cards-container {
		padding: 20px 4px 0;
	}
	.status-card-container {
		break-inside: avoid;
	}
	.block {
		max-width: var(--content-max-width);
		margin: 20px auto 0;
		padding: 0 4px;
	}
	.block-head {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0;
		padding-bottom: 6px;
		border-bottom: 1px solid var(--border-color);
		font-size: var(--type-section-size);
		font-weight: 700;
		line-height: var(--type-section-leading);
	}
	.block-av {
		width: 24px;
		height: 24px;
		border-radius: 50%;
		object-fit: cover;
	}
	.block-count {
		font-size: var(--type-small-size);
		font-weight: 400;
		color: var(--secondary-text);
	}
	.block .status-cards-container {
		padding-left: 0;
		padding-right: 0;
	}
	.status-hint {
		margin: 24px 0;
		text-align: center;
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}
</style>
