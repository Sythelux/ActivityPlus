<script lang="ts">
	import { browser } from '$app/environment';
	// Type-only: masonry-layout touches `window` at import time (SSR-unsafe).
	import type Masonry from 'masonry-layout';
	import type { Entity } from 'megalodon';
	import { APP_NAME, STATUS_CARD_MIN_WIDTH, TIMELINE_WATER_FALL_GUTTER } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { settings, columnCeiling } from '$lib/stores/settings';
	import { waterfallCardWidth, waterfallColumnCount } from '$lib/waterfall';
	import { adminConfig } from '$lib/stores/adminConfig';
	import { effectiveGroupProviders } from '$lib/config';
	import {
		getTrendingTags,
		getHotStream,
		getPeopleYouMightKnow,
		isDiscoveryPaused,
		type DiscoverySource
	} from '$lib/api/discovery';
	import { readHotCache } from '$lib/discovery/rank';
	import { loadMyFollowing } from '$lib/stores/connections';
	import { noteDiscoveryError } from '$lib/api/rateLimit';
	import { discoverGroups, resolveGroupAcct, uniqueSuggestions, type GroupSuggestion } from '$lib/api/groups';
	import StatusCard from '$lib/components/StatusCard.svelte';
	import AccountTile from '$lib/components/AccountTile.svelte';
	import RateLimitNotice from '$lib/components/RateLimitNotice.svelte';
	import { goto } from '$app/navigation';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * Discover (/explore): issue #49's landing surface.
	 *
	 * A 2013-style mix in one masonry: three onboarding hint tiles, a
	 * Trending-tags widget, an "N people you might know" widget, suggested groups
	 * (via the Settings group providers), and ~9 hot StatusCards ranked by
	 * the transparent client-side algorithm in `$lib/discovery/rank`.
	 */
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	interface HintTile {
		icon: string;
		href: string;
		titleKey: string;
		subKey: string;
	}

	const hintTiles = $derived<HintTile[]>([
		{ icon: 'explore', href: '/public', titleKey: I18nTags.explore.tile_discover, subKey: I18nTags.explore.tile_discover_sub },
		{ icon: 'verified_user', href: '/settings', titleKey: I18nTags.explore.tile_verify, subKey: I18nTags.explore.tile_verify_sub },
		{ icon: 'redo', href: '/settings', titleKey: I18nTags.explore.tile_move, subKey: I18nTags.explore.tile_move_sub }
	]);

	// --- Trending tags widget ---
	let trendingTags = $state<Entity.Tag[]>([]);

	// --- People-you-might-know widget (friends of friends, by interaction) ---
	let knownPeople = $state<Entity.Account[]>([]);

	// --- Suggested groups widget ---
	let groupSuggestions = $state<GroupSuggestion[]>([]);

	// --- Hot statuses widget (~9 cards) ---
	let hotStatuses = $state<Entity.Status[]>([]);
	let hotSource = $state<DiscoverySource | null>(null);
	// Starts true so the very first paint is warm cards or the loading hint,
	// never the "No hot posts" empty state before a load has even begun.
	let loadingHot = $state(true);
	// Bail-out signal: server rate-limited us / circuit breaker is open.
	let rateLimited = $state(false);

	// --- masonry geometry (same fit rules as TimelineWaterfall) ---
	let rootEl = $state<HTMLElement | null>(null);
	let containerEl = $state<HTMLDivElement | null>(null);
	let containerWidth = $state(0);
	let masonry: Masonry | null = null;

	// The shared band rule (issue #88), with the user's column ceiling. A
	// single column keeps this page's full-width card, as before.
	const columnCount = $derived(
		containerWidth > 0
			? waterfallColumnCount(containerWidth, columnCeiling($settings.maximumNumberOfColumnsInMultiLineMode))
			: 1
	);
	const cardWidth = $derived(
		containerWidth <= 0
			? STATUS_CARD_MIN_WIDTH
			: columnCount === 1
				? containerWidth
				: waterfallCardWidth(containerWidth, columnCount)
	);
	const containerStyle = $derived(
		containerWidth > 0
			? `width:${cardWidth * columnCount + TIMELINE_WATER_FALL_GUTTER * (columnCount - 1)}px;`
			: ''
	);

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

	$effect(() => {
		if (!browser || !containerEl || !isAuthenticated) return;
		void cardWidth;

		let cancelled = false;
		let instance: Masonry | null = null;

		import('masonry-layout').then(({ default: MasonryCtor }) => {
			if (cancelled || !containerEl) return;
			instance = new MasonryCtor(containerEl, {
				itemSelector: '.explore-item',
				gutter: TIMELINE_WATER_FALL_GUTTER,
				columnWidth: cardWidth,
				percentPosition: false,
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

	// Re-layout when the tile set changes, hot cards, trending tags, people,
	// groups, the rate-limit notice, or the loading↔empty swap. Masonry only
	// measures what it knows, so widgets appearing later need an explicit
	// reload or they overlap the absolute-positioned tiles. (Column geometry
	// is the create-effect above.)
	$effect(() => {
		void trendingTags.length;
		void knownPeople.length;
		void groupSuggestions.length;
		void hotStatuses.length;
		void loadingHot;
		void rateLimited;
		if (!browser || !masonry) return;
		masonry.reloadItems?.();
		masonry.layout?.();
	});

	// --- data loading (browser-only: auth token lives in localStorage) ---
	$effect(() => {
		if (!browser || !isAuthenticated) return;
		const providers = effectiveGroupProviders($settings.groupProviders, $adminConfig.groupProviders);
		const server = $auth.mastodonServerUri;
		let cancelled = false;

		// Hoisted warm-cache read (finding: it used to sit after several awaits,
		// so the empty state flashed first). Flip the flag and paint from cache
		// BEFORE any network work; a cache hit clears the flag synchronously.
		loadingHot = true;
		const cached = readHotCache(server);
		rateLimited = isDiscoveryPaused(server);
		if (cached && cached.length > 0) {
			hotStatuses = cached.slice(0, 9);
			loadingHot = false;
		}

		// Circuit open + no warm cache: paint stale if any, skip ALL discovery
		// network stages (tags / following / groups / hot), zero hammering.
		if (!cached && rateLimited) {
			const stale = readHotCache(server, { allowStale: true });
			if (stale && stale.length > 0) hotStatuses = stale.slice(0, 9);
			loadingHot = false;
			return;
		}

		// Fresh hot cache → skip the hot revalidation pipeline entirely
		// (cache-first policy). Lightweight widgets below still load, but each
		// stage checks the shared bail-out flag and aborts on a 429.
		const skipHotPipeline = Boolean(cached && cached.length > 0);

		void (async () => {
			// Stage 1: Trending tags (empty on unsupported servers, never throws).
			if (!cancelled && !isDiscoveryPaused(server)) {
				try {
					const tags = await getTrendingTags(10);
					if (!cancelled) trendingTags = tags;
				} catch (err: unknown) {
					noteDiscoveryError(err);
					// empty state
				}
			}

			// Stage 2, people you might know: first page of following, from the
			// shared "my connections" cache (`$lib/stores/connections.ts`) rather
			// than a page-local `getFollowing` call, idle-warmed from the root
			// layout, so this is usually already cached instead of a fresh
			// request on every Explore load. Expanded to friends of friends
			// ranked by interaction. Aborts remaining stages when the breaker
			// trips mid-load.
			let following: Entity.Account[] = [];
			if (!cancelled && !isDiscoveryPaused(server)) {
				const me = $auth.currentUserAccount;
				if (me) {
					try {
						following = await loadMyFollowing();
						const suggestions = await getPeopleYouMightKnow(6, following);
						if (!cancelled) knownPeople = suggestions.map((s) => s.account);
					} catch (err: unknown) {
						noteDiscoveryError(err);
						// widget degrades to hidden; affinity degrades with it
					}
				}
			}

			// Stage 3: Suggested groups (Settings providers). Skip when we
			// already know the mastodon server is throttling us.
			if (!cancelled && providers.length > 0 && !isDiscoveryPaused(server)) {
				try {
					const results = await discoverGroups(providers);
					if (cancelled) return;
					groupSuggestions = uniqueSuggestions(results.flatMap((r) => r.suggestions)).slice(0, 6);
				} catch {
					// widget degrades to hidden
				}
			}

			// Stage 4, ~9 hot cards. Warm cache already applied above → skip;
			// otherwise the shared single-flight loader (probe → rank → cache).
			// Refresh the bail-out flag so a mid-load 429 still shows the notice.
			if (!cancelled && isDiscoveryPaused(server)) rateLimited = true;
			if (skipHotPipeline) {
				if (!cancelled) loadingHot = false;
				return;
			}
			if (cancelled) return;
			if (isDiscoveryPaused(server)) {
				// Bail out mid-pipeline: show stale/empty + notice, no further calls.
				const stale = readHotCache(server, { allowStale: true });
				if (stale && stale.length > 0 && hotStatuses.length === 0) {
					hotStatuses = stale.slice(0, 9);
				}
				if (!cancelled) {
					rateLimited = true;
					loadingHot = false;
				}
				return;
			}
			try {
				const result = await getHotStream(server, { following });
				if (cancelled) return;
				rateLimited = result.rateLimited || isDiscoveryPaused(server);
				// Guard the display assignment like the cache write: an empty
				// revalidation (network blip) must not wipe a fresh warm cache.
				// TTL expiry still clears the warm path, readHotCache only
				// hands expired/small entries to allowStale readers.
				if (result.statuses.length > 0 && hotStatuses.length === 0) {
					hotStatuses = result.statuses.slice(0, 9);
				}
				// Only overwrite the source hint when the loader actually has one
				// (cache-only results pass `source: null`).
				if (result.source) hotSource = result.source;
			} catch {
				// keep whatever the cache gave us; empty state otherwise
			} finally {
				if (!cancelled) loadingHot = false;
			}
		})();

		return () => {
			cancelled = true;
		};
	});

	/** Open a suggested group: resolve its handle, then go to its page. */
	async function openGroup(suggestion: GroupSuggestion): Promise<void> {
		try {
			const account = await resolveGroupAcct(suggestion.acct);
			await goto(`/groups/${encodeURIComponent(account.id)}`);
		} catch {
			// Unreachable provider, ignore, the chip simply does nothing.
		}
	}
</script>

<svelte:head>
	<title>{$t(I18nTags.explore.title)}, {APP_NAME}</title>
</svelte:head>

<main class="explore-page" bind:this={rootEl}>
	{#if !isAuthenticated}
		<p class="status-hint">{$t(I18nTags.explore.sign_in)}</p>
	{:else}
		<header class="page-header">
			<span class="page-eyebrow primary-text-color">{$t(I18nTags.explore.title)}</span>
			<h1 class="page-title">{$t(I18nTags.explore.tile_discover)}</h1>
			<p class="page-sub secondary-read-text-color">{$t(I18nTags.explore.tile_discover_sub)}</p>
		</header>

		<div
			class="explore-masonry"
			style={containerStyle}
			bind:this={containerEl}
		>
			<!-- Non-blocking rate-limit bail-out (spans the masonry width). -->
			{#if rateLimited}
				<div class="explore-item" style="width:{cardWidth}px;">
					<RateLimitNotice empty={!loadingHot && hotStatuses.length === 0} />
				</div>
			{/if}

			<!-- Onboarding hint tiles -->
			{#each hintTiles as tile (tile.href + tile.titleKey)}
				<div class="explore-item hint-tile dialog-theme-bg-color" style="width:{cardWidth}px;">
					<a class="hint-link" href={tile.href}>
						<span class="material-symbols-outlined hint-icon primary-text-color">{tile.icon}</span>
						<span class="hint-body">
							<span class="hint-title primary-read-text-color">{$t(tile.titleKey)}</span>
							<span class="hint-sub secondary-read-text-color">{$t(tile.subKey)}</span>
						</span>
						<span class="material-symbols-outlined hint-chevron secondary-read-text-color">chevron_right</span>
					</a>
				</div>
			{/each}

			<!-- Trending tags widget -->
			<div class="explore-item widget dialog-theme-bg-color" style="width:{cardWidth}px;">
				<div class="widget-head">
					<h2 class="widget-title">{$t(I18nTags.explore.trending)}</h2>
					<a class="widget-more" href="/explore/tags">{$t(I18nTags.explore.see_all)}</a>
				</div>
				{#if trendingTags.length === 0}
					<p class="widget-empty secondary-read-text-color">{$t(I18nTags.explore.tags_empty)}</p>
				{:else}
					<div class="tag-chips">
						{#each trendingTags as tag (tag.name)}
							<a class="tag-chip" href="/explore/tags">#{tag.name}</a>
						{/each}
					</div>
				{/if}
			</div>

			<!-- People you might know -->
			{#if knownPeople.length > 0}
				<div class="explore-item widget dialog-theme-bg-color" style="width:{cardWidth}px;">
					<div class="widget-head">
						<h2 class="widget-title">
							{$t(I18nTags.explore.people_you_might_know, { count: knownPeople.length })}
						</h2>
						<a class="widget-more" href="/explore/suggestions">{$t(I18nTags.explore.see_all)}</a>
					</div>
					<div class="people-list">
						{#each knownPeople as account (account.id)}
							<AccountTile {account} />
						{/each}
					</div>
				</div>
			{/if}

			<!-- Suggested groups -->
			{#if groupSuggestions.length > 0}
				<div class="explore-item widget dialog-theme-bg-color" style="width:{cardWidth}px;">
					<div class="widget-head">
						<h2 class="widget-title">{$t(I18nTags.explore.groups_title)}</h2>
						<a class="widget-more" href="/groups/suggested">{$t(I18nTags.explore.see_all)}</a>
					</div>
					<p class="widget-sub secondary-read-text-color">{$t(I18nTags.explore.groups_sub)}</p>
					<div class="chips">
						{#each groupSuggestions as suggestion (suggestion.acct)}
							<button class="chip" type="button" onclick={() => void openGroup(suggestion)}>
								{#if suggestion.avatar}
									<img class="chip-avatar" src={suggestion.avatar} alt="" loading="lazy" />
								{/if}
								{suggestion.name || `@${suggestion.acct}`}
							</button>
						{/each}
					</div>
				</div>
			{/if}

			<!-- ~9 hot status cards -->
			{#if loadingHot}
				<div class="explore-item widget dialog-theme-bg-color" style="width:{cardWidth}px;">
					<p class="widget-empty secondary-read-text-color">{$t(I18nTags.explore.hot_loading)}</p>
				</div>
			{:else if hotStatuses.length === 0}
				<div class="explore-item widget dialog-theme-bg-color" style="width:{cardWidth}px;">
					<div class="widget-head">
						<h2 class="widget-title">{$t(I18nTags.explore.hot_title)}</h2>
						<a class="widget-more" href="/explore/hot">{$t(I18nTags.explore.see_all)}</a>
					</div>
					<p class="widget-empty secondary-read-text-color">{$t(I18nTags.explore.hot_empty)}</p>
				</div>
			{:else}
				{#each hotStatuses as status (status.id)}
					<div class="explore-item status-card-container" style="width:{cardWidth}px;">
						<StatusCard {status} />
					</div>
				{/each}
				{#if hotSource}
					<div class="explore-item widget dialog-theme-bg-color" style="width:{cardWidth}px;">
						<div class="widget-head">
							<h2 class="widget-title">{$t(I18nTags.explore.hot_title)}</h2>
							<a class="widget-more" href="/explore/hot">{$t(I18nTags.explore.see_all)}</a>
						</div>
						<p class="widget-empty secondary-read-text-color">
							{hotSource === 'server'
								? $t(I18nTags.explore.hot_source_server)
								: $t(I18nTags.explore.hot_source_synth)}
						</p>
					</div>
				{/if}
			{/if}
		</div>
	{/if}
</main>

<style>
	.explore-page {
		padding-top: 8px;
	}

	.page-header {
		margin-bottom: 16px;
		max-width: 720px;
	}
	.page-eyebrow {
		display: block;
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		margin-bottom: 4px;
	}
	.page-title {
		margin: 0;
		font-size: 28px;
		font-weight: 700;
		color: var(--text);
	}
	.page-sub {
		margin: 4px 0 0;
		font-size: 14px;
	}

	.status-hint {
		color: var(--secondary-text);
	}

	.explore-masonry {
		margin: 0 auto;
	}
	.explore-item {
		margin-bottom: 20px;
		box-sizing: border-box;
		transition-timing-function: cubic-bezier(0.2, 0, 0, 1);
	}

	/* Hint tiles, stream-card tokens (#fff, 1px #e5e5e5, 2px radius). */
	.hint-tile {
		border: 1px solid var(--border-color, #e5e5e5);
		border-radius: 2px;
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
		transition: box-shadow 0.2s;
	}
	.hint-tile:hover {
		box-shadow: 0 3px 6px rgba(0, 0, 0, 0.15);
	}
	.hint-link {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 14px 16px;
		text-decoration: none;
		color: inherit;
	}
	.hint-icon {
		font-size: 24px;
		flex-shrink: 0;
	}
	.hint-body {
		display: flex;
		flex-direction: column;
		min-width: 0;
		flex: 1;
	}
	.hint-title {
		font-size: 14px;
		font-weight: 700;
	}
	.hint-sub {
		font-size: 12px;
		margin-top: 2px;
	}
	.hint-chevron {
		font-size: 20px;
		flex-shrink: 0;
	}

	/* Widgets (Trending / people / groups / source hint). */
	.widget {
		border: 1px solid var(--border-color, #e5e5e5);
		border-radius: 2px;
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
		padding: 14px 16px;
	}
	.widget-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
		margin-bottom: 8px;
	}
	.widget-title {
		margin: 0;
		font-size: 14px;
		font-weight: 700;
		color: var(--text);
	}
	.widget-more {
		font-size: 12px;
		font-weight: 600;
		color: var(--link, #1a73e8);
		text-decoration: none;
		flex-shrink: 0;
	}
	.widget-more:hover {
		text-decoration: underline;
	}
	.widget-sub {
		margin: 0 0 8px;
		font-size: 12px;
	}
	.widget-empty {
		margin: 0;
		font-size: 13px;
	}

	.tag-chips {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.tag-chip {
		border: 1px solid var(--border-color, #e5e5e5);
		border-radius: 9999px;
		padding: 5px 12px;
		font-size: 13px;
		font-weight: 600;
		color: var(--text);
		text-decoration: none;
	}
	.tag-chip:hover {
		background: color-mix(in srgb, var(--text) 6%, transparent);
		text-decoration: none;
	}

	.people-list {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.chip {
		border: 1px solid var(--border-color, #e5e5e5);
		border-radius: 9999px;
		background: none;
		padding: 6px 14px;
		font-family: var(--font-family);
		font-size: 13px;
		font-weight: 600;
		color: var(--text);
		cursor: pointer;
	}
	.chip:hover {
		background: color-mix(in srgb, var(--text) 6%, transparent);
	}
	.chip-avatar {
		width: 18px;
		height: 18px;
		border-radius: 50%;
		object-fit: cover;
		margin-right: 6px;
		vertical-align: middle;
	}

	.status-card-container {
		transition-timing-function: cubic-bezier(0.2, 0, 0, 1);
	}

	@media (prefers-reduced-motion: reduce) {
		.explore-item {
			transition: none;
		}
	}
</style>
