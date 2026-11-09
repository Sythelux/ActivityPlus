<script lang="ts">
	/**
	 * Inline post video. Replaces the browser's native
	 * `<video controls>` so every browser shows the same player: a poster with
	 * the house play button (`VideoCard`'s dark rounded rect) before play, then
	 * a flat control bar that hides while the pointer is idle.
	 *
	 * `gifv` never comes here: it stays a chrome-less muted loop in StatusCard.
	 */
	import type { Entity } from 'megalodon';
	import { formatDuration } from '$lib/api/peertube';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	let {
		media,
		single = false,
		aspect
	}: {
		media: Entity.Attachment;
		/** Single-media layout: natural aspect ratio instead of a square grid cell. */
		single?: boolean;
		aspect?: string;
	} = $props();

	/** Idle time before the control bar fades while playing. */
	const CONTROLS_IDLE_MS = 2000;
	const SEEK_STEP_S = 5;

	let videoEl = $state<HTMLVideoElement | null>(null);
	let rootEl = $state<HTMLDivElement | null>(null);
	let started = $state(false);
	let paused = $state(true);
	let currentTime = $state(0);
	let duration = $state(0);
	let volume = $state(1);
	let muted = $state(false);
	let idle = $state(false);
	let fullscreen = $state(false);
	let idleTimer: ReturnType<typeof setTimeout> | null = null;

	/** Known before load from the server's metadata, so the chip shows on the poster. */
	const metaDuration = $derived(media.meta?.original?.duration ?? media.meta?.duration ?? 0);
	const shownDuration = $derived(duration || metaDuration);
	const progress = $derived(shownDuration > 0 ? (currentTime / shownDuration) * 100 : 0);
	const controlsHidden = $derived(started && !paused && idle);

	function wake(): void {
		idle = false;
		if (idleTimer) clearTimeout(idleTimer);
		idleTimer = setTimeout(() => (idle = true), CONTROLS_IDLE_MS);
	}

	$effect(() => () => {
		if (idleTimer) clearTimeout(idleTimer);
	});

	function togglePlay(): void {
		const v = videoEl;
		if (!v) return;
		// The poster button disappears on first play, which would drop focus to
		// <body>; hand it to the player so the shortcuts work right away.
		if (!started) rootEl?.focus({ preventScroll: true });
		started = true;
		if (v.paused) void v.play();
		else v.pause();
		wake();
	}

	function seekTo(seconds: number): void {
		if (!videoEl || !shownDuration) return;
		videoEl.currentTime = Math.min(Math.max(seconds, 0), shownDuration);
		wake();
	}

	function toggleMute(): void {
		if (!videoEl) return;
		videoEl.muted = !videoEl.muted;
		if (!videoEl.muted && videoEl.volume === 0) videoEl.volume = 0.5;
	}

	function toggleFullscreen(): void {
		if (!rootEl) return;
		if (document.fullscreenElement) void document.exitFullscreen();
		else void rootEl.requestFullscreen();
	}

	/**
	 * Chromium never focuses a <video> without native controls, so the
	 * keyboard shortcuts would go to <body>; the player root takes focus on
	 * any press that doesn't land on a control of its own.
	 */
	function focusRoot(e: PointerEvent): void {
		if ((e.target as HTMLElement).closest('button, input')) return;
		rootEl?.focus({ preventScroll: true });
	}

	function onKeydown(e: KeyboardEvent): void {
		const target = e.target as HTMLElement;
		// Range inputs own their own arrow keys; a focused button owns Space/Enter.
		if (target.tagName === 'INPUT' && e.key.startsWith('Arrow')) return;
		if (target.tagName === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
		const key = e.key.toLowerCase();
		if (key === ' ' || key === 'k') togglePlay();
		else if (key === 'arrowleft') seekTo(currentTime - SEEK_STEP_S);
		else if (key === 'arrowright') seekTo(currentTime + SEEK_STEP_S);
		else if (key === 'm') toggleMute();
		else if (key === 'f') toggleFullscreen();
		else return;
		e.preventDefault();
		e.stopPropagation();
	}
</script>

<svelte:document onfullscreenchange={() => (fullscreen = document.fullscreenElement === rootEl)} />

<!-- data-no-nav: a click anywhere in the player never opens the post detail. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="video-player media-item"
	class:single
	class:fullscreen
	class:hide-cursor={controlsHidden}
	style:aspect-ratio={single ? aspect : undefined}
	bind:this={rootEl}
	data-no-nav
	onclick={(e) => e.stopPropagation()}
	tabindex="-1"
	onpointermove={wake}
	onpointerdown={focusRoot}
	onkeydown={onKeydown}
>
	<!-- svelte-ignore a11y_media_has_caption -->
	<video
		bind:this={videoEl}
		bind:paused
		bind:currentTime
		bind:duration
		bind:volume
		bind:muted
		src={media.url}
		poster={media.preview_url ?? undefined}
		preload="metadata"
		playsinline
		aria-label={media.description ?? undefined}
		onclick={togglePlay}
		onended={() => (idle = false)}
	></video>

	{#if !started}
		<button
			class="poster-play"
			type="button"
			aria-label={$t(I18nTags.statusCard.video_play)}
			onclick={togglePlay}
		>
			<span class="play" aria-hidden="true">
				<span class="material-symbols-outlined">play_arrow</span>
			</span>
			{#if metaDuration > 0}
				<span class="duration">{formatDuration(metaDuration)}</span>
			{/if}
		</button>
	{:else}
		<div class="controls" class:hidden={controlsHidden} onfocusin={wake}>
			<button
				class="ctl"
				type="button"
				aria-label={$t(paused ? I18nTags.statusCard.video_play : I18nTags.statusCard.video_pause)}
				title={$t(paused ? I18nTags.statusCard.video_play : I18nTags.statusCard.video_pause)}
				onclick={togglePlay}
			>
				<span class="material-symbols-outlined">{paused ? 'play_arrow' : 'pause'}</span>
			</button>
			<input
				class="seek"
				type="range"
				name="seek"
				min="0"
				max={shownDuration || 0}
				step="0.1"
				value={currentTime}
				style:--fill="{progress}%"
				aria-label={$t(I18nTags.statusCard.video_seek)}
				oninput={(e) => seekTo(Number((e.currentTarget as HTMLInputElement).value))}
			/>
			<span class="time">{formatDuration(currentTime)} / {formatDuration(shownDuration)}</span>
			<button
				class="ctl"
				type="button"
				aria-label={$t(muted ? I18nTags.statusCard.video_unmute : I18nTags.statusCard.video_mute)}
				title={$t(muted ? I18nTags.statusCard.video_unmute : I18nTags.statusCard.video_mute)}
				onclick={toggleMute}
			>
				<span class="material-symbols-outlined">
					{muted || volume === 0 ? 'volume_off' : volume < 0.5 ? 'volume_down' : 'volume_up'}
				</span>
			</button>
			<input
				class="volume"
				type="range"
				name="volume"
				min="0"
				max="1"
				step="0.05"
				value={muted ? 0 : volume}
				style:--fill="{(muted ? 0 : volume) * 100}%"
				aria-label={$t(I18nTags.statusCard.video_volume)}
				oninput={(e) => {
					volume = Number((e.currentTarget as HTMLInputElement).value);
					muted = volume === 0;
				}}
			/>
			<button
				class="ctl"
				type="button"
				aria-label={$t(fullscreen ? I18nTags.statusCard.video_exit_fullscreen : I18nTags.statusCard.video_fullscreen)}
				title={$t(fullscreen ? I18nTags.statusCard.video_exit_fullscreen : I18nTags.statusCard.video_fullscreen)}
				onclick={toggleFullscreen}
			>
				<span class="material-symbols-outlined">{fullscreen ? 'fullscreen_exit' : 'fullscreen'}</span>
			</button>
		</div>
	{/if}
</div>

<style>
	.video-player {
		position: relative;
		background: #000;
		overflow: hidden;
		cursor: default;
	}
	.video-player:focus {
		outline: none;
	}
	.video-player.hide-cursor {
		cursor: none;
	}
	video {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
		cursor: pointer;
	}
	.video-player:not(.single) video {
		object-fit: cover;
	}
	.video-player.fullscreen video {
		object-fit: contain;
	}

	/* ---- poster: VideoCard's house play button + duration chip ---- */
	.poster-play {
		position: absolute;
		inset: 0;
		padding: 0;
		border: none;
		background: rgba(0, 0, 0, 0.12);
		cursor: pointer;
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
		transition: background var(--motion-fast) var(--ease-out);
	}
	.play .material-symbols-outlined {
		font-size: var(--icon-standard);
	}
	.poster-play:hover .play,
	.poster-play:focus-visible .play {
		background: var(--secondary);
	}
	.poster-play:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: -2px;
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

	/* ---- flat control bar ---- */
	.controls {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 18px 8px 4px;
		background: linear-gradient(transparent, rgba(0, 0, 0, 0.72));
		color: #fff;
		font-size: var(--type-small-size);
		transition: opacity var(--motion-fast) var(--ease-out);
	}
	.controls.hidden {
		opacity: 0;
		pointer-events: none;
	}
	.ctl {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		padding: 0;
		border: none;
		border-radius: 2px;
		background: none;
		color: inherit;
		cursor: pointer;
		flex-shrink: 0;
	}
	.ctl .material-symbols-outlined {
		font-size: var(--icon-standard);
	}
	.ctl:hover {
		background: rgba(255, 255, 255, 0.14);
	}
	.ctl:focus-visible,
	.seek:focus-visible,
	.volume:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: 1px;
	}
	.time {
		flex-shrink: 0;
		font-variant-numeric: tabular-nums;
		opacity: 0.9;
	}

	/* Flat 2013 track: a 3px rail filled with the accent up to --fill. */
	.seek,
	.volume {
		appearance: none;
		height: 14px;
		margin: 0;
		background: linear-gradient(var(--secondary), var(--secondary)) left center / var(--fill, 0%) 3px no-repeat,
			linear-gradient(rgba(255, 255, 255, 0.35), rgba(255, 255, 255, 0.35)) center / 100% 3px no-repeat;
		cursor: pointer;
	}
	.seek {
		flex: 1;
		min-width: 40px;
	}
	.volume {
		width: 56px;
		flex-shrink: 0;
	}
	.seek::-webkit-slider-thumb,
	.volume::-webkit-slider-thumb {
		appearance: none;
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: #fff;
	}
	.seek::-moz-range-thumb,
	.volume::-moz-range-thumb {
		width: 10px;
		height: 10px;
		border: none;
		border-radius: 50%;
		background: #fff;
	}
	.seek::-moz-range-track,
	.volume::-moz-range-track {
		background: transparent;
	}

	/* Narrow grid cells: drop the volume slider first, then the time. */
	@container (max-width: 260px) {
		.volume {
			display: none;
		}
	}
	@container (max-width: 180px) {
		.time {
			display: none;
		}
	}
	.video-player {
		container-type: inline-size;
	}
</style>
