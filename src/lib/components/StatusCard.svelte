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
	const profileHref = $derived(`/accounts/${encodeURIComponent(target.account.acct)}`);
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

<div class="status-card dialog-theme-bg-color">
	{#if isReblog}
		<div class="boosted">boosted</div>
	{/if}

	<div class="status-header">
		<img class="avatar" src={avatar} alt="" />
		<div class="status-meta">
			<a class="display-name" href={profileHref}>{@html displayName}</a>
			<a class="acct" href={profileHref}>@{acct}</a>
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

	<div class="operate-btn-group">
		<button class="circle-btn" aria-label="Reply">
			<span class="material-icons">reply</span>
			{#if target.replies_count > 0}<span class="count">{target.replies_count}</span>{/if}
		</button>
		<button class="circle-btn" aria-label="Boost">
			<span class="material-icons">repeat</span>
			{#if target.reblogs_count > 0}<span class="count">{target.reblogs_count}</span>{/if}
		</button>
		<button class="circle-btn" aria-label="Favorite">
			<span class="material-icons">star_border</span>
			{#if target.favourites_count > 0}<span class="count">{target.favourites_count}</span>{/if}
		</button>
	</div>
</div>

<style>
	.status-card {
		border: 1px solid var(--border-color, #e0e0e0);
		border-radius: 8px;
		padding: 12px 16px;
		margin-bottom: 12px;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
	}
	.boosted {
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--secondary-text);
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
		color: var(--text);
	}
	.display-name:hover {
		text-decoration: none;
	}
	.acct {
		color: var(--secondary-text);
		font-size: 0.85rem;
	}
	.acct:hover {
		text-decoration: none;
	}
	.created-at {
		color: var(--secondary-text);
		font-size: 0.85rem;
		flex-shrink: 0;
	}
	.spoiler {
		padding: 8px;
		margin: 8px 0;
		background: var(--background);
		border-radius: 6px;
		color: var(--text);
	}
	.content {
		word-wrap: break-word;
		white-space: pre-wrap;
		color: var(--text);
	}
	.content :global(a) {
		color: var(--secondary);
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
	.operate-btn-group {
		display: flex;
		align-items: center;
		margin-top: 10px;
		padding-top: 6px;
	}
	.operate-btn-group :global(.circle-btn) {
		margin: 0 8px 0 0;
	}
	.operate-btn-group :global(.count) {
		margin-left: 2px;
		font-size: 13px;
	}
</style>