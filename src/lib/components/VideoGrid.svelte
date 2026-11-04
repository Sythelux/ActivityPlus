<script lang="ts">
	/**
	 * The video grid for a PeerTube-channel-backed Group. Purely
	 * presentational: the page owns fetching/pagination and passes the state in,
	 * mirroring how the group feed is assembled.
	 */
	import type { PeerTubeVideo } from '$lib/api/peertube';
	import VideoCard from './VideoCard.svelte';
	import EmptyState from './EmptyState.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	let {
		videos,
		featured = null,
		loading = false,
		error = null,
		hasMore = false,
		onLoadMore
	}: {
		videos: PeerTubeVideo[];
		featured?: PeerTubeVideo | null;
		loading?: boolean;
		error?: string | null;
		hasMore?: boolean;
		onLoadMore?: () => void;
	} = $props();
</script>

<section class="video-grid-section">
	{#if featured}
		<section class="featured">
			<div class="featured-head">
				<span class="material-symbols-outlined" aria-hidden="true">play_circle</span>
				<h2 class="featured-title">{$t(I18nTags.groups.channel_latest)}</h2>
			</div>
			<div class="featured-body">
				<VideoCard video={featured} variant="featured" />
			</div>
		</section>
	{/if}

	<h2 class="section-title">{$t(I18nTags.groups.channel_videos)}</h2>

	{#if loading && videos.length === 0}
		<p class="status-hint">{$t(I18nTags.groups.channel_loading)}</p>
	{:else if error && videos.length === 0}
		<p class="status-hint error">{error}</p>
	{:else if videos.length === 0}
		<EmptyState
			icon="video_library"
			title={$t(I18nTags.pageCopy.empty_no_videos_title)}
			description={$t(I18nTags.groups.channel_empty)}
		/>
	{:else}
		<div class="video-grid">
			{#each videos as video (video.id)}
				<VideoCard {video} />
			{/each}
		</div>
		{#if error}
			<p class="status-hint error">{error}</p>
		{/if}
		{#if hasMore}
			<div class="more-row">
				<button class="load-more" type="button" disabled={loading} onclick={onLoadMore}>
					{loading ? $t(I18nTags.groups.channel_loading) : $t(I18nTags.groups.channel_load_more)}
				</button>
			</div>
		{/if}
	{/if}
</section>

<style>
	.video-grid-section {
		min-width: 0;
	}
	.featured {
		margin-bottom: 28px;
	}
	.featured-head {
		display: flex;
		align-items: center;
		gap: 6px;
		margin-bottom: 10px;
	}
	.featured-head .material-symbols-outlined {
		font-size: var(--icon-nav);
		color: var(--secondary, var(--primary));
		/* The badge is `play_circle` at the FILL axis's filled end: the face has
		 * one `play_circle` drawing whose fill is a variation, not a second
		 * glyph name (`play_circle_filled` is the legacy face's spelling). */
		font-variation-settings: 'FILL' 1;
	}
	.featured-title {
		margin: 0;
		font-size: var(--type-title-size);
		font-weight: 600;
		color: var(--text);
	}
	.featured-body {
		max-width: 860px;
	}
	.section-title {
		margin: 0 0 12px;
		font-size: var(--type-section-size);
		font-weight: 700;
		color: var(--text);
	}
	.video-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
		gap: 24px;
	}
	.more-row {
		display: flex;
		justify-content: center;
		margin-top: 24px;
	}
	.load-more {
		border: 1px solid var(--border-color);
		background: var(--dialog-bg);
		color: var(--text);
		font-family: var(--font-family);
		font-size: var(--type-body-size);
		font-weight: 400;
		padding: 8px 20px;
		border-radius: 2px;
		cursor: pointer;
	}
	.load-more:hover:not(:disabled) {
		background: var(--background);
	}
	.load-more:disabled {
		opacity: 0.6;
		cursor: default;
	}
	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}
</style>
