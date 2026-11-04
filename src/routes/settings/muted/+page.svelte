<script lang="ts">
	import type { Entity } from 'megalodon';
	import {
		getAccounts,
		muteStatus as muteStatusOnServer,
		unmuteStatus as unmuteStatusOnServer
	} from '$lib/api';
	import { getSettingsPage } from '$lib/settings/settingsPage.svelte';
	import { settings } from '$lib/stores/settings';
	import { sanitizeHtml } from '$lib/sanitize';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * Muted accounts and posts. The server
	 * owns mute state, and Mastodon publishes no list of muted posts. So the
	 * posts section renders what this browser muted (recorded when the server
	 * mute call succeeded) and states out loud that anything muted elsewhere is
	 * still muted but unknowable here. Muting a post is always a server call;
	 * the local entry only tracks it.
	 */
	const page = getSettingsPage();

	const mutedUserIds = $derived($settings.mutedUserIds);
	const mutedStatusIds = $derived($settings.mutedStatusIds);

	// Resolve muted user ids to accounts (avatar + name) for a friendlier list.
	// One batched request per 40 ids, not one request per id: a
	// list of muted people is exactly the fan-out that turns a settings visit
	// into a rate-limit event on a small server.
	let accounts = $state<Record<string, Entity.Account | null>>({});

	$effect(() => {
		const ids = mutedUserIds;
		if (ids.length === 0) {
			accounts = {};
			return;
		}
		let cancelled = false;
		getAccounts(ids)
			.then((resolved) => {
				if (cancelled) return;
				const next: Record<string, Entity.Account | null> = {};
				ids.forEach((id, index) => {
					next[id] = resolved[index] ?? null;
				});
				accounts = next;
			})
			.catch(() => {
				if (!cancelled) accounts = {};
			});
		return () => {
			cancelled = true;
		};
	});

	function unmuteUser(id: string): void {
		settings.unmuteUser(id);
		page.notify(() => settings.muteUser(id));
	}

	async function unmutePost(id: string): Promise<void> {
		try {
			await unmuteStatusOnServer(id);
		} catch {
			page.notify(undefined, $t(I18nTags.settings.unmute_failed));
			return;
		}
		settings.unmuteStatus(id);
		page.notify(() => void remutePost(id));
	}

	/** Undo of an unmute: mute on the server again and keep the record. */
	async function remutePost(id: string): Promise<void> {
		try {
			await muteStatusOnServer(id);
			settings.muteStatus(id);
		} catch {
			page.notify(undefined, $t(I18nTags.settings.unmute_failed));
		}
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
	<p class="partial-note">{$t(I18nTags.settings.muted_posts_partial)}</p>
	{#if mutedStatusIds.length === 0}
		<p class="footnote">{$t(I18nTags.settings.no_muted_posts)}</p>
	{:else}
		<ul class="muted-list">
			{#each mutedStatusIds as id (id)}
				<li class="muted-row">
					<span class="muted-id">{$t(I18nTags.settings.post_id_label, { id })}</span>
					<button type="button" class="secondary-action compact" onclick={() => unmutePost(id)}>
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
		font-size: var(--type-section-size);
		font-weight: 700;
		color: var(--text);
	}
	.pane-sub {
		margin: 4px 0 8px;
		font-size: var(--type-small-size);
		line-height: var(--type-small-leading);
		color: var(--secondary-text);
	}
	.back {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		margin-bottom: 8px;
		font-size: var(--type-body-size);
		font-weight: 400;
		color: var(--secondary);
		text-decoration: none;
	}
	.back .material-symbols-outlined {
		font-size: var(--icon-nav);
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
		font-size: var(--type-section-size);
		font-weight: 700;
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
		font-size: var(--type-button-size);
		font-weight: 600;
		color: var(--text);
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.muted-handle {
		font-size: var(--type-small-size);
		color: var(--secondary-text);
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		flex: 1;
	}
	.muted-id {
		font-size: var(--type-button-size);
		color: var(--text);
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.compact {
		padding: 4px 14px;
		font-size: var(--type-body-size);
		flex-shrink: 0;
	}
	.footnote {
		margin: 4px 0 0;
		font-size: var(--type-body-size);
		color: var(--secondary-text);
	}
	.partial-note {
		margin: 0 0 8px;
		font-size: var(--type-small-size);
		line-height: var(--type-small-leading);
		color: var(--secondary-text);
	}
</style>
