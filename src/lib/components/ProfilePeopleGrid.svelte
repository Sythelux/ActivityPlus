<script lang="ts">
	import type { Entity } from 'megalodon';
	import { sanitizeHtml } from '$lib/sanitize';

	/**
	 * A labelled grid of profile faces, the profile's "Following" or
	 * "Followers" subset (2013 layout). Shows up to `max` faces; the count is
	 * the account's own following/followers total (the fetched list is only a
	 * first page and may be shorter, or empty when the server hides it).
	 *
	 * Terminology (STYLE_GUIDE): use followers, following or mutuals here
	 * never the retired metaphor.
	 */
	let {
		title,
		accounts,
		count,
		max = 12
	}: {
		title: string;
		accounts: Entity.Account[];
		count: number;
		max?: number;
	} = $props();

	const faces = $derived(accounts.slice(0, max));
</script>

<section class="people">
	<h3 class="people-title">{title} <span class="people-count">({count})</span></h3>
	{#if faces.length === 0}
		<p class="people-empty">-</p>
	{:else}
		<div class="faces">
			{#each faces as face (face.id)}
				<a
					class="face"
					href={`/accounts/${encodeURIComponent(face.acct)}`}
					title="@{face.acct}"
				>
					<img src={face.avatar} alt={face.username} loading="lazy" />
					<span class="face-name">{@html sanitizeHtml(face.display_name || face.username)}</span>
				</a>
			{/each}
		</div>
	{/if}
</section>

<style>
	.people-title {
		margin: 0 0 10px;
		font-size: 13px;
		font-weight: 700;
		color: var(--text);
		text-transform: uppercase;
		letter-spacing: 0.03em;
	}
	.people-count {
		color: var(--secondary-text);
		font-weight: 600;
	}
	.people-empty {
		margin: 0;
		color: var(--secondary-text);
		font-size: 13px;
	}
	.faces {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.face {
		display: flex;
		flex-direction: column;
		align-items: center;
		width: 52px;
		gap: 4px;
		text-decoration: none;
	}
	.face:hover {
		text-decoration: none;
	}
	.face img {
		width: 44px;
		height: 44px;
		border-radius: 50%;
		object-fit: cover;
		border: 1px solid var(--border-color);
	}
	.face-name {
		font-size: 10px;
		line-height: 1.2;
		color: var(--secondary-text);
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		text-align: center;
	}
</style>
