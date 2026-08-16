<script lang="ts">
	import type { Entity } from 'megalodon';
	import { sanitizeHtml } from '$lib/sanitize';

	let { status }: { status: Entity.Status } = $props();

	const target = $derived(status.reblog ?? status);
	const isReblog = $derived(Boolean(status.reblog));

	const displayName = $derived(sanitizeHtml(target.account.display_name));
	const content = $derived(sanitizeHtml(target.content));
	const acct = $derived(target.account.acct);
	const avatar = $derived(target.account.avatar);
	const createdAt = $derived(formatTime(target.created_at));

	function formatTime(iso: string): string {
		const d = new Date(iso);
		const now = Date.now();
		const diff = now - d.getTime();
		const mins = Math.floor(diff / 60_000);
		if (mins < 1) return 'just now';
		if (mins < 60) return `${mins}m`;
		const hours = Math.floor(mins / 60);
		if (hours < 24) return `${hours}h`;
		const days = Math.floor(hours / 24);
		if (days < 7) return `${days}d`;
		return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(d);
	}
</script>

<div class="status">
	{#if isReblog}
		<div class="boosted">boosted</div>
	{/if}

	<div class="status-header">
		<img class="avatar" src={avatar} alt="" />
		<div class="status-meta">
			<span class="display-name">{@html displayName}</span>
			<span class="acct">@{acct}</span>
		</div>
		<time class="created-at" datetime={target.created_at}>{createdAt}</time>
	</div>

	{#if target.spoiler_text}
		<div class="spoiler">{@html sanitizeHtml(target.spoiler_text)}</div>
	{/if}

	{#if target.content}
		<div class="content">{@html content}</div>
	{/if}

	{#if target.media_attachments.length > 0}
		<div class="media">
			{#each target.media_attachments as media (media.id)}
				{#if media.type === 'image'}
					<img class="media-item" src={media.url} alt={media.description ?? ''} loading="lazy" />
				{:else if media.type === 'gifv' || media.type === 'video'}
					<video class="media-item" src={media.url} controls playsinline preload="metadata"><track kind="captions" /></video>
				{:else if media.type === 'audio'}
					<audio class="media-item" src={media.url} controls preload="metadata"></audio>
				{/if}
			{/each}
		</div>
	{/if}
</div>

<style>
	.status {
		border: 1px solid var(--border-color, #e0e0e0);
		border-radius: 8px;
		padding: 12px 16px;
		margin-bottom: 12px;
		background: var(--card-bg, #fff);
	}
	.boosted {
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: #888;
		margin-bottom: 8px;
	}
	.status-header {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 8px;
	}
	.avatar {
		width: 40px;
		height: 40px;
		border-radius: 50%;
		flex-shrink: 0;
	}
	.status-meta {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
	}
	.display-name {
		font-weight: 600;
		line-height: 1.2;
	}
	.acct {
		color: #888;
		font-size: 0.85rem;
	}
	.created-at {
		color: #888;
		font-size: 0.85rem;
		flex-shrink: 0;
	}
	.spoiler {
		padding: 8px;
		margin: 8px 0;
		background: #f5f5f5;
		border-radius: 6px;
	}
	.content {
		word-wrap: break-word;
		white-space: pre-wrap;
	}
	.content :global(p) {
		margin: 0 0 10px 0;
	}
	.content :global(p:last-child) {
		margin-bottom: 0;
	}
	.media {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 10px;
	}
	.media-item {
		max-width: 100%;
		border-radius: 6px;
	}
	img.media-item {
		width: 100%;
		height: auto;
	}
</style>