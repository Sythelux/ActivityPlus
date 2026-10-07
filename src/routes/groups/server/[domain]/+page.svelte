<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { groups, loadGroups } from '$lib/stores/groups';
	import {
		accountToGroupSuggestion,
		groupsOnServer,
		homeServerHost
	} from '$lib/api/groups';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import MasonryGrid from '$lib/components/MasonryGrid.svelte';
	import GroupTile from '$lib/components/GroupTile.svelte';

	/**
	 * The groups you have joined on one server (issue #61). The tabbar carries a
	 * tab per server rather than per group: a Pleroma instance hosts many groups
	 * at `/c/<name>`, so the domain is the useful granularity and the individual
	 * groups are all listed here.
	 *
	 * A local grouping over the same store My groups reads, this route fires no
	 * request of its own, and `loadGroups()` dedupes against the layout's call.
	 */
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	/** SvelteKit decodes the segment for us; `groupsOnServer` normalises the case. */
	const domain = $derived((page.params.domain ?? '').trim());

	const homeHost = $derived(homeServerHost($auth.mastodonServerUri));

	let loading = $state(false);

	$effect(() => {
		if (!isAuthenticated) return;
		loading = true;
		void loadGroups()
			.catch(() => {})
			.finally(() => {
				loading = false;
			});
	});

	const onServer = $derived(groupsOnServer($groups, domain, homeHost));

	function openGroup(account: Entity.Account): void {
		void goto(`/groups/${encodeURIComponent(account.id)}`);
	}
</script>

<svelte:head>
	<title>{$t(I18nTags.groups.server_title, { domain })}, {APP_NAME}</title>
</svelte:head>

<main class="groups-page">
	{#if !isAuthenticated}
		<p class="status-hint">{$t(I18nTags.groups.sign_in)}</p>
	{:else if loading && $groups.length === 0}
		<p class="section-sub secondary-read-text-color">{$t(I18nTags.groups.mine_loading)}</p>
	{:else if onServer.length === 0}
		<header class="discover-head">
			<h1 class="discover-title">{$t(I18nTags.groups.server_title, { domain })}</h1>
		</header>
		<p class="section-sub secondary-read-text-color">
			{$t(I18nTags.groups.server_empty, { domain })}
		</p>
		<p class="section-sub">
			<a class="back-link secondary-read-text-color" href="/groups">
				{$t(I18nTags.groups.back_to_groups)}
			</a>
		</p>
	{:else}
		<header class="discover-head">
			<h1 class="discover-title">{$t(I18nTags.groups.server_title, { domain })}</h1>
		</header>
		<MasonryGrid itemCount={onServer.length}>
			{#each onServer as account (account.id)}
				<div class="masonry-item">
					<GroupTile
						suggestion={accountToGroupSuggestion(account)}
						{account}
						joined
						onview={openGroup}
					/>
				</div>
			{/each}
		</MasonryGrid>
	{/if}
</main>

<style>
	.groups-page {
		padding: 20px 0;
	}

	.discover-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 12px;
		margin-bottom: 4px;
	}
	.discover-title {
		margin: 0;
		font-size: 22px;
		font-weight: 300;
		color: var(--text);
	}

	.status-hint {
		color: var(--secondary-text);
	}
	.section-sub {
		margin: 0 0 12px;
		font-size: 13px;
	}
</style>
