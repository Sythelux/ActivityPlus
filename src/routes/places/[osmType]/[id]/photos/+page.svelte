<script lang="ts">
	import type { Entity } from 'megalodon';
	import { getPlacePage } from '$lib/places/placePage.svelte';
	import MediaViewer from '$lib/components/MediaViewer.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * Place page, Photos tab: every image from posts about the place, then
	 * Wikimedia Commons pictures, opening in the shared `MediaViewer`.
	 * Commons files are wrapped as image attachments (alt = file name).
	 */
	const pageState = getPlacePage();

	const media = $derived<Entity.Attachment[]>([
		...pageState.posts.flatMap(({ status }) =>
			(status.reblog ?? status).sensitive ? [] : (status.reblog ?? status).media_attachments.filter((m) => m.type === 'image')
		),
		...pageState.commons.map(
			(c): Entity.Attachment => ({
				id: `commons:${c.title}`,
				type: 'image',
				url: c.largeUrl,
				preview_url: c.thumbUrl,
				remote_url: c.pageUrl,
				text_url: null,
				meta: null,
				description: c.title.replace(/^File:/, ''),
				blurhash: null
			})
		)
	]);

	let viewerOpen = $state(false);
	let startIndex = $state(0);
	let gridEl = $state<HTMLDivElement | null>(null);

	/** The clicked thumbnail: the viewer's flight starts and ends there. */
	function photoOrigin(index: number): Element | null {
		return gridEl?.children[index]?.querySelector('img') ?? null;
	}
</script>

{#if media.length === 0}
	<EmptyState
		icon="photo_library"
		title={$t(I18nTags.places.no_photos)}
		description={$t(I18nTags.pageCopy.empty_place_photos_hint)}
	/>
{:else}
	<div class="photo-grid" bind:this={gridEl}>
		{#each media as item, i (item.id)}
			<button
				class="photo"
				type="button"
				aria-label={item.description ?? ''}
				onclick={() => {
					startIndex = i;
					viewerOpen = true;
				}}
			>
				<img src={item.preview_url ?? item.url} alt={item.description ?? ''} loading="lazy" />
			</button>
		{/each}
	</div>
	<MediaViewer
		open={viewerOpen}
		{media}
		{startIndex}
		origin={photoOrigin}
		onclose={() => (viewerOpen = false)}
	/>
{/if}

<style>
	.photo-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
		gap: 8px;
	}
	.photo {
		aspect-ratio: 1;
		padding: 0;
		border: none;
		border-radius: 2px;
		background: var(--background);
		cursor: zoom-in;
		overflow: hidden;
	}
	.photo img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.photo:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}
</style>
