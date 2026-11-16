<script lang="ts">
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import type { Entity } from 'megalodon';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { getTagDetail, getTagTimeline, isDiscoveryPaused } from '$lib/api/discovery';
	import { getRelatedTags } from '$lib/api/tagInsights';
	import { tagHistoryDays, tagHistoryTotal, type TagCounts } from '$lib/tagUsage';
	import { tagFromParam, tagHref } from '$lib/tagLinks';
	import StatusCard from '$lib/components/StatusCard.svelte';
	import HistorySparkline from '$lib/components/HistorySparkline.svelte';
	import MasonryGrid from '$lib/components/MasonryGrid.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { settings, columnCeiling } from '$lib/stores/settings';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * /explore/tags/[tag]: the selected tag, right pane of the explorer. Detail (7-day history),
	 * timeline and the "Also related" co-occurrence list for the tag in the URL.
	 * Related pills are links to the same route the rail links to. All calls
	 * fail soft (GTS answers stubs); with the
	 * discovery circuit open nothing fires, and the layout's notice explains why.
	 * `/explore/tags/#fursuit` still resolves (`tagFromParam` drops the `#`).
	 */
	const tag = $derived(tagFromParam(page.params.tag)?.toLowerCase() ?? '');
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let detail = $state<TagCounts | null>(null);
	let timeline = $state<Entity.Status[]>([]);
	let related = $state<string[]>([]);
	let loading = $state(false);

	/**
	 * Uses over the 7-day history window, or `null` when the server sent no
	 * history at all ("no usage reported" is not "0 uses", see
	 * `$lib/tagUsage`).
	 */
	const totalUses = $derived(tagHistoryTotal(detail));

	$effect(() => {
		if (!browser || !isAuthenticated || !tag) return;
		if (isDiscoveryPaused()) {
			loading = false;
			return;
		}
		loading = true;
		// Drop the previous tag's data, so its count cannot be read against the
		// new tag's name while this one loads.
		detail = null;
		timeline = [];
		related = [];
		let cancelled = false;

		Promise.all([getTagDetail(tag), getTagTimeline(tag, 40), getRelatedTags(tag)])
			.then(([tagDetail, statuses, relatedTags]) => {
				if (cancelled) return;
				detail = tagDetail;
				timeline = statuses;
				related = relatedTags;
			})
			.catch(() => {})
			.finally(() => {
				if (!cancelled) loading = false;
			});

		return () => {
			cancelled = true;
		};
	});
</script>

<svelte:head>
	<title>#{tag}, {APP_NAME}</title>
</svelte:head>

{#if tag}
	<header class="tag-detail card-surface">
		<h2 class="tag-detail-title">#{tag}</h2>
		<div class="tag-detail-meta">
			{#if totalUses !== null}
				<HistorySparkline history={tagHistoryDays(detail)} />
				<span class="tag-uses secondary-read-text-color">
					{$t(I18nTags.explore.tags_uses, { count: totalUses })}
				</span>
			{:else if !loading}
				<!-- No reported history at all: say so instead of a sparkline's
				     placeholder dash beside a made-up zero. -->
				<span class="history-empty secondary-read-text-color">
					{$t(I18nTags.explore.tags_history_empty)}
				</span>
			{/if}
		</div>
		{#if related.length > 0}
			<div class="tag-related">
				<span class="related-label secondary-read-text-color">{$t(I18nTags.statusCard.also_related)}</span>
				{#each related as relatedTag (relatedTag)}
					<a class="related-pill" href={tagHref(relatedTag)}>#{relatedTag}</a>
				{/each}
			</div>
		{/if}
	</header>

	{#if loading}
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
		     1880px window) and narrower as the pane shrinks.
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
{:else}
	<EmptyState icon="tag" title={$t(I18nTags.explore.tags_select_hint)} />
{/if}

<style>
	/* `.card-surface` owns hairline/radius/fill/rest shadow. */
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
	.tag-uses {
		font-size: var(--type-meta-size);
	}
	.history-empty {
		font-size: var(--type-small-size);
	}
	.tag-related {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 8px;
	}
	.related-label {
		font-size: var(--type-small-size);
	}
	.related-pill {
		font-size: var(--type-small-size);
		color: var(--secondary);
		text-decoration: none;
	}
	.related-pill:hover {
		text-decoration: underline;
	}
</style>
