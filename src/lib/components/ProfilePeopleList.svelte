<script lang="ts">
	import type { Entity } from 'megalodon';
	import { browser } from '$app/environment';
	import { getPeoplePage } from '$lib/api';
	import Notice from '$lib/components/Notice.svelte';
	import { getProfileState } from '$lib/profile/context';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import AccountTile from '$lib/components/AccountTile.svelte';

	/**
	 * `/accounts/<acct>/following` and `/accounts/<acct>/followers`: the
	 * facepile's "View all" target (docs/research/reference-2013-2013-profile.md
	 * §8). Both routes render this with a different `kind`; a small toggle at
	 * the top moves between them, matching the research doc's "no profile tab
	 * active, small toggle instead" recommendation.
	 *
	 * The explainer banner (same shape as Suggested's "How groups work") only
	 * shows for someone else's profile: for your own account this app talks
	 * to your own home server, which really does have the full list; the
	 * federation limit only applies to a REMOTE account's connections.
	 */
	let { kind }: { kind: 'following' | 'followers' } = $props();

	const profile = getProfileState();

	let accounts = $state<Entity.Account[]>([]);
	let loading = $state(false);
	let loadingMore = $state(false);
	/** Cursor for the next page; undefined once the server says there is none. */
	let nextMaxId = $state<string | undefined>(undefined);
	/** The server refused the list (403, hidden collection, auth). */
	let refused = $state(false);
	// Bumped on every scope change so a page in flight for the previous
	// profile or kind can't land in this one.
	let run = 0;

	$effect(() => {
		const id = profile.account?.id;
		const currentKind = kind;
		if (!browser || !id) return;
		const mine = ++run;
		accounts = [];
		nextMaxId = undefined;
		refused = false;
		// A page still in flight for the previous scope skips its own reset
		// (its `finally` sees `mine !== run`), so clear the flag here or this
		// profile's "Show more" starts out disabled forever.
		loadingMore = false;
		loading = true;
		getPeoplePage(id, currentKind)
			.then((page) => {
				if (mine !== run) return;
				accounts = page.accounts;
				nextMaxId = page.nextMaxId;
			})
			.catch(() => {
				if (mine === run) refused = true;
			})
			.finally(() => {
				if (mine === run) loading = false;
			});
	});

	/** Append the next page; keeps what is shown when a page fails. */
	async function loadMore(): Promise<void> {
		const id = profile.account?.id;
		if (!id || !nextMaxId || loadingMore) return;
		const mine = run;
		loadingMore = true;
		try {
			const page = await getPeoplePage(id, kind, nextMaxId);
			if (mine !== run) return;
			const known = new Set(accounts.map((a) => a.id));
			accounts = [...accounts, ...page.accounts.filter((a) => !known.has(a.id))];
			nextMaxId = page.nextMaxId;
		} catch {
			// leave the button for a retry
		} finally {
			if (mine === run) loadingMore = false;
		}
	}

	const acct = $derived(profile.account?.acct ?? '');
	const followingHref = $derived(`/accounts/${encodeURIComponent(acct)}/following`);
	const followersHref = $derived(`/accounts/${encodeURIComponent(acct)}/followers`);
	const followingCount = $derived(profile.account?.following_count ?? 0);
	const followersCount = $derived(profile.account?.followers_count ?? 0);
	// A list that comes back empty while the profile reports people in it is
	// hidden (Mastodon's "hide your network") or not available from here.
	const hidden = $derived(
		refused || (accounts.length === 0 && (kind === 'following' ? followingCount : followersCount) > 0)
	);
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
	{:else if hidden}
		<Notice tone="info">{$t(I18nTags.profile.people_hidden)}</Notice>
	{:else if accounts.length === 0}
		<p class="status-hint secondary-read-text-color">{$t(I18nTags.profile.people_empty)}</p>
	{:else}
		<div class="people-grid">
			{#each accounts as person (person.id)}
				<AccountTile account={person} />
			{/each}
		</div>
		{#if nextMaxId}
			<button class="load-more secondary-action" type="button" disabled={loadingMore} onclick={() => void loadMore()}>
				{$t(loadingMore ? I18nTags.profile.people_loading_more : I18nTags.profile.people_load_more)}
			</button>
		{/if}
	{/if}
</div>

<style>
	.people-page {
		padding: 20px 0;
	}
	.load-more {
		display: block;
		margin: 20px auto 0;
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
