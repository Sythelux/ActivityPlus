<script lang="ts">
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import type { Entity } from 'megalodon';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { getTagDetail, getTagTimeline, isDiscoveryPaused } from '$lib/api/discovery';
	import { tagHistoryTotal, type TagCounts } from '$lib/tagUsage';
	import { getRelatedTags } from '$lib/api/tagInsights';
	import StatusCard from '$lib/components/StatusCard.svelte';
	import RateLimitNotice from '$lib/components/RateLimitNotice.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * /tags/[tag]: the hashtag page the bandage and every hashtag pill link
	 * to (issue #53: they 404'd because only /explore/tags existed). One tag:
	 * detail (7-day history → uses count), its timeline, and the "Also
	 * related" co-occurrence list. All calls fail soft (GTS answers stubs,
	 * see learnings/servers.md); rate-limited loads serve empty with the shared
	 * notice and fire nothing further.
	 */
	const tag = $derived((page.params.tag ?? '').replace(/^#/, '').toLowerCase());
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let detail = $state<TagCounts | null>(null);
	let timeline = $state<Entity.Status[]>([]);
	let related = $state<string[]>([]);
	let loading = $state(false);
	let rateLimited = $state(false);

	/**
	 * Uses over the 7-day history window, or `null` when the server sent no
	 * history at all (#163: "no usage reported" is not "0 uses", see
	 * `$lib/tagUsage`).
	 */
	const totalUses = $derived(tagHistoryTotal(detail));

	$effect(() => {
		if (!browser || !isAuthenticated || !tag) return;
		rateLimited = isDiscoveryPaused();
		if (rateLimited) {
			loading = false;
			return;
		}
		loading = true;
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
				rateLimited = isDiscoveryPaused();
			})
			.catch(() => {
				if (cancelled) return;
				rateLimited = isDiscoveryPaused();
			})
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

<div class="page-frame page-frame--tight">
	{#if !isAuthenticated}
		<EmptyState tone="signedOut" title={$t(I18nTags.explore.sign_in)} />
	{:else}
		{#if rateLimited}
			<div class="notice-row">
				<RateLimitNotice empty={timeline.length === 0 && !loading} />
			</div>
		{/if}

		<header class="tag-header card-surface">
			<h1 class="tag-title primary-read-text-color">#{tag}</h1>
			<div class="tag-meta secondary-read-text-color">
				{#if totalUses !== null}
					{$t(I18nTags.explore.tags_uses, { count: totalUses })}
				{:else if !loading}
					<!-- A server that reports no history has no count to give: say that,
					     instead of "0 uses" (#163). -->
					{$t(I18nTags.explore.tags_history_empty)}
				{/if}
			</div>
			{#if related.length > 0}
				<div class="tag-related">
					<span class="related-label secondary-read-text-color">{$t(I18nTags.statusCard.also_related)}</span>
					{#each related as relatedTag (relatedTag)}
						<a class="related-pill" href={`/tags/${encodeURIComponent(relatedTag)}`}>#{relatedTag}</a>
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
				compact
			/>
		{:else}
			<div class="tag-statuses">
				{#each timeline as status (status.id)}
					<StatusCard {status} />
				{/each}
			</div>
		{/if}
	{/if}
</div>

<style>
	.notice-row {
		margin-bottom: 16px;
		max-width: 720px;
	}

	/* `.card-surface` owns hairline/radius/fill/rest shadow (#105); the 530px
	   measure is the tag band's own role. */
	.tag-header {
		max-width: 530px;
		padding: 14px 16px;
		margin-bottom: 16px;
	}

	.tag-title {
		margin: 0;
		font-size: var(--type-title-size);
		font-weight: 600;
	}

	.tag-meta {
		font-size: var(--type-meta-size);
		margin-top: 4px;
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

	.tag-statuses {
		display: flex;
		flex-direction: column;
		gap: 16px;
		max-width: 530px;
	}
</style>