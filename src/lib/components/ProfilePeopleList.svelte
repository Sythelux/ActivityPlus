<script lang="ts">
	import type { Entity } from 'megalodon';
	import { browser } from '$app/environment';
	import { getPeoplePage } from '$lib/api';
	import Notice from '$lib/components/Notice.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { getProfileState } from '$lib/profile/context';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import AccountTile from '$lib/components/AccountTile.svelte';

	/**
	 * `/accounts/<acct>/following` and `/accounts/<acct>/followers`: the
	 * facepile's "View all" target. Both routes render this with a different `kind`; a small toggle at
	 * the top moves between them, matching the 2013 profile's "no profile tab
	 * active, small toggle instead" pattern.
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
	<!--
		Two links between two real routes, so they are links, not ARIA tabs: the
		tablist/tab pattern needs a tabpanel and arrow-key roving focus, and this
		control has neither: it navigates. `aria-current` carries the active
		state, matching the Menubar's tab language.
	-->
	<div class="people-tabs">
		<a
			href={followingHref}
			aria-current={kind === 'following' ? 'page' : undefined}
			class:active={kind === 'following'}
		>
			<span class="tab-label">{$t(I18nTags.profile.following)}</span> <span class="tab-count">({followingCount})</span>
		</a>
		<a
			href={followersHref}
			aria-current={kind === 'followers' ? 'page' : undefined}
			class:active={kind === 'followers'}
		>
			<span class="tab-label">{$t(I18nTags.profile.followers)}</span> <span class="tab-count">({followersCount})</span>
		</a>
	</div>

	{#if !profile.isCurrentUser}
		<section class="explainer card-surface">
			<h2 class="explainer-title">{$t(I18nTags.profile.people_explainer_title)}</h2>
			<p class="explainer-body secondary-read-text-color">{$t(I18nTags.profile.people_explainer_body)}</p>
		</section>
	{/if}

	{#if loading}
		<p class="status-hint secondary-read-text-color">{$t(I18nTags.profile.loading, { acct })}</p>
	{:else if hidden}
		<Notice tone="info">{$t(I18nTags.profile.people_hidden)}</Notice>
	{:else if accounts.length === 0}
		<EmptyState
			icon="people"
			title={$t(I18nTags.profile.people_empty)}
			description={$t(I18nTags.pageCopy.empty_people_hint)}
		/>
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
	/*
	 * Following/Followers are tabs in the app's tab language, not a segmented
	 * pill: inline, 13px/600, neutral until
	 * active, with the same 3px `--primary` underline the Menubar uses.
	 */
	.people-tabs {
		display: inline-flex;
		align-items: stretch;
		gap: 24px;
		margin-bottom: 16px;
		border-bottom: 1px solid var(--border-color);
	}
	.people-tabs a {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 8px 2px;
		font-size: var(--type-body-size);
		font-weight: 400;
		line-height: var(--type-body-leading);
		color: var(--secondary-text);
		text-decoration: none;
		white-space: nowrap;
		border-bottom: 3px solid transparent;
		margin-bottom: -1px;
		transition: color var(--motion-fast) var(--ease-out);
	}
	.people-tabs a:hover {
		text-decoration: none;
		color: var(--primary);
	}
	.people-tabs a.active {
		color: var(--primary);
		border-bottom-color: var(--primary);
	}
	.people-tabs a:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: 2px;
	}
	.tab-count {
		font-weight: 400;
		opacity: 0.85;
	}
	/* `.card-surface` owns hairline/radius/fill/rest shadow. */
	.explainer {
		max-width: 640px;
		margin-bottom: 20px;
		padding: 16px;
	}
	.explainer-title {
		margin: 0 0 8px;
		font-size: var(--type-section-size);
		font-weight: 700;
		color: var(--text);
	}
	.explainer-body {
		margin: 0;
		font-size: var(--type-body-size);
		line-height: 1.4;
		/* running copy: the prose measure */
		max-inline-size: var(--measure-prose);
	}
	.status-hint {
		font-size: var(--type-small-size);
	}
	.people-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
		gap: 12px;
	}
</style>
