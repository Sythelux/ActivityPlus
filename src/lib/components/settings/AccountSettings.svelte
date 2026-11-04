<script lang="ts">
	import { auth } from '$lib/stores/auth';
	import { sanitizeHtml } from '$lib/sanitize';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { getSettingsPage } from '$lib/settings/settingsPage.svelte';
	import SettingsGroup from './SettingsGroup.svelte';

	/**
	 * Account: who you are signed in as, and links to your server's account
	 * pages. Three tiles, one per row, the way the approved mock lays the sparse
	 * category out.
	 */
	const page = getSettingsPage();

	const me = $derived(page.account ?? $auth.currentUserAccount);
	const server = $derived(($auth.mastodonServerUri || '').replace(/\/$/, ''));
	const serverHost = $derived.by(() => {
		try {
			return new URL(server).host;
		} catch {
			return server;
		}
	});
	// Mastodon's own pages; other servers redirect or show their equivalent.
	const profileUrl = $derived(`${server}/settings/profile`);
	const accountUrl = $derived(`${server}/auth/edit`);
</script>

<SettingsGroup
	groupId="account.identity"
	rowId="account.identity"
	sub={$t(I18nTags.settings.account_server, { server: serverHost })}
>
	{#if me}
		<div class="identity">
			<img class="avatar" src={me.avatar} alt="" />
			<div class="identity-text">
				<span class="name">{@html sanitizeHtml(me.display_name || me.username)}</span>
				<span class="handle">@{me.acct}</span>
			</div>
			<a class="secondary-action view-profile" href={`/accounts/${encodeURIComponent(me.acct)}`}>
				{$t(I18nTags.settings.account_view_profile)}
			</a>
		</div>
	{/if}
</SettingsGroup>

<SettingsGroup groupId="account.profile" rowId="account.profile">
	<a
		class="secondary-action"
		href={profileUrl}
		target="_blank"
		rel="noopener noreferrer"
		aria-label={`${$t(I18nTags.settings.account_edit_profile)}: ${$t(I18nTags.settings.open_on_server)}`}
	>
		{$t(I18nTags.settings.open_on_server)}
		<span class="material-symbols-outlined external" aria-hidden="true">open_in_new</span>
	</a>
</SettingsGroup>

<SettingsGroup groupId="account.link" rowId="account.link">
	<a
		class="secondary-action"
		href={accountUrl}
		target="_blank"
		rel="noopener noreferrer"
		aria-label={`${$t(I18nTags.settings.account_link)}: ${$t(I18nTags.settings.open_on_server)}`}
	>
		{$t(I18nTags.settings.open_on_server)}
		<span class="material-symbols-outlined external" aria-hidden="true">open_in_new</span>
	</a>
</SettingsGroup>

<style>
	.identity {
		display: flex;
		align-items: center;
		gap: 12px;
		padding-top: 10px;
	}
	.avatar {
		width: 48px;
		height: 48px;
		border-radius: 50%;
		flex-shrink: 0;
	}
	.identity-text {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
	}
	.name {
		font-size: var(--type-section-size);
		line-height: var(--type-section-leading);
		font-weight: 700;
		color: var(--text);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.handle {
		font-size: var(--type-body-size);
		line-height: var(--type-body-leading);
		color: var(--secondary-text);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.view-profile {
		flex-shrink: 0;
	}
	a.secondary-action {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		margin-top: 10px;
		text-decoration: none;
	}
	.external {
		font-size: var(--icon-inline);
	}
	@media (max-width: 600px) {
		.identity {
			flex-wrap: wrap;
		}
	}
</style>
