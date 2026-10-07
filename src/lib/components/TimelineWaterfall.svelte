<script lang="ts">
	import { browser } from '$app/environment';
	import type { Entity, WebSocketInterface } from 'megalodon';
	// Type-only: masonry-layout touches `window` at import time, so it can only
	// be loaded (dynamically) in the browser, never during SSR.
	import type Masonry from 'masonry-layout';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { getHomeTimeline, getListTimeline, getLocalTimeline, getPublicTimeline, openStream } from '$lib/api';
	import { composerTrigger } from '$lib/stores/composerTrigger';
	import { composerDraft } from '$lib/stores/composerDraft';
	import { activeStreamLink, activeVideoProvider, callRoute } from '$lib/api/gatherings';
	import StatusCard from '$lib/components/StatusCard.svelte';
	import ComposerCard from '$lib/components/ComposerCard.svelte';
	import NewPostsNotice from '$lib/components/NewPostsNotice.svelte';
	import { COMPOSER_MORPH_MS } from '$lib/motion';
	import { STATUS_CARD_MAX_WIDTH, STATUS_CARD_MIN_WIDTH, TIMELINE_WATER_FALL_GUTTER } from '$lib/constants';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	let {
		kind = 'home',
		listId = ''
	}: {
		kind?: 'home' | 'public' | 'local' | 'list';
		/** The list (circle) id to render when `kind` is 'list'. */
		listId?: string;
	} = $props();

	const isAuthenticated = $derived(Boolean($auth.accessToken));

	// Timeline display preferences from the settings page (src/routes/settings).
	// Defaults when unset: multi-line on, capped at the store's default (3).
	const multiLineMode = $derived($settings.multiLineMode);
	const maxColumns = $derived($settings.maximumNumberOfColumnsInMultiLineMode);

	/**
	 * Masonry span helper, determines how many columns a card spans.
	 * span-3: >= 3000 chars plain text OR any image >= 3:1 aspect ratio
	 * span-2: >= 500 chars plain text OR (>= 2 images AND any >= 2:1 aspect ratio)
	 * span-1: everything else
	 */
	function stripHtml(html: string): string {
		return html.replace(/<[^>]*>/g, '');
	}
	function spanClass(status: Entity.Status): string {
		const target = status.reblog ?? status;
		const textLen = stripHtml(target.content).length;
		const images = target.media_attachments.filter((m) => m.type === 'image');
		const hasWide3 = images.some((m) => {
			const o = m.meta?.original;
			return o?.width != null && o.height != null && o.width / o.height >= 3;
		});
		const hasWide2 = images.some((m) => {
			const o = m.meta?.original;
			return o?.width != null && o.height != null && o.width / o.height >= 2;
		});

		if (textLen >= 3000 || hasWide3) return 'span-3';
		if (textLen >= 500 || (images.length >= 2 && hasWide2)) return 'span-2';
		return '';
	}

	const labels = $derived<Record<'home' | 'public' | 'local' | 'list', { loading: string; empty: string }>>({
		home: {
			loading: $t(I18nTags.timeLines.loading_home),
			empty: $t(I18nTags.timeLines.empty_home)
		},
		public: {
			loading: $t(I18nTags.timeLines.loading_public),
			empty: $t(I18nTags.timeLines.empty_public)
		},
		local: {
			loading: $t(I18nTags.timeLines.loading_local),
			empty: $t(I18nTags.timeLines.empty_local)
		},
		list: {
			loading: $t(I18nTags.timeLines.loading_list),
			empty: $t(I18nTags.timeLines.empty_list)
		}
	});

	let statuses: Entity.Status[] = $state([]);
	let loading: boolean = $state(false);
	let error: string | null = $state(null);

	// --- Realtime streaming (ported from src.bak/pages-components/timelines/edit-status.ts
	// + NewStatusNoticeButton.vue) ---
	// Statuses received via the stream while the user was scrolled down. They
	// sit behind the "N new posts" notice until the user clicks it (or scrolls
	// back to the top). Non-reactive state would be fine, but the notice
	// button renders from it, so it must be reactive.
	let pendingStatuses: Entity.Status[] = $state([]);
	// Every status id we have seen (rendered or buffered), guards against
	// duplicate inserts from the stream, the fetch, and notice clicks. Read
	// only inside event handlers, so a plain Set is enough.
	let knownStatusIds = new Set<string>();

	// Within this many pixels of the top, new streamed statuses are prepended
	// immediately; below it they are buffered behind the notice (2013 reference
	// behavior: the notice exists so the user is not yanked mid-scroll).
	const NEW_POSTS_TOP_THRESHOLD = 120;

	let collapsedComposerEl = $state<HTMLDivElement | null>(null);
	// Sharebox morph state, driven by ComposerCard (docs/Animations.md → "Sharebox morph").
	let composing = $state(false);
	let composerSlotRemoved = $state(false);
	let composerSlotHidden = $state(false);
	// The status the user just shared gets an entrance animation once.
	let justPostedId = $state<string | null>(null);
	let masonry: Masonry | null = null;

	// The whole page dims, not just the timeline column (video 00:33).
	$effect(() => {
		if (!browser) return;
		document.body.classList.toggle('composing', composing);
		return () => document.body.classList.remove('composing');
	});

	function relayout(): void {
		masonry?.reloadItems?.();
		masonry?.layout?.();
	}

	function onPosted(status: Entity.Status): void {
		if (!knownStatusIds.has(status.id)) {
			knownStatusIds.add(status.id);
			statuses = [status, ...statuses];
		}
		justPostedId = status.id;
	}

	let containerEl = $state<HTMLDivElement | null>(null);
	// The waterfall measures the ACTUAL width of its own wrapper (the timeline
	// root), not `documentWidth - drawer`: the shell now centers a max-width
	// container, and the masonry must fit inside it. The root element is a
	// plain block whose width tracks the centered container, so measuring it
	// gives the true available width regardless of drawer/sidebar geometry.
	let rootEl = $state<HTMLElement | null>(null);
	let containerWidth: number = $state(0);

	// Track if masonry-layout is available (lazy-loaded)
	let masonryReady = $state(false);

	const contentAreaWidth = $derived(containerWidth);

	// --- Waterfall geometry (ported from src.bak/pages/timelines/index.vue) ---
	function getFitStatusWidth(containerWidth: number, lineCount: number): number {
		return (containerWidth - (lineCount - 1) * TIMELINE_WATER_FALL_GUTTER) / lineCount;
	}

	function calcFitWaterFallLineCount(containerWidth: number, testLineCount: number): number {
		if (testLineCount <= 1) return 1;
		const testWidth = getFitStatusWidth(containerWidth, testLineCount);
		if (testWidth > STATUS_CARD_MIN_WIDTH) return testLineCount;
		return calcFitWaterFallLineCount(containerWidth, testLineCount - 1);
	}

	// The number of columns the timeline currently fits into (1 = single column).
	// Multi-line mode honors the settings page's column cap; single-line mode
	// always renders one centered column (max-width 530px), like the old app.
	const waterfallLineCount = $derived(
		multiLineMode
			? calcFitWaterFallLineCount(contentAreaWidth - TIMELINE_WATER_FALL_GUTTER * 2, maxColumns)
			: 1
	);

	const statusCardMultiLineFinalWidth = $derived(
		Math.min(
			getFitStatusWidth(contentAreaWidth - TIMELINE_WATER_FALL_GUTTER * 2, waterfallLineCount),
			STATUS_CARD_MAX_WIDTH
		)
	);

	const containerStyle = $derived(
		waterfallLineCount === 1
			? `max-width:${STATUS_CARD_MAX_WIDTH}px;`
			: `width:${statusCardMultiLineFinalWidth * waterfallLineCount +
					TIMELINE_WATER_FALL_GUTTER * (waterfallLineCount - 1)}px;`
	);

	// Each masonry item gets an explicit width in multi-column mode; single-column
	// cards just centre inside the capped container (max-width 530px).
	const cardStyle = $derived(
		waterfallLineCount === 1 ? '' : `width:${statusCardMultiLineFinalWidth}px;`
	);
	// --- end waterfall geometry ---

	// Measure the timeline root on mount and whenever it resizes (window
	// resize, sidebar/menu changes, font zoom…). ResizeObserver on the
	// UNCONSTRAINED root element, the grid container's own width is derived
	// from this measurement, so observing the grid itself would loop.
	$effect(() => {
		if (!browser || !rootEl) return;
		const measure = () => {
			containerWidth = rootEl?.getBoundingClientRect().width ?? 0;
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(rootEl);
		return () => observer.disconnect();
	});

	// Re-instantiate masonry whenever its dependencies change (items appear,
	// column width changes on resize). destroy() on teardown. masonry-layout is
	// imported lazily here so it never loads during SSR (it reads `window` at
	// module load, which crashes the server render).
	$effect(() => {
		if (!browser || !containerEl) return;
		void statuses.length;
		void statusCardMultiLineFinalWidth;

		let cancelled = false;
		let instance: Masonry | null = null;

		import('masonry-layout').then(({ default: MasonryCtor }) => {
			if (cancelled || !containerEl) return;
			masonryReady = true;
			instance = new MasonryCtor(containerEl, {
				itemSelector: '.status-card-container',
				gutter: TIMELINE_WATER_FALL_GUTTER,
				// Explicit: without it masonry measures the FIRST item, the composer
				// slot, which is display:none while the sharebox is open.
				columnWidth: waterfallLineCount === 1 ? undefined : statusCardMultiLineFinalWidth,
				percentPosition: true,
				// Same duration as the sharebox morph so the feed glides with it;
				// the stagger makes the top cards move first (easing set in CSS).
				transitionDuration: `${COMPOSER_MORPH_MS}ms`,
				stagger: 12,
				initLayout: false
			});
			masonry = instance;
			instance.reloadItems?.();
			instance.layout?.();
		});

		return () => {
			cancelled = true;
			instance?.destroy?.();
			if (masonry === instance) masonry = null;
			instance = null;
		};
	});

	$effect(() => {
		// The token only exists in localStorage (client). Never fetch during SSR.
		if (!browser) return;
		if (!isAuthenticated) return;
		if (kind === 'list' && !listId) return;

		const fetchTimeline =
			kind === 'list'
				? () => getListTimeline(listId)
				: kind === 'public'
					? getPublicTimeline
					: kind === 'local'
						? getLocalTimeline
						: getHomeTimeline;

		let cancelled = false;
		loading = true;
		error = null;

		fetchTimeline()
			.then((list: Entity.Status[]) => {
				if (cancelled) return;
				// Merge anything the stream delivered while the fetch was in
				// flight (buffered pending + already-prepended statuses) ahead
				// of the fetched snapshot, deduped by id so a status can never
				// appear twice, the newest copy wins (first occurrence).
				const merged = [...pendingStatuses, ...statuses, ...list];
				const seen = new Set<string>();
				statuses = merged.filter((s) => {
					if (seen.has(s.id)) return false;
					seen.add(s.id);
					return true;
				});
				knownStatusIds = new Set(statuses.map((s) => s.id));
				pendingStatuses = [];
			})
			.catch((err: unknown) => {
				if (cancelled) return;
				error = err instanceof Error ? err.message : `Failed to load the ${kind} timeline.`;
			})
			.finally(() => {
				if (!cancelled) loading = false;
			});

		return () => {
			cancelled = true;
		};
	});

	// --- Realtime stream handlers (ported from edit-status.ts) ---

	function isNearTop(): boolean {
		return window.scrollY <= NEW_POSTS_TOP_THRESHOLD;
	}

	/** Move buffered statuses into the rendered timeline (deduped, newest first). */
	function applyPendingStatuses(): void {
		if (pendingStatuses.length === 0) return;
		const pendingIds = new Set(pendingStatuses.map((s) => s.id));
		statuses = [...pendingStatuses, ...statuses.filter((s) => !pendingIds.has(s.id))];
		pendingStatuses = [];
	}

	/** Stream 'update': prepend when near the top, otherwise buffer behind the notice. */
	function onStreamUpdate(status: Entity.Status): void {
		if (knownStatusIds.has(status.id)) return;
		knownStatusIds.add(status.id);
		if (isNearTop()) {
			statuses = [status, ...statuses];
		} else {
			pendingStatuses = [...pendingStatuses, status];
		}
	}

	/** Stream 'delete': remove the status (and any buffered copy) by id. */
	function onStreamDelete(id: string): void {
		knownStatusIds.delete(id);
		statuses = statuses.filter((s) => s.id !== id);
		pendingStatuses = pendingStatuses.filter((s) => s.id !== id);
	}

	function onNewPostsClick(): void {
		applyPendingStatuses();
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	// Open the megalodon stream matching this timeline kind when signed in.
	// 'update' prepends/buffers statuses, 'delete' removes them. The socket
	// is re-created whenever kind/listId/auth change and stopped on unmount.
	// Streaming is best-effort: a failed socket never blocks the fetched feed.
	$effect(() => {
		if (!browser) return;
		if (!isAuthenticated) return;
		if (kind === 'list' && !listId) return;

		let socket: WebSocketInterface | null = null;
		let cancelled = false;

		openStream(kind, listId)
			.then((ws) => {
				if (cancelled) {
					ws.stop();
					return;
				}
				socket = ws;
				ws.on('update', (status: Entity.Status) => onStreamUpdate(status));
				ws.on('delete', (id: string) => onStreamDelete(id));
				ws.start();
			})
			.catch((err: unknown) => {
				console.warn(`[stream] ${kind} stream unavailable:`, err);
			});

		return () => {
			cancelled = true;
			socket?.stop();
			socket = null;
		};
	});

	// Scrolling back to the top applies buffered statuses (the notice is only
	// for when the user is scrolled down).
	$effect(() => {
		if (!browser) return;
		const onScroll = () => {
			if (isNearTop() && pendingStatuses.length > 0) applyPendingStatuses();
		};
		window.addEventListener('scroll', onScroll, { passive: true });
		return () => window.removeEventListener('scroll', onScroll);
	});

	// Gathering button: only live once a video call provider is set in Settings.
	// Like the old network, it starts a call (new tab) and drafts a post inviting people.
	// Creators with a livestream channel get "Announce livestream" instead; with
	// both set, both buttons show. With neither, the Gathering button is greyed.
	const videoProvider = $derived(activeVideoProvider($settings.videoProviders));
	const streamLink = $derived(activeStreamLink($settings.streamLinks));

	function announceStream(event: MouseEvent): void {
		event.stopPropagation();
		if (!streamLink) return;
		composerDraft.set($t(I18nTags.gatherings.stream_post_text, { url: streamLink.url }));
		composerTrigger.set('collapsed-card');
	}

	function startGathering(event: MouseEvent): void {
		event.stopPropagation();
		if (!videoProvider) return;
		const room = videoProvider.createRoom();
		window.open(callRoute(room), '_blank', 'noopener');
		composerDraft.set($t(I18nTags.gatherings.post_text, { url: room.url }));
		composerTrigger.set('collapsed-card');
	}
</script>

<main class="timeline" class:composing bind:this={rootEl}>
	{#if pendingStatuses.length > 0}
		<NewPostsNotice count={pendingStatuses.length} onclick={onNewPostsClick} />
	{/if}
	{#if !isAuthenticated}
		<div class="welcome dialog-theme-bg-color">
			<p class="welcome-text">{$t(I18nTags.timeLines.welcome)}</p>
			<a class="welcome-btn primary-theme-bg-color" href="/login">{$t(I18nTags.timeLines.sign_in)}</a>
		</div>
	{:else if loading}
		<p class="status-hint">{labels[kind].loading}</p>
	{:else if error}
		<p class="status-hint error">{error}</p>
	{:else if statuses.length === 0}
		<p class="status-hint">{labels[kind].empty}</p>
	{:else}
		<ComposerCard
			collapsedEl={collapsedComposerEl}
			bind:composing
			bind:slotRemoved={composerSlotRemoved}
			bind:slotHidden={composerSlotHidden}
			onRelayout={relayout}
			{onPosted}
		/>
		<div class="status-cards-container" style={containerStyle} bind:this={containerEl}>
			<!-- Collapsed composer card (masonry item), FLIP target for expanded composer -->
			<div
				class="status-card-container composer-slot"
				class:slot-removed={composerSlotRemoved}
				class:slot-hidden={composerSlotHidden}
				style={cardStyle}
				bind:this={collapsedComposerEl}
			>
				<div
					class="collapsed-composer"
					role="button"
					tabindex="0"
					aria-label="Share a new post"
					onclick={() => composerTrigger.set('collapsed-card')}
					onkeydown={(e) => {
						if (e.key === 'Enter' || e.key === ' ') {
							e.preventDefault();
							composerTrigger.set('collapsed-card');
						}
					}}
				>
					<div class="collapsed-input-wrap">
						<div class="collapsed-input">
							<span class="collapsed-placeholder">Share what's new...</span>
						</div>
						<div class="collapsed-tail"></div>
						<div class="collapsed-tail-border"></div>
					</div>
					<div class="collapsed-actions">
						<button class="collapsed-action" type="button">
							<span class="material-symbols-outlined action-icon" style="color:#0f9d58">edit</span>
							<span class="action-label">Text</span>
						</button>
						<button class="collapsed-action" type="button">
							<span class="material-symbols-outlined action-icon" style="color:#5f6368">photo_camera</span>
							<span class="action-label">Photos</span>
						</button>
						<button class="collapsed-action" type="button">
							<span class="material-symbols-outlined action-icon" style="color:#5f6368">link</span>
							<span class="action-label">Link</span>
						</button>
						<button class="collapsed-action" type="button">
							<span class="material-symbols-outlined action-icon" style="color:#5f6368">videocam</span>
							<span class="action-label">Video</span>
						</button>
{#if videoProvider || !streamLink}
						<button
							class="collapsed-action"
							type="button"
							disabled={!videoProvider}
							title={videoProvider ? undefined : $t(I18nTags.gatherings.needs_provider)}
							onclick={startGathering}
						>
							<span class="material-symbols-outlined action-icon" style="color:{videoProvider ? '#0f9d58' : '#5f6368'}">video_call</span>
							<span class="action-label">{$t(I18nTags.gatherings.start)}</span>
						</button>
						{/if}
						{#if streamLink}
							<button class="collapsed-action" type="button" onclick={announceStream}>
								<span class="material-symbols-outlined action-icon" style="color:#d23f31">live_tv</span>
								<span class="action-label">{$t(I18nTags.gatherings.announce_stream)}</span>
							</button>
						{/if}
					</div>
				</div>
			</div>

			{#each statuses as status (status.id)}
				<div class="status-card-container {spanClass(status)}" style={cardStyle}>
					<div class:post-enter={status.id === justPostedId}>
						<StatusCard {status} />
					</div>
				</div>
			{/each}
		</div>
	{/if}
</main>

<style>
	/*
	 * Timeline waterfall, mock tokens from Ref/mocks/stream.
	 * bg #f5f5f5, gutter 20px, cards #fff 1px #e5e5e5.
	 */
	.timeline {
		padding: 0 20px;
		background: #f5f5f5;
		min-height: 100vh;
		transition: background-color 260ms ease;
	}
	/* Sharebox open: only the page dims, the feed cards stay white (video 00:33) */
	.timeline.composing,
	:global(body.composing) {
		background-color: #e5e5e5;
	}
	:global(body) {
		transition: background-color 260ms ease;
	}

	.status-cards-container {
		margin: 0 auto;
		padding-top: 20px;
	}

	.status-card-container {
		max-width: 530px;
		margin: 0 auto 20px;
		break-inside: avoid;
		box-sizing: border-box;
	}

	/* Masonry span classes, masonry-layout uses percentPosition */
	.status-card-container.span-2 {
		width: 66.66%;
	}
	.status-card-container.span-3 {
		width: 100%;
	}

	/* Collapsed composer card (masonry item), per Ref/mocks/stream mock */
	.collapsed-composer {
		background: #fff;
		border: 1px solid #e5e5e5;
		border-radius: 2px;
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
		cursor: pointer;
		transition: box-shadow 0.2s;
	}
	.collapsed-composer:hover {
		box-shadow: 0 3px 6px rgba(0, 0, 0, 0.15);
	}
	.collapsed-composer:focus-visible {
		outline: 2px solid #4285f4;
		outline-offset: 1px;
	}

	.collapsed-input-wrap {
		position: relative;
		padding: 16px;
	}

	.collapsed-input {
		background: #fff;
		border: 1px solid #c2c6d5;
		border-radius: 2px;
		padding: 10px 14px;
		min-height: 42px;
		display: flex;
		align-items: center;
	}

	.collapsed-placeholder {
		font-size: 13px;
		color: #727785;
	}

	/* Speech-bubble tail, double border trick (from mock) */
	.collapsed-tail {
		position: absolute;
		bottom: -8px;
		left: 24px;
		width: 0;
		height: 0;
		border-left: 8px solid transparent;
		border-right: 8px solid transparent;
		border-top: 8px solid #fff;
	}
	.collapsed-tail-border {
		position: absolute;
		bottom: -9px;
		left: 24px;
		width: 0;
		height: 0;
		border-left: 9px solid transparent;
		border-right: 9px solid transparent;
		border-top: 9px solid #c2c6d5;
	}

	.collapsed-actions {
		display: flex;
		border-top: 1px solid #e5e5e5;
		padding: 4px 0 0;
	}

	.collapsed-action {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
		padding: 8px 0;
		border: none;
		background: none;
		cursor: pointer;
		color: #5f6368;
		transition: color 0.16s;
	}
	.collapsed-action:not(:last-child) {
		border-right: 1px solid #e5e5e5;
	}
	.collapsed-action:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.collapsed-action:hover {
		color: #1a73e8;
	}

	.action-icon {
		font-size: 22px;
	}

	.action-label {
		font-size: 11px;
		font-weight: 600;
	}

	/* masonry-layout sets transition property/duration/delay inline, never the curve */
	.status-card-container {
		transition-timing-function: cubic-bezier(0.2, 0, 0, 1);
	}

	/* Sharebox morph: the slot leaves the masonry while open… */
	.composer-slot.slot-removed {
		display: none;
	}
	/* …and stays invisible while the card flies back into it */
	.composer-slot.slot-hidden {
		visibility: hidden;
	}

	/* The post you just shared settles into the feed after the sharebox closes */
	.post-enter {
		animation: post-enter 360ms cubic-bezier(0.2, 0, 0, 1) 200ms both;
	}
	@keyframes post-enter {
		from {
			opacity: 0;
			transform: translateY(-8px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.timeline,
		.status-card-container {
			transition: none;
		}
		.post-enter {
			animation: none;
		}
	}

	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}
	.welcome {
		max-width: 720px;
		margin: 80px auto;
		padding: 24px;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
		text-align: center;
	}
	.welcome-text {
		margin: 0 0 16px;
	}
	.welcome-btn {
		display: inline-block;
		padding: 10px 24px;
		color: #fff;
		font-weight: 600;
	}
	.welcome-btn:hover {
		text-decoration: none;
		opacity: 0.92;
	}
</style>
