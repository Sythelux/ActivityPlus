<script lang="ts">
	import type { Entity } from 'megalodon';
	import { sanitizeHtml } from '$lib/sanitize';

	/**
	 * AccountTile, compact avatar + name + handle card used by the Explore
	 * discovery surfaces ("N people you might know" widget on Discover and the
	 * People grid on /explore/suggestions). Whole tile links to the profile.
	 */
	let { account }: { account: Entity.Account } = $props();

	const href = $derived(`/accounts/${encodeURIComponent(account.acct)}`);
	const displayName = $derived(sanitizeHtml(account.display_name || account.username));
</script>

<a class="tile dialog-theme-bg-color" {href} title="@{account.acct}">
	<img class="avatar" src={account.avatar} alt="" loading="lazy" />
	<span class="meta">
		<span class="name primary-read-text-color">{@html displayName}</span>
		<span class="acct secondary-read-text-color">@{account.acct}</span>
	</span>
</a>

<style>
	/* Stream-card tokens: #fff, 1px #e5e5e5, 2px radius, hover lift. */
	.tile {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 12px;
		border: 1px solid var(--border-color, #e5e5e5);
		border-radius: 2px;
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
		text-decoration: none;
		color: inherit;
		transition: box-shadow 0.2s;
		min-width: 0;
	}
	.tile:hover {
		box-shadow: 0 3px 6px rgba(0, 0, 0, 0.15);
		text-decoration: none;
	}
	.avatar {
		width: 36px;
		height: 36px;
		border-radius: 50%;
		flex-shrink: 0;
		object-fit: cover;
	}
	.meta {
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: 1.3;
	}
	.name {
		font-size: 13px;
		font-weight: 700;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.acct {
		font-size: 12px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
