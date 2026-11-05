<script lang="ts">
	import { browser } from '$app/environment';
	import type { Entity } from 'megalodon';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { getTrendingTags, getTagDetail, getTagTimeline, isDiscoveryPaused } from '$lib/api/discovery';
	import { tagHistoryDays, tagHistoryTotal, type TagCounts } from '$lib/tagUsage';
	import StatusCard from '$lib/components/StatusCard.svelte';
	import HistorySparkline from '$lib/components/HistorySparkline.svelte';
	import MasonryGrid from '$lib/components/MasonryGrid.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import RateLimitNotice from '$lib/components/RateLimitNotice.svelte';
	import { settings, columnCeiling } from '$lib/stores/settings';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * Trending tags (/explore/tags): issue #49.
	 *
	 * Two-pane explorer (2013 the old network style): the left rail lists trending
	 * tags with a 7-day usage sparkline and total uses; picking one loads its
	 * detail (`GET /api/v1/tags/:id`, `history[]`) and timeline
	 * (`GET /api/v1/timelines/tag/:tag`) on the right. All calls fail soft,
	 * GTS answers `[]` stubs / NotImplementedError and we render empty states.
	 * When the discovery circuit breaker is open (429 cooldown), no further
	 * tag/detail/timeline requests fire and a non-blocking notice explains why.
	 */
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let tags = $state<TagCounts[]>([]);
	// Start as loading so first paint never flashes the empty list (see Hot).
	let tagsLoading = $state(true);
	let tagsError = $state<string | null>(null);
	let rateLimited = $state(false);

	let selected = $state<string | null>(null);
	let detail = $state<TagCounts | null>(null);
	let timeline = $state<Entity.Status[]>([]);
	let timelineLoading = $state(false);

	/**
	 * The selected tag's 7-day total, or `null` when the server sent no history
	 * at all (#163: the two are different, a server that does not report usage
	 * must not be shown as "0 uses", see `$lib/tagUsage`).
	 */
	const detailTotal = $derived(tagHistoryTotal(detail));

	$effect(() => {
		if (!browser || !isAuthenticated) return;
		let cancelled = false;
		rateLimited = isDiscoveryPaused();
		if (rateLimited) {
			// Circuit open: keep whatever we already listed, fire nothing.
			tagsLoading = false;
			return;
		}
		tagsLoading = true;
		tagsError = null;

		getTrendingTags(20)
			.then((list) => {
				if (cancelled) return;
				tags = list;
				rateLimited = isDiscoveryPaused();
				if (list.length > 0 && selected === null) void selectTag(list[0].name);
			})
			.catch((err: unknown) => {
				if (cancelled) return;
				rateLimited = isDiscoveryPaused();
				if (!rateLimited) tagsError = err instanceof Error ? err.message : String(err);
			})
			.finally(() => {
				if (!cancelled) tagsLoading = false;
			});

		return () => {
			cancelled = true;
		};
	});

	/** Select a tag: fetch detail + timeline in parallel, fail soft (bails when rate-limited). */
	async function selectTag(name: string): Promise<void> {
		selected = name;
		if (isDiscoveryPaused()) {
			rateLimited = true;
			timelineLoading = false;
			return;
		}
		timelineLoading = true;
		// Drop the previous tag's detail, so its count cannot be read against the
		// new tag's name while this one loads.
		detail = null;
		const clean = name.replace(/^#/, '');
		try {
			const [tagDetail, statuses] = await Promise.all([
				getTagDetail(clean),
				getTagTimeline(clean, 40)
			]);
			rateLimited = isDiscoveryPaused();
			if (selected !== clean && selected !== name) return; // user moved on
			detail = tagDetail;
			timeline = statuses;
		} catch {
			rateLimited = isDiscoveryPaused();
			if (selected === clean || selected === name) {
				detail = null;
				timeline = [];
			}
		} finally {
			if (selected === clean || selected === name) timelineLoading = false;
		}
	}
</script>

<svelte:head>
	<title>{$t(I18nTags.explore.tags_title)}, {APP_NAME}</title>
</svelte:head>

<div class="page-frame page-frame--tight">
	{#if !isAuthenticated}
		<EmptyState tone="signedOut" title={$t(I18nTags.explore.sign_in)} />
	{:else}
		<PageHeader description={$t(I18nTags.explore.tags_sub)} />

		{#if rateLimited}
			<div class="notice-row">
				<RateLimitNotice empty={tags.length === 0 && !tagsLoading} />
			</div>
		{/if}

		<div class="two-pane">
			<!-- Left rail: trending tag list -->
			<aside class="pane list-pane card-surface" aria-label={$t(I18nTags.explore.tags_title)}>
				{#if tagsLoading}
					<EmptyState tone="loading" title={$t(I18nTags.explore.tags_loading)} compact />
				{:else if tagsError && !rateLimited}
					<EmptyState tone="error" title={$t(I18nTags.common.error)} description={tagsError} compact />
				{:else if tags.length === 0}
					{#if !rateLimited}
						<EmptyState
							icon="tag"
							title={$t(I18nTags.pageCopy.empty_no_tags_title)}
							description={$t(I18nTags.explore.tags_empty)}
							compact
						/>
					{/if}
				{:else}
					<ul class="tag-list">
						{#each tags as tag (tag.name)}
							{@const total = tagHistoryTotal(tag)}
							<li>
								<button
									class="tag-row"
									class:active={selected === tag.name}
									type="button"
									onclick={() => void selectTag(tag.name)}
									aria-current={selected === tag.name ? 'true' : undefined}
								>
									<span class="tag-name primary-read-text-color">#{tag.name}</span>
									<span class="tag-meta">
										<!-- A tag with no reported history shows no count at all: "0 uses"
										     beside "No history yet" contradicted itself (#163). -->
										{#if total !== null}
											<span
												class="tag-uses secondary-read-text-color"
												title={$t(I18nTags.explore.tags_uses, { count: total })}
											>
												{$t(I18nTags.explore.tags_uses_compact, { count: total })}
											</span>
											<HistorySparkline history={tagHistoryDays(tag)} />
										{/if}
									</span>
									<span class="material-symbols-outlined tag-arrow secondary-read-text-color" aria-hidden="true">
										chevron_right
									</span>
								</button>
							</li>
						{/each}
					</ul>
				{/if}
			</aside>

			<!-- Right pane: tag detail + timeline -->
			<section class="pane detail-pane">
				{#if selected === null}
					<EmptyState icon="tag" title={$t(I18nTags.explore.tags_select_hint)} />
				{:else}
					<header class="tag-detail card-surface">
						<h2 class="tag-detail-title">#{selected}</h2>
						<div class="tag-detail-meta">
							{#if detailTotal !== null}
								<HistorySparkline history={tagHistoryDays(detail)} />
								<span class="tag-uses secondary-read-text-color">
									{$t(I18nTags.explore.tags_uses, { count: detailTotal })}
								</span>
							{:else if !timelineLoading}
								<!-- No reported history at all: say so instead of a sparkline's
								     placeholder dash beside a made-up zero (#163). -->
								<span class="history-empty secondary-read-text-color">
									{$t(I18nTags.explore.tags_history_empty)}
								</span>
							{/if}
						</div>
					</header>

					{#if timelineLoading}
						<EmptyState tone="loading" title={$t(I18nTags.explore.tag_timeline_loading)} />
					{:else if timeline.length === 0}
						<EmptyState
							icon="tag"
							title={$t(I18nTags.pageCopy.empty_no_tag_posts_title)}
							description={$t(I18nTags.explore.tag_timeline_empty)}
							level={3}
						/>
					{:else}
						<!-- Same newspaper packer as the stream: the detail pane is a
						     waterfall at its ~1485px width (three columns of 479 on a
						     1880px window) and narrower as the pane shrinks (#162).
						     `fit="waterfall"` hands the width rule to `$lib/waterfall`,
						     so the tiles render at exactly the width the packer
						     positioned them with, the local `max-width` that used to
						     clamp every tile to 530px inside a 730.5px column is gone. -->
						<MasonryGrid
							itemCount={timeline.length}
							fit="waterfall"
							maxColumns={columnCeiling($settings.maximumNumberOfColumnsInMultiLineMode)}
						>
							{#each timeline as status (status.id)}
								<div class="masonry-item">
									<StatusCard {status} />
								</div>
							{/each}
						</MasonryGrid>
					{/if}
				{/if}
			</section>
		</div>
	{/if}
</div>

<style>
	.notice-row {
		margin-bottom: 16px;
		max-width: 720px;
	}

	.two-pane {
		display: grid;
		grid-template-columns: minmax(240px, 320px) minmax(0, 1fr);
		gap: 20px;
		align-items: start;
	}
	@media (max-width: 720px) {
		.two-pane {
			grid-template-columns: 1fr;
		}
	}

	/* Card chrome is `.card-surface` (#105). Only the list pane is a card; the
	   detail pane is the page's own column and stays bare. */
	.list-pane {
		padding: 8px 0;
		position: sticky;
		top: var(--shell-offset); /* below Topbar + Menubar, from the one sum */
		max-height: calc(100vh - 148px); /* fallback: no dvh support */
		max-height: calc(100dvh - 148px);
		overflow-y: auto;
	}
	.detail-pane {
		padding: 0;
	}

	.tag-list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.tag-row {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		padding: 10px 14px;
		border: none;
		background: none;
		cursor: pointer;
		text-align: left;
		font-family: var(--font-family);
		transition: background var(--motion-fast) var(--ease-out);
	}
	.tag-row:hover {
		background: color-mix(in srgb, var(--text) 5%, transparent);
	}
	.tag-row.active {
		background: color-mix(in srgb, var(--primary) 8%, transparent);
	}
	.tag-name {
		font-size: var(--type-button-size);
		font-weight: 600;
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.tag-meta {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-shrink: 0;
	}
	.tag-uses {
		font-size: var(--type-meta-size);
	}
	.tag-arrow {
		font-size: var(--icon-nav);
		flex-shrink: 0;
	}

	/* `.card-surface` owns hairline/radius/fill/rest shadow (#105). */
	.tag-detail {
		padding: 14px 16px;
		margin-bottom: 16px;
	}
	.tag-detail-title {
		margin: 0;
		font-size: var(--type-title-size);
		font-weight: 600;
		color: var(--text);
	}
	.tag-detail-meta {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 6px;
	}
	.history-empty {
		font-size: var(--type-small-size);
	}
</style>
