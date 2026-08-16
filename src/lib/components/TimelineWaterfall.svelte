<script lang="ts">
	import { browser } from '$app/environment';
	import type { Entity, WebSocketInterface } from 'megalodon';
	// Type-only: masonry-layout touches `window` at import time, so it can only
	// be loaded (dynamically) in the browser, never during SSR.
	import type Masonry from 'masonry-layout';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { getHomeTimeline, getListTimeline, getLocalTimeline, getPublicTimeline, openStream } from '$lib/api';
	import StatusCard from '$lib/components/StatusCard.svelte';
	import ComposeDialog from '$lib/components/ComposeDialog.svelte';
	import NewPostsNotice from '$lib/components/NewPostsNotice.svelte';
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
	const currentUser = $derived($auth.currentUserAccount);

	// Timeline display preferences from the settings page (src/routes/settings).
	// Defaults when unset: multi-line on, capped at the store's default (3).
	const multiLineMode = $derived($settings.multiLineMode);
	const maxColumns = $derived($settings.maximumNumberOfColumnsInMultiLineMode);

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
	// immediately; below it they are buffered behind the notice (the old network
	// behavior: the notice exists so the user is not yanked mid-scroll).
	const NEW_POSTS_TOP_THRESHOLD = 120;

	let composeOpen = $state(false);

	let containerEl = $state<HTMLDivElement | null>(null);
	// The waterfall measures the ACTUAL width of its own wrapper (the timeline
	// root), not `documentWidth - drawer`: the shell now centers a max-width
	// container, and the masonry must fit inside it. The root element is a
	// plain block whose width tracks the centered container, so measuring it
	// gives the true available width regardless of drawer/sidebar geometry.
	let rootEl = $state<HTMLElement | null>(null);
	let containerWidth: number = $state(0);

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
			instance = new MasonryCtor(containerEl, {
				itemSelector: '.status-card-container',
				gutter: TIMELINE_WATER_FALL_GUTTER,
				transitionDuration: 0,
				initLayout: false
			});
			instance.reloadItems?.();
			instance.layout?.();
		});

		return () => {
			cancelled = true;
			instance?.destroy?.();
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
</script>

<main class="timeline" bind:this={rootEl}>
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
		<div class="status-cards-container" style={containerStyle} bind:this={containerEl}>
			<div
				class="status-card-container post-status-stamp-card dialog-theme-bg-color"
				style={cardStyle}
				role="button"
				tabindex="0"
				aria-label={$t(I18nTags.statusCard.post_new_status_placeholder)}
				onclick={() => (composeOpen = true)}
				onkeydown={(e) => {
					if (e.key === 'Enter' || e.key === ' ') {
						e.preventDefault();
						composeOpen = true;
					}
				}}
			>
				<div class="stamp-left">
					{#if currentUser}
						<img class="stamp-avatar" src={currentUser.avatar} alt="" />
					{:else}
						<span class="stamp-avatar stamp-avatar-placeholder">
							<span class="material-icons">account_circle</span>
						</span>
					{/if}
					<span class="stamp-hint placeholder-read-text-color">{$t(I18nTags.statusCard.post_new_status_placeholder)}</span>
				</div>
				<div class="stamp-right">
					<span class="material-icons stamp-camera">camera_alt</span>
				</div>
			</div>

			{#each statuses as status (status.id)}
				<div class="status-card-container" style={cardStyle}>
					<StatusCard {status} />
				</div>
			{/each}
		</div>
	{/if}
</main>

<ComposeDialog open={composeOpen} onclose={() => (composeOpen = false)} />

<style>
	.timeline {
		padding: 0 20px;
	}

	.status-cards-container {
		margin: 0 auto;
		padding-top: 24px;
	}

	.status-card-container {
		max-width: 530px;
		margin: 0 auto 24px;
		break-inside: avoid;
		box-sizing: border-box;
	}

	.post-status-stamp-card {
		border: 1px solid var(--border-color);
		padding: 16px;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: space-between;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
	}
	.post-status-stamp-card:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: 1px;
	}
	.post-status-stamp-card:hover {
		box-shadow: 0 1px 6px 0 rgba(0, 0, 0, 0.22);
	}
	.stamp-left {
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.stamp-avatar {
		width: 36px;
		height: 36px;
		border-radius: 50%;
		flex-shrink: 0;
		margin-right: 8px;
	}
	.stamp-avatar-placeholder {
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--secondary-text);
		background: var(--background);
	}
	.stamp-hint {
		font-size: 16px;
		cursor: text;
		flex-grow: 1;
	}
	.stamp-right {
		display: flex;
		align-items: center;
	}
	.stamp-camera {
		font-size: 18px;
		color: var(--secondary-text);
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
