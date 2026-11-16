<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { Snippet } from 'svelte';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { getTrendingTags, isDiscoveryPaused } from '$lib/api/discovery';
	import { tagHistoryDays, tagHistoryTotal, type TagCounts } from '$lib/tagUsage';
	import { TAGS_BASE, tagFromParam, tagHref, tagFromFragment } from '$lib/tagLinks';
	import HistorySparkline from '$lib/components/HistorySparkline.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import RateLimitNotice from '$lib/components/RateLimitNotice.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * Trending tags (/explore/tags) with the selection in the URL.
	 *
	 * Two-pane explorer (2013 style). This layout owns the left rail:
	 * trending tags with a 7-day sparkline and total uses, fetched once. The
	 * selected tag is a nested route (`./[tag]/+page.svelte`, the right pane),
	 * so picking a tag is a link, switching never refetches the rail, reload
	 * restores the selection and back/forward walk it. The rail index
	 * (`/explore/tags`) replaces itself with the first trending tag once the
	 * list is in. All calls fail soft (GTS answers `[]` stubs); when the
	 * discovery circuit breaker is open (429 cooldown) nothing further fires.
	 */
	let { children }: { children: Snippet } = $props();

	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let tags = $state<TagCounts[]>([]);
	// Start as loading so first paint never flashes the empty list (see Hot).
	let tagsLoading = $state(true);
	let tagsError = $state<string | null>(null);
	let rateLimited = $state(false);

	const selected = $derived(tagFromParam(page.params.tag));
	const isSelected = (name: string) => selected !== null && selected.toLowerCase() === name.toLowerCase();

	// `/explore/tags/#fursuit`: the browser keeps `#fursuit` as the fragment, so
	// the router sees the bare index. Open that tag instead of the first trending
	// one, replacing the entry so Back does not return to the bare index.
	const fragmentTag = $derived(
		page.url.pathname.replace(/\/$/, '') === TAGS_BASE ? tagFromFragment(page.url.hash) : null
	);
	$effect(() => {
		if (browser && fragmentTag) void goto(tagHref(fragmentTag), { replaceState: true });
	});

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
				// Landing on the bare rail: open the first tag, without a history
				// entry (Back must not bounce off the redirect).
				if (
					list.length > 0 &&
					!tagFromFragment(page.url.hash) &&
					page.url.pathname.replace(/\/$/, '') === TAGS_BASE
				) {
					void goto(tagHref(list[0].name), { replaceState: true });
				}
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
								<a
									class="tag-row"
									class:active={isSelected(tag.name)}
									href={tagHref(tag.name)}
									aria-current={isSelected(tag.name) ? 'page' : undefined}
								>
									<span class="tag-name primary-read-text-color">#{tag.name}</span>
									<span class="tag-meta">
										<!-- A tag with no reported history shows no count at all: "0 uses"
										     beside "No history yet" contradicted itself. -->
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
								</a>
							</li>
						{/each}
					</ul>
				{/if}
			</aside>

			<!-- Right pane: the selected tag (nested route) -->
			<section class="pane detail-pane">
				{@render children()}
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

	/* Card chrome is `.card-surface`. Only the list pane is a card; the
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
		color: inherit;
		text-decoration: none;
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
</style>
