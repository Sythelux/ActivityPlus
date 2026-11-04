<script lang="ts">
	/**
	 * A linked-video tile: thumbnail + play overlay that swaps to an
	 * inline PeerTube `<iframe>` on click. Used two ways:
	 *
	 * - `variant="grid"`: a channel-page tile (its own bordered card).
	 * - `variant="inline"`: the same tile inside a status card's link preview,
	 *   when a PeerTube/`video` link appears in a normal timeline. The parent
	 *   owns the frame, so this variant draws no border.
	 *
	 * Distinct from `ProfileMedia`, which renders *uploaded* media with a
	 * `<video>` element; here the video lives on a PeerTube instance and is
	 * played through its embed URL.
	 */
	import { getFromNowTime } from '$lib/formatter';
	import { formatDuration, formatViews, type PeerTubeVideo } from '$lib/api/peertube';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	let {
		video,
		variant = 'grid'
	}: { video: PeerTubeVideo; variant?: 'grid' | 'inline' | 'featured' } = $props();

	let playing = $state(false);

	const durationLabel = $derived(
		video.isLive || video.durationSeconds <= 0 ? null : formatDuration(video.durationSeconds)
	);
	const viewsLabel = $derived(video.views === null ? null : formatViews(video.views));
	const age = $derived(video.publishedAt ? getFromNowTime(video.publishedAt) : '');
</script>

<article
	class="video-card"
	class:card-surface={variant === 'grid'}
	class:inline={variant === 'inline'}
	class:featured={variant === 'featured'}
>
	{#if playing}
		<div class="player">
			<iframe
				src={video.embedUrl}
				title={video.title}
				allow="autoplay; fullscreen"
				allowfullscreen
				loading="lazy"
			></iframe>
		</div>
		<div class="meta meta-playing">
			<span class="title">{video.title}</span>
			<a class="open-original" href={video.url} target="_blank" rel="noopener noreferrer">
				{$t(I18nTags.groups.video_open_original)}
			</a>
		</div>
	{:else}
		<button
			class="poster"
			type="button"
			onclick={() => (playing = true)}
			aria-label="{$t(I18nTags.groups.video_play)}: {video.title}"
		>
			{#if video.thumbnail}
				<img class="thumb" src={video.thumbnail} alt="" loading="lazy" />
			{/if}
			<span class="scrim"></span>
			<span class="play" aria-hidden="true">
				<span class="material-symbols-outlined">play_arrow</span>
			</span>
			{#if durationLabel}<span class="duration">{durationLabel}</span>{/if}
			{#if video.isLive}<span class="live">Live</span>{/if}
			<span class="source">
				<span class="material-symbols-outlined">movie</span>
				{$t(I18nTags.groups.channel_label)}
			</span>
		</button>
		<div class="meta">
			<span class="title">{video.title}</span>
			<span class="sub">
				{#if viewsLabel}{$t(I18nTags.groups.video_views, { count: viewsLabel })}{/if}
				{#if viewsLabel && age}<span class="dot" aria-hidden="true">·</span>{/if}
				{age}
			</span>
		</div>
	{/if}
</article>

<style>
	.video-card {
		display: flex;
		flex-direction: column;
		/* The grid variant's chrome is `.card-surface`. `inline` and
		   `featured` draw none: the parent owns the frame there. */
		overflow: hidden;
	}
	.video-card.featured .play {
		width: 84px;
		height: 60px;
		border-radius: 6px;
	}
	.video-card.featured .play .material-symbols-outlined {
		font-size: var(--icon-hero);
	}
	.video-card.featured .title {
		font-size: var(--type-title-size);
		-webkit-line-clamp: 3;
		line-clamp: 3;
	}
	.video-card.featured .meta {
		padding: 12px 0 0;
	}

	.poster {
		position: relative;
		display: block;
		width: 100%;
		aspect-ratio: 16 / 9;
		padding: 0;
		border: none;
		background: var(--track);
		cursor: pointer;
		overflow: hidden;
	}
	.thumb {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}
	.scrim {
		position: absolute;
		inset: 0;
		background: linear-gradient(
			180deg,
			rgba(0, 0, 0, 0.18) 0%,
			rgba(0, 0, 0, 0.05) 45%,
			rgba(0, 0, 0, 0.45) 100%
		);
	}
	.play {
		position: absolute;
		inset: 0;
		margin: auto;
		width: 52px;
		height: 38px;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(20, 20, 20, 0.72);
		border-radius: 4px;
		color: #fff;
		transition:
			background var(--motion-fast) var(--ease-out),
			transform var(--motion-fast) var(--ease-out);
	}
	.play .material-symbols-outlined {
		font-size: var(--icon-standard);
	}
	.poster:hover .play {
		background: rgba(219, 68, 55, 0.92);
		transform: scale(1.06);
	}

	.duration {
		position: absolute;
		right: 6px;
		bottom: 6px;
		background: rgba(0, 0, 0, 0.78);
		color: #fff;
		font-size: var(--type-meta-size);
		font-weight: 400;
		line-height: 1;
		padding: 3px 5px;
		border-radius: 2px;
		font-variant-numeric: tabular-nums;
	}
	/* Live video is the Gatherings role, not an error state. */
	.live {
		position: absolute;
		left: 6px;
		bottom: 6px;
		background: var(--area-gatherings);
		color: var(--area-on-fill);
		font-size: var(--type-meta-size);
		font-weight: 400;
		line-height: 1;
		padding: 3px 5px;
		border-radius: 2px;
	}
	.source {
		position: absolute;
		left: 6px;
		top: 6px;
		background: rgba(0, 0, 0, 0.62);
		color: #fff;
		font-size: var(--type-meta-size);
		font-weight: 400;
		line-height: 1;
		padding: 4px 6px 4px 4px;
		border-radius: 2px;
		display: inline-flex;
		align-items: center;
		gap: 3px;
	}
	.source .material-symbols-outlined {
		font-size: var(--icon-inline);
	}

	.player {
		aspect-ratio: 16 / 9;
		background: #0d0d0d;
	}
	.player iframe {
		width: 100%;
		height: 100%;
		border: 0;
		display: block;
	}

	.meta {
		display: flex;
		flex-direction: column;
		gap: 3px;
		padding: 10px 12px;
		min-width: 0;
	}
	.meta-playing {
		flex-direction: row;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
	}
	.title {
		font-size: var(--type-title-size);
		font-weight: 600;
		line-height: var(--type-title-leading);
		color: var(--text);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
		line-clamp: 2;
		overflow: hidden;
		overflow-wrap: anywhere;
	}
	.sub {
		font-size: var(--type-small-size);
		color: var(--secondary-text);
	}
	.dot {
		margin: 0 4px;
		opacity: 0.6;
	}
	.open-original {
		flex-shrink: 0;
		font-size: var(--type-small-size);
		font-weight: 400;
		color: var(--primary);
		white-space: nowrap;
	}
</style>
