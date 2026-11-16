<script lang="ts">
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import type { TagTally } from '$lib/catchUp/tiles';

	/**
	 * "Trending in <list>" (issue #180): the tags the window actually used,
	 * with how many posts used each. It is a count of this visit's own rows, not
	 * the server's trends. The parent only renders it when there is at least one.
	 */
	let { list, tags, limit = 5 }: { list: string; tags: TagTally[]; limit?: number } = $props();

	const shown = $derived(tags.slice(0, limit));
</script>

<section class="tile card-surface" aria-labelledby="trending-title">
	<h2 id="trending-title">{$t(I18nTags.catchUp.trending_title, { list })}</h2>
	<ul>
		{#each shown as tag (tag.key)}
			<li>
				<!-- TODO(#149): use tagHref from $lib/tagLinks once that helper lands. -->
				<a class="tag-name" href={`/tags/${encodeURIComponent(tag.key)}`}>#{tag.name}</a>
				<span class="count">{$t(I18nTags.catchUp.trending_count, { count: tag.count })}</span>
			</li>
		{/each}
	</ul>
</section>

<style>
	.tile {
		padding: 16px;
	}
	h2 {
		margin: 0 0 4px;
		font-size: var(--type-section-size);
		font-weight: 700;
		line-height: var(--type-section-leading);
		color: var(--text);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 6px 0;
	}
	/* The Explore Tags rail's row: ink 14/600 name, muted 11px count at the end. */
	.tag-name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--type-button-size);
		font-weight: 600;
		line-height: var(--type-button-leading);
		color: var(--text);
		text-decoration: none;
	}
	.tag-name:hover {
		text-decoration: underline;
	}
	.tag-name:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}
	.count {
		flex: 0 0 auto;
		color: var(--secondary-text);
		font-size: var(--type-meta-size);
		line-height: var(--type-meta-leading);
	}
</style>
