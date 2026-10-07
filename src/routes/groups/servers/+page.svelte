<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { groups, loadGroups } from '$lib/stores/groups';
	import { groupServersOf, homeServerHost } from '$lib/api/groups';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * Every server the user has groups on, the overflow target of the `/groups*`
	 * tabbar (issue #61). The bar caps the per-server tabs so the row never runs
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

<main class="servers-page">
	{#if !isAuthenticated}
		<p class="status-hint">{$t(I18nTags.groups.sign_in)}</p>
	{:else if loading && $groups.length === 0}
		<p class="section-sub secondary-read-text-color">{$t(I18nTags.groups.mine_loading)}</p>
	{:else}
		<!-- Reached from a tab labelled only "More", so it names itself. -->
		<header class="discover-head">
			<h1 class="discover-title">{$t(I18nTags.groups.servers_head)}</h1>
		</header>
		{#if servers.length === 0}
			<p class="section-sub secondary-read-text-color">{$t(I18nTags.groups.mine_empty)}</p>
			<p class="section-sub">
				<a class="back-link secondary-read-text-color" href="/groups/suggested">
					{$t(I18nTags.groups.mine_browse_suggested)}
				</a>
			</p>
		{:else}
			<ul class="server-list">
				{#each servers as server (server.domain)}
					<li class="server-item">
						<a
							class="server-link"
							href={`/groups/server/${encodeURIComponent(server.domain)}`}
						>
							<span class="server-globe material-icons" aria-hidden="true">public</span>
							<span class="server-name">{$t(I18nTags.groups.server_title, { domain: server.domain })}</span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	{/if}
</main>

<style>
	.servers-page {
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

	.server-list {
		list-style: none;
		margin: 12px 0 0;
		padding: 0;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		background: #fff;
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
		font-size: 14px;
		text-decoration: none;
	}
	.server-link:hover {
		background: color-mix(in srgb, var(--text) 6%, transparent);
		text-decoration: none;
	}
	.server-globe {
		font-size: 18px;
		color: var(--secondary-text);
	}
	.server-name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
