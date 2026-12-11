<script lang="ts">
	import { spanColumns } from '$lib/packer/spans';
	import { browser } from '$app/environment';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { settings, columnCeiling } from '$lib/stores/settings';
	import MasonryGrid from '$lib/components/MasonryGrid.svelte';
	import { adminConfig } from '$lib/stores/adminConfig';
	import { effectiveVideoProviders } from '$lib/config';
	import { getHomeTimeline, getListTimeline, getLocalTimeline, getPublicTimeline, openStream } from '$lib/api';
	import { composerTrigger } from '$lib/stores/composerTrigger';
	import { upsertStatuses, upsertStatus } from '$lib/data/entities';
	import { composerDraft } from '$lib/stores/composerDraft';
	import { activeStreamLink, activeVideoProvider, callRoute } from '$lib/api/gatherings';
	import { buildPlaceShareText, type PlaceSearchResult } from '$lib/api/places';
	import PlaceSearchDialog from '$lib/components/PlaceSearchDialog.svelte';
	import StatusCard from '$lib/components/StatusCard.svelte';
	import EventCard from '$lib/components/EventCard.svelte';
	import { detectEventStatus, dedupeEventStatuses } from '$lib/api/events';
	import { dedupeRepeatedStatuses } from '$lib/statusDedupe';
	import { collectBoosters } from '$lib/boosters';
	import ComposerCard from '$lib/components/ComposerCard.svelte';
	import WrappedTile from '$lib/components/WrappedTile.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import NewPostsNotice from '$lib/components/NewPostsNotice.svelte';
	import { COMPOSER_MORPH_MS } from '$lib/motion';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	let {
		kind = 'home',
		listId = '',
		description = ''
	}: {
		kind?: 'home' | 'public' | 'local' | 'list';
		/** The list (circle) id to render when `kind` is 'list'. */
		listId?: string;
		/**
		 * The page's one description line. Following (`/`) is the
		 * only timeline route without one: the Menubar tab names it and the
		 * composer is the page.
		 */
		description?: string;
	} = $props();

	const isAuthenticated = $derived(Boolean($auth.accessToken));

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

	// A group boosting its own event duplicates it in the feed
	// (the status + the group's reblog of it). Dedupe for RENDERING only:
	// `statuses` itself stays untouched so pagination cursors and the
	// mutation sites below (new-post prepend, delete, etc.) don't need to
	// special-case events. The same post boosted again later comes
	// back further down the feed; only its newest appearance is rendered.
	const renderStatuses = $derived(dedupeRepeatedStatuses(dedupeEventStatuses(statuses)));

	// Boosters: one card per boosted post, one facepile of everyone
	// who shared it. Collection runs here rather than inside
	// `dedupeRepeatedStatuses`, which stays a pure render filter (it lives in a
	// `$derived` that re-runs on every scroll). Merging is idempotent, so a
	// re-run over the whole list costs one Set lookup per boost.
	$effect(() => {
		collectBoosters(statuses);
	});

	// --- Pagination ---
	// `loading` is reserved for the FIRST page: it swaps the whole grid for the
	// skeleton/hint. Paging older posts appends, so it needs its own flag,
	// reusing `loading` would throw the rendered timeline away on every page.
	let loadingMore: boolean = $state(false);
	// Latched once the server hands us a page with nothing new in it. Both an
	// empty page and an all-duplicate page mean "no older posts": Pleroma and
	// Firefish cap `limit` well below 40, so a SHORT page does NOT mean the end.
	// An all-duplicate page also covers servers that quietly ignore `max_id`,
	// without it we would refetch the same first page forever.
	let atEndOfFeed: boolean = $state(false);
	// Whether the end-of-list sentinel is currently in view. The observer only
	// writes this; an effect below turns it into a fetch, so a page appended
	// while the sentinel is still on screen keeps filling the viewport.
	let sentinelVisible: boolean = $state(false);
	// A failed page, surfaced as a `status-hint` with a retry button.
	// Paging never touches the initial `error` state, so without this a failed
	// page would be invisible. STYLE_GUIDE.md: "UI shows status-hint, not
	// exceptions". Cleared when the next page attempt starts.
	let loadMoreError: string | null = $state(null);
	// Scope token for the feed currently being paged. `/lists/[id]` reuses THIS
	// component instance when only the route param changes, so a page in flight
	// when the scope moves would otherwise be appended to the new timeline (and
	// pollute `knownStatusIds`). Bumped by the initial-fetch effect; `loadMore`
	// compares its snapshot after the await. Plain int, never read by a
	// template, so it does not need to be reactive.
	let feedRun = 0;
	// Auto-page budget (Fix 5): at most 2 pages without a real user scroll,
	// a tall viewport / short cards must not pull N pages (each with its own
	// context + tag fan-out) on one visit. Reset on any scroll gesture.
	// `$state` so the sentinel effect re-subscribes when a scroll resets it.
	let autoPages = $state(0);
	const MAX_AUTO_PAGES = 2;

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
	// Sharebox morph state, driven by ComposerCard.
	let composing = $state(false);
	let composerSlotRemoved = $state(false);
	let composerSlotHidden = $state(false);
	// The status the user just shared gets an entrance animation once.
	let justPostedId = $state<string | null>(null);
	// The one packer; `relayout()` is how the sharebox morph re-packs.
	let grid = $state<ReturnType<typeof MasonryGrid> | null>(null);

	// The whole page dims, not just the timeline column .
	$effect(() => {
		if (!browser) return;
		document.body.classList.toggle('composing', composing);
		return () => document.body.classList.remove('composing');
	});

	function relayout(): void {
		grid?.relayout();
	}

	function onPosted(status: Entity.Status): void {
		upsertStatus(status);
		if (!knownStatusIds.has(status.id)) {
			knownStatusIds.add(status.id);
			statuses = [status, ...statuses];
		}
		justPostedId = status.id;
	}

	// Multi-line mode honors the settings page's column cap; single-line mode
	// always renders one centered column (max-width 530px), like the old app.
	// Geometry, spans and placement all live in MasonryGrid + $lib/packer.
	const columnCap = $derived(multiLineMode ? columnCeiling(maxColumns) : 1);

	// One timeline page. `maxId` paginates: pass the oldest id already held and
	// the server returns only statuses older than it. The read of `kind`/
	// `listId` happens inside this function, so the calling effect still tracks
	// them for re-runs.
	function fetchTimelinePage(maxId?: string): Promise<Entity.Status[]> {
		const page = maxId ? { max_id: maxId } : {};
		return kind === 'list'
			? getListTimeline(listId, page)
			: kind === 'public'
				? getPublicTimeline(page)
				: kind === 'local'
					? getLocalTimeline(page)
					: getHomeTimeline(page);
	}

	$effect(() => {
		// The token only exists in localStorage (client). Never fetch during SSR.
		if (!browser) return;
		if (!isAuthenticated) return;
		if (kind === 'list' && !listId) return;

		// Scope token: any work already in flight for the previous feed (initial
		// page, a paged `loadMore`, a stream socket) belongs to a timeline we are
		// no longer showing, so it must not write into this one.
		const run = ++feedRun;
		loading = true;
		error = null;
		// A new timeline starts a fresh pagination run.
		atEndOfFeed = false;
		autoPages = 0;
		sentinelVisible = false;
		loadMoreError = null;

		fetchTimelinePage()
			.then((list: Entity.Status[]) => {
				if (run !== feedRun) return;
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
				upsertStatuses(statuses);
				pendingStatuses = [];
			})
			.catch((err: unknown) => {
				if (run !== feedRun) return;
				error = err instanceof Error ? err.message : `Failed to load the ${kind} timeline.`;
			})
			.finally(() => {
				if (run === feedRun) loading = false;
			});

		// Runs on a scope change AND on unmount, bump the token so anything still
		// in flight (this page, or a `loadMore`) sees a stale `run` and bails
		// instead of writing into a component that is gone.
		return () => {
			feedRun++;
		};
	});

	/**
	 * Append the next page of older statuses. The cursor is the
	 * oldest status we already hold: matching the old Vue store, which walked
	 * `list[list.length - 1]`. Stops (latching `atEndOfFeed`) on a page that
	 * adds nothing new.
	 *
	 * Array order is a safe cursor (rather than a min-by-id) because every writer
	 * keeps it sorted newest→oldest: pages append strictly older statuses, while
	 * the stream handlers only ever prepend (`onStreamUpdate`) or *remove*
	 * (`onStreamDelete`, which moves the tail forward and so overlaps: dedupe
	 * absorbs the repeat, it cannot skip a status).
	 */
	async function loadMore(): Promise<void> {
		if (loadingMore || atEndOfFeed) return;
		const oldest = statuses[statuses.length - 1];
		if (!oldest) return;

		// Set before the first `await` so a double effect flush cannot fire a
		// second concurrent page.
		loadingMore = true;
		loadMoreError = null;
		// Scope at the time of the request: if the kind/listId changes while the
		// page is in flight, this page belongs to the timeline we just left.
		const run = feedRun;
		try {
			const list = await fetchTimelinePage(oldest.id);
			// Discard the stale page before it can touch statuses/knownStatusIds.
			if (run !== feedRun) return;
			// The stream may have delivered (or deleted) some of these already.
			const fresh = list.filter((s) => !knownStatusIds.has(s.id));
			for (const s of fresh) knownStatusIds.add(s.id);
			if (fresh.length === 0) {
				atEndOfFeed = true;
				return;
			}
			statuses = [...statuses, ...fresh];
			upsertStatuses(fresh);
			// The packer sees the new tiles itself (MutationObserver) and places
			// them from the current column bottoms without moving the rest.
		} catch (err) {
			if (run !== feedRun) return;
			// Paging is best-effort and never replaces the fetched feed. Drop the
			// visibility flag so a failed page does not auto-retry in a loop while
			// the sentinel sits on screen, the retry button is the way forward.
			sentinelVisible = false;
			loadMoreError = $t(I18nTags.timeLines.load_more_failed);
			console.warn(`[timeline] could not load older ${kind} posts:`, err);
		} finally {
			loadingMore = false;
		}
	}

	/** Manual retry for a failed page (the sentinel cannot scroll away and back). */
	function retryLoadMore(): void {
		void loadMore();
	}

	/**
	 * Watch the end-of-list sentinel. Unlike `lazyHydrate` in GroupTile this
	 * does NOT disconnect after the first hit: the same node has to keep
	 * firing as the user scrolls on through page after page. The default root
	 * (the viewport) is correct: timeline routes scroll the window.
	 */
	function observeLoadMore(node: HTMLElement): { destroy: () => void } {
		if (!browser) return { destroy: () => {} };
		const observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) sentinelVisible = entry.isIntersecting;
			},
			{ rootMargin: '400px' }
		);
		observer.observe(node);
		return {
			destroy: () => {
				observer.disconnect();
				// The sentinel node is destroyed whenever the {:else} branch above
				// is swapped (loading / error / empty). Leaving the flag set would
				// let a stale `true` fire a fetch before the new observer's first
				// callback corrects it.
				sentinelVisible = false;
			}
		};
	}

	// Sentinel in view (and not mid-fetch) → page in. Re-runs when
	// `loadingMore` clears, so a short page that leaves the sentinel on screen
	// keeps filling the viewport until it moves out of range or we hit the end.
	// Fix 5: at most MAX_AUTO_PAGES without a real scroll; never page while
	// the breaker is open (show the retry hint instead).
	$effect(() => {
		if (!browser || !sentinelVisible) return;
		if (loading || loadingMore || atEndOfFeed) return;
		if (statuses.length === 0) return;
		if (autoPages >= MAX_AUTO_PAGES) return;
		void (async () => {
			const { isDiscoveryPaused } = await import('$lib/api/rateLimit');
			if (isDiscoveryPaused()) return;
			autoPages += 1;
			void loadMore();
		})();
	});

	// A real user gesture resets the auto-page budget (Fix 5). Gesture
	// events only, `scroll` also fires on masonry relayout after each
	// appended page, which would unwind the cap into unbounded paging.
	$effect(() => {
		if (!browser) return;
		const onUserGesture = () => {
			autoPages = 0;
		};
		window.addEventListener('wheel', onUserGesture, { passive: true });
		window.addEventListener('touchmove', onUserGesture, { passive: true });
		window.addEventListener('keydown', onUserGesture);
		return () => {
			window.removeEventListener('wheel', onUserGesture);
			window.removeEventListener('touchmove', onUserGesture);
			window.removeEventListener('keydown', onUserGesture);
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
		upsertStatus(status);
		// A boost arriving live joins the pile of the post it shares, even while it waits behind the "N new posts" notice.
		collectBoosters([status]);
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
	// 'update' prepends/buffers statuses, 'delete' removes them. The handle is
	// re-created whenever the signed-in state, kind or listId changes and closed
	// on unmount; the hub owns the error/backoff policy and shares one socket per
	// stream, so the notifications panel on Home rides this same connection.
	// Streaming is best-effort: a failed socket never blocks the fetched feed.
	$effect(() => {
		if (!browser) return;
		if (!isAuthenticated) return;
		if (kind === 'list' && !listId) return;

		const stream = openStream(kind, listId);
		stream.onUpdate((status: Entity.Status) => onStreamUpdate(status));
		stream.onDelete((id: string) => onStreamDelete(id));

		return () => stream.close();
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
	// Like the 2013 design, it starts a call (new tab) and drafts a post inviting people.
	// Creators with a livestream channel get "Announce livestream" instead; with
	// both set, both buttons show. With neither, the Gathering button is greyed.
	const videoProvider = $derived(
		activeVideoProvider(effectiveVideoProviders($settings.videoProviders, $adminConfig.videoProviders))
	);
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

	// "📍 Place": only live once a Maps search provider is set,
	// same "off until configured" rule as Gathering's video providers.
	const placesAvailable = $derived(Boolean($settings.mapsSearchProvider));
	let placeDialogOpen = $state(false);

	function openPlaceSearch(event: MouseEvent): void {
		event.stopPropagation();
		placeDialogOpen = true;
	}

	function onPlaceSelected(result: PlaceSearchResult): void {
		composerDraft.set(buildPlaceShareText(result));
		composerTrigger.set('collapsed-card');
	}
</script>

<main class="timeline" class:composing>
	{#if pendingStatuses.length > 0}
		<NewPostsNotice count={pendingStatuses.length} onclick={onNewPostsClick} />
	{/if}
	{#if !isAuthenticated}
		<div class="welcome dialog-theme-bg-color">
			<p class="welcome-text">{$t(I18nTags.timeLines.welcome)}</p>
			<a class="welcome-btn primary-theme-bg-color" href="/login">{$t(I18nTags.timeLines.sign_in)}</a>
		</div>
	{:else}
		{#if description}
			<PageHeader {description} />
		{/if}
		{#if loading}
			<p class="status-hint">{labels[kind].loading}</p>
		{:else if error}
			<p class="status-hint error">{error}</p>
		{:else if statuses.length === 0}
			<EmptyState
				icon="forum"
				title={$t(I18nTags.pageCopy.empty_no_posts_title)}
				description={labels[kind].empty}
			/>
		{:else}
			<ComposerCard
				collapsedEl={collapsedComposerEl}
				bind:composing
				bind:slotRemoved={composerSlotRemoved}
				bind:slotHidden={composerSlotHidden}
				onRelayout={relayout}
				{onPosted}
			/>
			<div class="status-cards-container">
			<MasonryGrid
				bind:this={grid}
				fit="waterfall"
				maxColumns={columnCap}
				rowGap={20}
				transitionMs={COMPOSER_MORPH_MS}
				itemCount={renderStatuses.length}
			>
				<!-- Collapsed composer card (packer tile), FLIP target for expanded composer -->
				<div
					class="status-card-container masonry-item composer-slot"
					class:slot-removed={composerSlotRemoved}
					class:slot-hidden={composerSlotHidden}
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
							<!-- The tail hangs off the input box itself (as in the mock), not
							     off the wrapper: bottom:-8px must be measured from the
							     input's bottom edge, not from the wrapper's padding box. -->
							<div class="collapsed-input">
								<span class="collapsed-placeholder">Share what's new...</span>
								<div class="collapsed-tail"></div>
							</div>
						</div>
						<div class="collapsed-actions">
							<button class="collapsed-action" type="button">
								<span class="material-symbols-outlined action-icon" style="color:var(--composer-submit)">edit</span>
								<span class="action-label">Text</span>
							</button>
							<button class="collapsed-action" type="button">
								<span class="material-symbols-outlined action-icon" style="color:var(--secondary-text)">photo_camera</span>
								<span class="action-label">Photos</span>
							</button>
							<button class="collapsed-action" type="button">
								<span class="material-symbols-outlined action-icon" style="color:var(--secondary-text)">link</span>
								<span class="action-label">Link</span>
							</button>
							<button class="collapsed-action" type="button">
								<span class="material-symbols-outlined action-icon" style="color:var(--secondary-text)">videocam</span>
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
								<span class="material-symbols-outlined action-icon" style="color:{videoProvider ? 'var(--area-gatherings)' : 'var(--secondary-text)'}">video_call</span>
								<span class="action-label">{$t(I18nTags.gatherings.start)}</span>
							</button>
							{/if}
							{#if streamLink}
								<button class="collapsed-action" type="button" onclick={announceStream}>
									<span class="material-symbols-outlined action-icon" style="color:var(--area-gatherings)">live_tv</span>
									<span class="action-label">{$t(I18nTags.gatherings.announce_stream)}</span>
								</button>
							{/if}
							{#if placesAvailable}
								<button class="collapsed-action" type="button" onclick={openPlaceSearch}>
									<span class="material-symbols-outlined action-icon" style="color:var(--area-places)">place</span>
									<span class="action-label">{$t(I18nTags.places.title)}</span>
								</button>
							{/if}
						</div>
					</div>
				</div>

				<!-- The yearly report invitation: about you, so Following only, never Local, Public or a list. -->
				{#if kind === 'home' && isAuthenticated}
					<WrappedTile />
				{/if}

				{#each renderStatuses as status (status.id)}
					{@const span = spanColumns(status)}
					<div class="status-card-container masonry-item" data-span={span}>
						<div class="packer-fill" class:post-enter={status.id === justPostedId}>
							{#if detectEventStatus(status.reblog ?? status)}
								<EventCard {status} />
							{:else}
								<StatusCard {status} />
							{/if}
						</div>
					</div>
				{/each}
			</MasonryGrid>
			</div>
			<!--
				End-of-feed sentinel. Deliberately OUTSIDE the packer and without the
				.masonry-item class: an absolutely-positioned placeholder tile would
				break the waterfall. `aria-live` announces the
				hint (paging in / end of feed / failed) as it changes.
			-->
			<div class="load-more-sentinel" aria-live="polite" use:observeLoadMore>
				{#if loadingMore}
					<p class="status-hint">{labels[kind].loading}</p>
				{:else if loadMoreError}
					<p class="status-hint error">{loadMoreError}</p>
					<button class="load-more-retry" type="button" onclick={retryLoadMore}>
						{$t(I18nTags.timeLines.load_more_retry)}
					</button>
				{:else if atEndOfFeed}
					<p class="status-hint">{$t(I18nTags.timeLines.no_load_more_status_notice)}</p>
				{/if}
			</div>
		{/if}
	{/if}
</main>

<PlaceSearchDialog bind:open={placeDialogOpen} onSelect={onPlaceSelected} />

<style>
	/*
	 * Timeline waterfall.
	 * page/token surfaces, 24px gutter, cards var(--card-bg) + 1px var(--border-color).
	 */
	.timeline {
		padding: 0 20px;
		background: var(--background);
		min-height: 100vh; /* fallback: no svh support */
		min-height: 100svh;
		transition: background-color 260ms ease;
	}
	/* Sharebox open: only the page dims, the feed cards stay white  */
	.timeline.composing,
	:global(body.composing) {
		background-color: color-mix(in srgb, var(--background) 90%, var(--shade));
	}
	:global(body) {
		transition: background-color 260ms ease;
	}

	.timeline :global(.page-header) {
		padding-top: 20px;
		margin-bottom: 0;
	}

	/* The packer centres its own grid; the 4px sides keep the old width
	 * (root minus one gutter each side, inside the timeline's 20px padding). */
	.status-cards-container {
		padding: 20px 4px 0;
	}

	/* Width, gap and position come from MasonryGrid. */
	.status-card-container {
		break-inside: avoid;
	}

	/* Collapsed composer card (packer tile) */
	.collapsed-composer {
		background: var(--card-bg);
		border: 1px solid var(--border-color);
		border-radius: 2px;
		box-shadow: 0 1px 4px rgba(0, 0, 0, 0.14);
		cursor: pointer;
		transition: box-shadow var(--motion-fast) var(--ease-out);
	}
	.collapsed-composer:hover {
		box-shadow: 0 3px 6px rgba(0, 0, 0, 0.15);
	}
	.collapsed-composer:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: 1px;
	}

	.collapsed-input-wrap {
		position: relative;
		padding: 16px;
	}

	.collapsed-input {
		/* Positioning context for the speech-bubble tail */
		position: relative;
		background: var(--dialog-bg);
		border: 1px solid var(--track);
		border-radius: 2px;
		padding: 10px 14px;
		min-height: 42px;
		display: flex;
		align-items: center;
	}

	.collapsed-placeholder {
		font-size: var(--type-body-size);
		color: var(--secondary-text);
	}

	/* Speech-bubble tail: ONE white triangle, the 1px edge comes from a
	   drop-shadow (as in the mock). A second, larger outline triangle would sit
	   at the same origin and paint over the white one, hiding the fill. */
	.collapsed-tail {
		position: absolute;
		bottom: -8px;
		left: 24px;
		width: 0;
		height: 0;
		border-left: 8px solid transparent;
		border-right: 8px solid transparent;
		border-top: 8px solid var(--dialog-bg);
		filter: drop-shadow(0 1px 0 var(--track));
	}

	.collapsed-actions {
		display: flex;
		border-top: 1px solid var(--border-color);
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
		color: var(--secondary-text);
		transition: color var(--motion-fast) var(--ease-out);
	}
	.collapsed-action:not(:last-child) {
		border-right: 1px solid var(--border-color);
	}
	.collapsed-action:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.collapsed-action:hover {
		color: var(--primary);
	}

	.action-icon {
		font-size: var(--icon-nav);
	}

	.action-label {
		font-size: var(--type-meta-size);
		font-weight: 400;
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
		.timeline {
			transition: none;
		}
		.post-enter {
			animation: none;
		}
	}

	/* Invisible trigger for the next page; only its hint text takes up space. */
	.load-more-sentinel {
		padding: 4px 0 24px;
		text-align: center;
	}

	/* Manual retry for a failed page, a real button, so keyboard and touch
	   users have a way forward when the sentinel cannot scroll out and back. */
	.load-more-retry {
		margin-top: 8px;
		padding: 6px 18px;
		font-family: inherit;
		font-size: var(--type-button-size);
		font-weight: 600;
		color: var(--secondary);
		background: var(--card-bg);
		border: 1px solid var(--border-color);
		border-radius: 2px;
		cursor: pointer;
	}
	.load-more-retry:hover {
		border-color: var(--secondary);
	}
	.load-more-retry:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: 1px;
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
		color: var(--alternate-text);
		font-weight: 600;
	}
	.welcome-btn:hover {
		text-decoration: none;
		opacity: 0.92;
	}
</style>
