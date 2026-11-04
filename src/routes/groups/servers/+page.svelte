<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { groups, loadGroups } from '$lib/stores/groups';
	import { groupServersOf, homeServerHost } from '$lib/api/groups';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * Every server the user has groups on: the overflow target of the `/groups*`
	 * tabbar. The bar caps the per-server tabs so the row never runs
	 * off the screen; this page is the uncapped list behind **More**. It exists
	 * partly so that `More` has a href of its own: "My groups" already owns
	 * `/groups`, and `Menubar.svelte` keys its `{#each}` on `tab.href`, so a
	 * `More` pointing at `/groups` would crash the shell outright.
	 */
	const isAuthenticated = $derived(Boolean($auth.accessToken));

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

	const servers = $derived(groupServersOf($groups, homeHost));
</script>

<svelte:head>
	<title>{$t(I18nTags.groups.servers_title)}, {APP_NAME}</title>
</svelte:head>

<div class="page-frame page-frame--lake">
	{#if !isAuthenticated}
		<EmptyState tone="signedOut" title={$t(I18nTags.groups.sign_in)} />
	{:else}
		<!-- Reached from a tab labelled only "More", so the description names the
		     page; it renders once, above every state. -->
		<PageHeader description={$t(I18nTags.pageCopy.groups_servers_sub)} />
		{#if loading && $groups.length === 0}
			<EmptyState tone="loading" title={$t(I18nTags.groups.mine_loading)} />
		{:else if servers.length === 0}
			<EmptyState
				icon="dns"
				title={$t(I18nTags.groups.mine_empty)}
				description={$t(I18nTags.pageCopy.empty_server_hint)}
				actionLabel={$t(I18nTags.groups.mine_browse_suggested)}
				actionHref="/groups/suggested"
			/>
		{:else}
			<ul class="server-list">
				{#each servers as server (server.domain)}
					<li class="server-item">
						<a
							class="server-link"
							href={`/groups/server/${encodeURIComponent(server.domain)}`}
						>
							<span class="server-globe material-symbols-outlined" aria-hidden="true">public</span>
							<span class="server-name">{$t(I18nTags.groups.server_title, { domain: server.domain })}</span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	{/if}
</div>

<style>
	.server-list {
		list-style: none;
		margin: 12px 0 0;
		padding: 0;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		background: var(--dialog-bg);
		overflow: hidden;
	}
	.server-item + .server-item {
		border-top: 1px solid var(--border-color);
	}
	.server-link {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 12px 16px;
		color: var(--text);
		font-size: var(--type-button-size);
		text-decoration: none;
	}
	.server-link:hover {
		background: color-mix(in srgb, var(--text) 6%, transparent);
		text-decoration: none;
	}
	.server-globe {
		font-size: var(--icon-nav);
		color: var(--secondary-text);
	}
	.server-name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
