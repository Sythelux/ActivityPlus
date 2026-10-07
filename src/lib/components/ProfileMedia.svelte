<script lang="ts">
	import { browser } from '$app/environment';
	import type { Entity } from 'megalodon';
	import { getAccountStatuses } from '$lib/api';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { getProfileState } from '$lib/profile/context';

	/**
	 * Profile → Photos / Videos tab. Both are the account's media statuses
	 * (`only_media=true`), flattened to their attachments and filtered by type:
	 * `image` for Photos, `video`/`gifv` for Videos (see
	 * docs/research/reference-2013-2013-profile.md §5). "Load more" pages older
	 * media with `max_id`.
	 *
	 * Videos render as a poster with a play overlay linking to the post, a
	 * `<video controls>` cannot sit inside an `<a>` (invalid HTML, and play
	 * would navigate).
	 */
	let { kind }: { kind: 'photos' | 'videos' } = $props();

	const profile = getProfileState();
	const PAGE_SIZE = 40;

	interface MediaItem {
		key: string;
		src: string;
		poster?: string;
		alt: string;
		detailHref: string;
	}

	let items = $state<MediaItem[]>([]);
	let loading = $state(false);
	let loadingMore = $state(false);
	let error = $state<string | null>(null);
	let hasMore = $state(false);

	function collect(list: Entity.Status[]): { items: MediaItem[]; maxId: string | null } {
		const wanted = kind === 'photos' ? ['image'] : ['video', 'gifv'];
		const out: MediaItem[] = [];
		let maxId: string | null = null;
		for (const status of list) {
			maxId = status.id;
			for (const attachment of status.media_attachments) {
				if (!wanted.includes(attachment.type)) continue;
				out.push({
					key: `${status.id}-${attachment.id}`,
					src: attachment.url,
					poster: attachment.preview_url || undefined,
					alt: attachment.description ?? '',
					detailHref: `/statuses/${status.id}`
				});
			}
		}
		return { items: out, maxId };
	}

	let loadedMaxId = $state<string | null>(null);

	$effect(() => {
		const acc = profile.account;
		if (!browser || !acc) return;

		let cancelled = false;
		loading = true;
		error = null;
		items = [];
		loadedMaxId = null;

		getAccountStatuses(acc.id, { onlyMedia: true, limit: PAGE_SIZE })
			.then((list) => {
				if (cancelled) return;
				const result = collect(list);
				items = result.items;
				loadedMaxId = result.maxId;
				hasMore = list.length === PAGE_SIZE;
			})
			.catch((err: unknown) => {
				if (!cancelled) error = err instanceof Error ? err.message : null;
			})
			.finally(() => {
				if (!cancelled) loading = false;
			});

		return () => {
			cancelled = true;
		};
	});

	async function loadMore(): Promise<void> {
		const acc = profile.account;
		if (!acc || loadingMore || !loadedMaxId) return;
		loadingMore = true;
		try {
			const list = await getAccountStatuses(acc.id, {
				onlyMedia: true,
				limit: PAGE_SIZE,
				maxId: loadedMaxId
			});
			const result = collect(list);
			items = [...items, ...result.items];
			loadedMaxId = result.maxId;
			hasMore = list.length === PAGE_SIZE;
		} catch (err: unknown) {
			error = err instanceof Error ? err.message : null;
		} finally {
			loadingMore = false;
		}
	}
</script>

<main class="profile-media">
	{#if loading}
		<p class="status-hint">
			{kind === 'photos' ? $t(I18nTags.profile.loading_photos) : $t(I18nTags.profile.loading_videos)}
		</p>
	{:else if error}
		<p class="status-hint error">{error}</p>
	{:else if items.length === 0}
		<p class="status-hint">
			{kind === 'photos' ? $t(I18nTags.profile.no_photos) : $t(I18nTags.profile.no_videos)}
		</p>
	{:else}
		<div class="media-grid">
			{#each items as item (item.key)}
				<a class="media-tile" href={item.detailHref} title={item.alt}>
					{#if kind === 'videos'}
						{#if item.poster}
							<img src={item.poster} alt={item.alt} loading="lazy" />
						{:else}
							<span class="video-fallback"></span>
						{/if}
						<span class="play-badge material-symbols-outlined">play_circle</span>
					{:else}
						<img src={item.poster ?? item.src} alt={item.alt} loading="lazy" />
					{/if}
				</a>
			{/each}
		</div>
		{#if hasMore}
			<div class="load-more">
				<button class="load-more-btn" type="button" disabled={loadingMore} onclick={loadMore}>
					{loadingMore ? '…' : $t(I18nTags.profile.load_more)}
				</button>
			</div>
		{/if}
	{/if}
</main>

<style>
	.profile-media {
		margin-top: 20px;
	}
	.media-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
		gap: 12px;
	}
	.media-tile {
		position: relative;
		display: block;
		border: 1px solid var(--border-color, #e5e5e5);
		border-radius: 2px;
		overflow: hidden;
		background: #000;
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
	}
	.media-tile:hover {
		box-shadow: 0 3px 6px rgba(0, 0, 0, 0.15);
	}
	.media-tile img,
	.video-fallback {
		display: block;
		width: 100%;
		height: 180px;
		object-fit: cover;
	}
	.video-fallback {
		background: #111;
	}
	.play-badge {
		position: absolute;
		inset: 0;
		margin: auto;
		width: 48px;
		height: 48px;
		font-size: 48px;
		color: rgba(255, 255, 255, 0.9);
		text-shadow: 0 1px 4px rgba(0, 0, 0, 0.6);
		pointer-events: none;
	}
	.load-more {
		display: flex;
		justify-content: center;
		margin-top: 16px;
	}
	.load-more-btn {
		border: 1px solid var(--border-color, #e5e5e5);
		background: var(--dialog-bg, #fff);
		color: var(--text);
		border-radius: 4px;
		padding: 9px 22px;
		font-family: var(--font-family);
		font-size: 14px;
		font-weight: 600;
		cursor: pointer;
	}
	.load-more-btn:disabled {
		opacity: 0.6;
		cursor: default;
	}
	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}
</style>
