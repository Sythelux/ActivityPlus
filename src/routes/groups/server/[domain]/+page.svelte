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
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import GroupTile from '$lib/components/GroupTile.svelte';

	/**
	 * The groups you have joined on one server. The tabbar carries a
	 * tab per server rather than per group: a Pleroma instance hosts many groups
	 * at `/c/<name>`, so the domain is the useful granularity and the individual
	 * groups are all listed here.
	 *
	 * A local grouping over the same store My groups reads: this route fires no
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

<div class="page-frame page-frame--lake">
	{#if !isAuthenticated}
		<EmptyState tone="signedOut" title={$t(I18nTags.groups.sign_in)} />
	{:else}
		<!-- The active tab names only the domain, so one description names the
		     page, rendered once for every state instead of per branch. -->
		<PageHeader description={$t(I18nTags.pageCopy.groups_server_sub, { domain })} />
		{#if loading && $groups.length === 0}
			<EmptyState tone="loading" title={$t(I18nTags.groups.mine_loading)} />
		{:else if onServer.length === 0}
			<EmptyState
				icon="dns"
				title={$t(I18nTags.groups.server_empty, { domain })}
				description={$t(I18nTags.pageCopy.empty_group_server_hint)}
				actionLabel={$t(I18nTags.groups.back_to_groups)}
				actionHref="/groups"
			/>
		{:else}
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
	{/if}
</div>
