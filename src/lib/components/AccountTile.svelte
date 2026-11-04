<script lang="ts">
	import type { Entity } from 'megalodon';
	import { sanitizeHtml } from '$lib/sanitize';

	/**
	 * AccountTile: compact avatar + name + handle card used by the Explore
	 * discovery surfaces ("N people you might know" widget on Discover and the
	 * People grid on /explore/suggestions). Whole tile links to the profile.
	 */
	let { account }: { account: Entity.Account } = $props();

	const href = $derived(`/accounts/${encodeURIComponent(account.acct)}`);
	const displayName = $derived(sanitizeHtml(account.display_name || account.username));
</script>

<a class="tile card-surface card-surface--interactive" {href} title="@{account.acct}">
	<img class="avatar" src={account.avatar} alt="" loading="lazy" />
	<span class="meta">
		<span class="name primary-read-text-color">{@html displayName}</span>
		<span class="acct secondary-read-text-color">@{account.acct}</span>
	</span>
</a>

<style>
	/* A tile you can open: `.card-surface` owns the chrome and the hover lift
; the flex row, its padding and the truncation are this tile's role. */
	.tile {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 12px;
		text-decoration: none;
		color: inherit;
		min-width: 0;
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
		line-height: 1.4;
	}
	.name {
		font-size: var(--type-body-size);
		font-weight: 400;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.acct {
		font-size: var(--type-small-size);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
