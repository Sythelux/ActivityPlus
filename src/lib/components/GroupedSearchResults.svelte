<script lang="ts">
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { groupByKind } from '$lib/search/execute';
	import type { SearchKind, SearchResult } from '$lib/search/types';
	import { STATUS_CARD_MIN_WIDTH } from '$lib/constants';
	import { settings, columnCeiling } from '$lib/stores/settings';
	import MasonryGrid from '$lib/components/MasonryGrid.svelte';
	import SearchTile from '$lib/components/SearchTile.svelte';
	import StatusCard from '$lib/components/StatusCard.svelte';

	/**
	 * The search results: one heading per non-empty
	 * kind, hits packed through the shared `MasonryGrid`. This is a
	 * grouped-results renderer, not a packer: it owns the headings and the
	 * kind grouping, and every tile goes through the one packer. The panel and
	 * the full results page both render through this so the two can never
	 * drift into two designs, and neither carries a packer of its own.
	 */
	let { results }: { results: SearchResult[] } = $props();

	const groups = $derived(groupByKind(results));

	const kindLabel: Record<SearchKind, string> = {
		// The two long-standing drawer strings are wired up rather than re-invented.
		person: I18nTags.drawer.search_result_people_label,
		post: I18nTags.search.kind_post,
		tag: I18nTags.drawer.search_result_hashtag_label,
		event: I18nTags.search.kind_event,
		place: I18nTags.search.kind_place,
		group: I18nTags.search.kind_group
	};

	function resultKey(result: SearchResult): string {
		switch (result.kind) {
			case 'person':
				return `person:${result.account.id}`;
			case 'post':
				return `post:${result.status.id}`;
			case 'tag':
				return `tag:${result.tag.name}`;
			case 'event':
				return `event:${result.event.uri}`;
			case 'place':
				return `place:${result.place.osmType}:${result.place.osmId}`;
			case 'group':
				return `group:${result.group.acct}`;
		}
	}
</script>

{#each groups as group (group.kind)}
	<section class="kind">
		<h3 class="kind-title">{$t(kindLabel[group.kind])}</h3>
		<MasonryGrid
			itemCount={group.results.length}
			minColumnWidth={STATUS_CARD_MIN_WIDTH}
			maxColumns={columnCeiling($settings.maximumNumberOfColumnsInMultiLineMode)}
		>
			{#each group.results as result (resultKey(result))}
				<div class="masonry-item">
					{#if result.kind === 'post'}
						<StatusCard status={result.status} />
					{:else}
						<SearchTile {result} />
					{/if}
				</div>
			{/each}
		</MasonryGrid>
	</section>
{/each}

<style>
	.kind + .kind {
		margin-top: 8px;
	}
	.kind-title {
		margin: 0 0 10px;
		font-size: var(--type-section-size);
		font-weight: 700;
		color: var(--secondary-text);
	}
</style>
