<script lang="ts">
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * The end of a fixed-size feed.
	 *
	 * `/explore/hot`, `/explore/links` and `/explore/suggestions` each fetch one
	 * page and stop. Nothing asks for a next page, so without a marker the page
	 * ends mid-card and reads as "still loading", measured: about nine visible
	 * cards on Discover and then nothing, on every Explore tab.
	 *
	 * This is the same end-of-list pattern the paging waterfall uses (the
	 * `.load-more-sentinel` + `.status-hint` pair, `TimelineWaterfall.svelte`),
	 * so the two surfaces read as one convention and the same measurement finds
	 * both. It is deliberately **not** a pager: the tag timeline's paging is
	 * separate, and nothing here may request another page.
	 *
	 * The copy is its own key, not the waterfall's "You have seen all posts.":
	 * that sentence is about posts, and these three lists are posts, links and
	 * people respectively.
	 */
	let { label = I18nTags.explore.end_of_list }: { label?: string } = $props();
</script>

<div class="load-more-sentinel" aria-live="polite">
	<p class="status-hint">{$t(label)}</p>
</div>

<style>
	/* Same rule as the waterfall's sentinel: the hint text is the only thing
	   that takes up space. */
	.load-more-sentinel {
		padding: 4px 0 24px;
		text-align: center;
	}
	.status-hint {
		color: var(--secondary-text);
	}
</style>
