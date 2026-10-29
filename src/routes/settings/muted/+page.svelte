<script lang="ts">
	import type { Entity } from 'megalodon';
	import { getAccount } from '$lib/api';
	import { getSettingsPage } from '$lib/settings/settingsPage.svelte';
	import { settings } from '$lib/stores/settings';
	import { sanitizeHtml } from '$lib/sanitize';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * Muted accounts and posts (issue #107): the management view the Lists,
	 * tags and filters category links to. Mutes are stored in this browser,
	 * so both lists are local and every entry can be unmuted (with Undo).
	 */
	const page = getSettingsPage();

	const mutedUserIds = $derived($settings.mutedUserIds);
	const mutedStatusIds = $derived($settings.mutedStatusIds);

	// Resolve muted user ids to accounts (avatar + name) for a friendlier list.
	let accounts = $state<Record<string, Entity.Account | null>>({});

	$effect(() => {
		const ids = mutedUserIds;
		if (ids.length === 0) {
			accounts = {};
			return;
		}
		let cancelled = false;
		Promise.all(
			ids.map(async (id) => {
				try {
					return { id, account: await getAccount(id) };
				} catch {
					return { id, account: null };
				}
			})
		).then((results) => {
			if (cancelled) return;
			accounts = Object.fromEntries(results.map((r) => [r.id, r.account]));
		});
		return () => {
			cancelled = true;
		};
	});

	function unmuteUser(id: string): void {
		settings.unmuteUser(id);
		page.notify(() => settings.muteUser(id));
	}

	function unmuteStatus(id: string): void {
		settings.unmuteStatus(id);
		page.notify(() => settings.muteStatus(id));
	}
</script>

<header class="pane-header">
	<a class="back" href="/settings/lists">
		<span class="material-symbols-outlined" aria-hidden="true">arrow_back</span>
		{$t(I18nTags.settings.back)}
	</a>
	<h2 class="pane-title">{$t(I18nTags.settings.muted_manage)}</h2>
	<p class="pane-sub">{$t(I18nTags.settings.muted_sub)}</p>
</header>

<section class="muted-block" aria-labelledby="muted-users">
	<h3 class="muted-heading" id="muted-users">{$t(I18nTags.settings.muted_users)}</h3>
	{#if mutedUserIds.length === 0}
		<p class="footnote">{$t(I18nTags.settings.no_muted_users)}</p>
	{:else}
		<ul class="muted-list">
			{#each mutedUserIds as id (id)}
				{@const muted = accounts[id] ?? null}
				<li class="muted-row">
					{#if muted}
						<img class="muted-avatar" src={muted.avatar} alt="" />
						<span class="muted-name">{@html sanitizeHtml(muted.display_name || muted.username)}</span>
						<span class="muted-handle">@{muted.acct}</span>
					{:else}
						<span class="muted-id">{$t(I18nTags.settings.user_id_label, { id })}</span>
					{/if}
					<button type="button" class="secondary-action compact" onclick={() => unmuteUser(id)}>
						{$t(I18nTags.settings.unmute)}
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<section class="muted-block" aria-labelledby="muted-posts">
	<h3 class="muted-heading" id="muted-posts">{$t(I18nTags.settings.muted_posts)}</h3>
	{#if mutedStatusIds.length === 0}
		<p class="footnote">{$t(I18nTags.settings.no_muted_posts)}</p>
	{:else}
		<ul class="muted-list">
			{#each mutedStatusIds as id (id)}
				<li class="muted-row">
					<span class="muted-id">{$t(I18nTags.settings.post_id_label, { id })}</span>
					<button type="button" class="secondary-action compact" onclick={() => unmuteStatus(id)}>
						{$t(I18nTags.settings.unmute)}
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.pane-header {
		padding-top: 8px;
	}
	.pane-title {
		margin: 0;
		font-size: 18px;
		font-weight: 700;
		color: var(--text);
	}
	.pane-sub {
		margin: 4px 0 8px;
		font-size: 13px;
		line-height: 1.25rem;
		color: var(--secondary-text);
	}
	.back {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		margin-bottom: 8px;
		font-size: 13px;
		font-weight: 600;
		color: var(--secondary);
		text-decoration: none;
	}
	.back .material-symbols-outlined {
		font-size: 18px;
	}
	.back:hover {
		text-decoration: underline;
	}
	@media (min-width: 900px) {
		.back {
			display: none;
		}
	}
	.muted-block {
		padding: 12px 0;
		border-top: 1px solid color-mix(in srgb, var(--border-color) 60%, transparent);
	}
	.muted-heading {
		margin: 0 0 6px;
		font-size: 14px;
		font-weight: 600;
		color: var(--text);
	}
	.muted-list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.muted-row {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 0;
		border-top: 1px solid color-mix(in srgb, var(--border-color) 50%, transparent);
	}
	.muted-row:first-child {
		border-top: none;
	}
	.muted-avatar {
		width: 32px;
		height: 32px;
		border-radius: 50%;
		flex-shrink: 0;
	}
	.muted-name {
		font-size: 14px;
		font-weight: 600;
		color: var(--text);
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.muted-handle {
		font-size: 13px;
		color: var(--secondary-text);
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		flex: 1;
	}
	.muted-id {
		font-size: 14px;
		color: var(--text);
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.compact {
		padding: 4px 14px;
		font-size: 13px;
		flex-shrink: 0;
	}
	.footnote {
		margin: 4px 0 0;
		font-size: 13px;
		color: var(--secondary-text);
	}
</style>
