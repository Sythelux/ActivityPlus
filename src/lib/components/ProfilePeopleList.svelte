<script lang="ts">
	import type { Entity } from 'megalodon';
	import { browser } from '$app/environment';
	import { getFollowing, getFollowers } from '$lib/api';
	import { getProfileState } from '$lib/profile/context';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import AccountTile from '$lib/components/AccountTile.svelte';

	/**
	 * `/accounts/<acct>/following` and `/accounts/<acct>/followers`, the
	 * facepile's "View all" target (docs/research/reference-2013-2013-profile.md
	 * §8). Both routes render this with a different `kind`; a small toggle at
	 * the top moves between them, matching the research doc's "no profile tab
	 * active, small toggle instead" recommendation.
	 *
	 * The explainer banner (same shape as Suggested's "How groups work") only
	 * shows for someone else's profile, for your own account this app talks
	 * to your own home server, which really does have the full list; the
	 * federation limit only applies to a REMOTE account's connections.
	 */
	let { kind }: { kind: 'following' | 'followers' } = $props();

	const profile = getProfileState();

	let accounts = $state<Entity.Account[]>([]);
	let loading = $state(false);

	$effect(() => {
		const id = profile.account?.id;
		const currentKind = kind;
		if (!browser || !id) return;
		let cancelled = false;
		accounts = [];
		loading = true;
		const fetched =
			currentKind === 'following'
				? getFollowing(id, { all: true }).then((result) => result.accounts)
				: getFollowers(id, 80);
		fetched
			.catch(() => [] as Entity.Account[])
			.then((list) => {
				if (!cancelled) accounts = list;
			})
			.finally(() => {
				if (!cancelled) loading = false;
			});
		return () => {
			cancelled = true;
		};
	});

	const acct = $derived(profile.account?.acct ?? '');
	const followingHref = $derived(`/accounts/${encodeURIComponent(acct)}/following`);
	const followersHref = $derived(`/accounts/${encodeURIComponent(acct)}/followers`);
	const followingCount = $derived(profile.account?.following_count ?? 0);
	const followersCount = $derived(profile.account?.followers_count ?? 0);
</script>

<div class="people-page">
	<div class="people-toggle" role="tablist">
		<a href={followingHref} role="tab" aria-selected={kind === 'following'} class:active={kind === 'following'}>
			{$t(I18nTags.profile.following)} <span class="toggle-count">({followingCount})</span>
		</a>
		<a href={followersHref} role="tab" aria-selected={kind === 'followers'} class:active={kind === 'followers'}>
			{$t(I18nTags.profile.followers)} <span class="toggle-count">({followersCount})</span>
		</a>
	</div>

	{#if !profile.isCurrentUser}
		<section class="explainer dialog-theme-bg-color">
			<h2 class="explainer-title">{$t(I18nTags.profile.people_explainer_title)}</h2>
			<p class="explainer-body secondary-read-text-color">{$t(I18nTags.profile.people_explainer_body)}</p>
		</section>
	{/if}

	{#if loading}
		<p class="status-hint secondary-read-text-color">{$t(I18nTags.profile.loading, { acct })}</p>
	{:else if accounts.length === 0}
		<p class="status-hint secondary-read-text-color">{$t(I18nTags.profile.people_empty)}</p>
	{:else}
		<div class="people-grid">
			{#each accounts as person (person.id)}
				<AccountTile account={person} />
			{/each}
		</div>
	{/if}
</div>

<style>
	.people-page {
		padding: 20px 0;
	}
	.people-toggle {
		display: inline-flex;
		gap: 4px;
		margin-bottom: 16px;
		padding: 3px;
		border: 1px solid var(--border-color);
		border-radius: 20px;
		background: var(--dialog-bg);
	}
	.people-toggle a {
		padding: 6px 16px;
		border-radius: 16px;
		font-size: 13px;
		font-weight: 600;
		color: var(--secondary-text);
		text-decoration: none;
	}
	.people-toggle a:hover {
		text-decoration: none;
		color: var(--text);
	}
	.people-toggle a.active {
		background: var(--primary);
		color: var(--alternate-text, #fff);
	}
	.toggle-count {
		font-weight: 400;
		opacity: 0.85;
	}
	.explainer {
		max-width: 640px;
		margin-bottom: 20px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
		padding: 16px;
	}
	.explainer-title {
		margin: 0 0 8px;
		font-size: 15px;
		font-weight: 600;
		color: var(--text);
	}
	.explainer-body {
		margin: 0;
		font-size: 13px;
		line-height: 1.5;
	}
	.status-hint {
		font-size: 13px;
	}
	.people-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
		gap: 12px;
	}
</style>
