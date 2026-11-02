<script lang="ts">
	import { page } from '$app/state';
	import { getPlacePage } from '$lib/places/placePage.svelte';
	import { normalizeForSearch } from '$lib/search/liveFilter';
	import StatusCard from '$lib/components/StatusCard.svelte';
	import PlaceInfoCard from '$lib/components/PlaceInfoCard.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * Place page: Posts tab (mid-2013 merged page, `Scripts/.out/frames/
	 * local-mid2013-place-page-layouts/` 0016-0018: posts in two stream
	 * columns, a people column on the right). `?q=` filters to posts
	 * mentioning a "People talk about" keyword from the About tab.
	 */
	const pageState = getPlacePage();
	const query = $derived(page.url.searchParams.get('q')?.trim() ?? '');
	const base = $derived(`/places/${page.params.osmType}/${page.params.id}`);

	const posts = $derived(
		query
			? pageState.posts.filter((p) =>
					normalizeForSearch((p.status.reblog ?? p.status).content.replace(/<[^>]+>/g, ' ')).includes(normalizeForSearch(query))
				)
			: pageState.posts
	);
	/** Two stream columns, filled alternately so the newest posts sit at the top of both. */
	const columns = $derived([posts.filter((_, i) => i % 2 === 0), posts.filter((_, i) => i % 2 === 1)]);

	const people = $derived.by(() => {
		const seen = new Set<string>();
		return pageState.posts
			.map((p) => (p.status.reblog ?? p.status).account)
			.filter((a) => !seen.has(a.id) && seen.add(a.id));
	});
</script>

{#if query}
	<p class="filter-line">
		{$t(I18nTags.places.posts_filtered, { q: query })}
		<a href={`${base}/posts`}>{$t(I18nTags.places.clear_filter)}</a>
	</p>
{/if}

<div class="posts-layout">
	{#if posts.length === 0}
		<div class="posts-empty">
			<EmptyState
				icon="chat_bubble_outline"
				title={$t(I18nTags.pageCopy.empty_no_posts_title)}
				description={$t(I18nTags.places.posts_empty)}
			/>
		</div>
	{:else}
		{#each columns as column, c (c)}
			<div class="post-column">
				{#each column as post (post.status.id)}
					<StatusCard status={post.status} />
				{/each}
			</div>
		{/each}
	{/if}
	<aside class="side-column">
		<PlaceInfoCard title={$t(I18nTags.places.people_posted_here)} tone="blue">
			{#if people.length === 0}
				<EmptyState
					icon="people"
					title={$t(I18nTags.pageCopy.empty_no_people_here_title)}
					description={$t(I18nTags.places.no_people)}
					compact
				/>
			{:else}
				<ul class="people">
					{#each people as account (account.id)}
						<li>
							<a class="person" href={`/accounts/${encodeURIComponent(account.acct)}`}>
								<img class="person-avatar" src={account.avatar} alt="" loading="lazy" />
								<span>{account.display_name || account.username}</span>
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		</PlaceInfoCard>
	</aside>
</div>

<style>
	.posts-layout {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 16px;
		align-items: start;
	}
	.post-column {
		display: flex;
		flex-direction: column;
		gap: 16px;
		min-width: 0;
	}
	.posts-empty {
		grid-column: span 2;
	}
	@media (max-width: 900px) {
		.posts-layout {
			grid-template-columns: 1fr;
		}
		.posts-empty {
			grid-column: auto;
		}
	}
	.filter-line {
		margin: 0 0 12px;
		font-size: 13px;
		color: var(--secondary-text);
	}
	.filter-line a {
		margin-left: 8px;
		color: var(--primary);
	}
	.people {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.person {
		display: flex;
		align-items: center;
		gap: 10px;
		color: var(--text);
		text-decoration: none;
		font-size: 13px;
	}
	.person-avatar {
		width: 32px;
		height: 32px;
		border-radius: 50%;
	}
</style>
