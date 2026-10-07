<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import {
		getAccountByAcct,
		getAccountStatuses,
		getRelationship,
		followAccount,
		unfollowAccount
	} from '$lib/api';
	import { sanitizeHtml } from '$lib/sanitize';
	import { keyoxideProfileUrl } from '$lib/api/identity';
	import StatusCard from '$lib/components/StatusCard.svelte';
	import ListPicker from '$lib/components/ListPicker.svelte';
	import { t, translateCurrent } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	const acct = $derived((page.params.acct ?? '').replace(/^@/, ''));
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let account = $state<Entity.Account | null>(null);
	let statuses = $state<Entity.Status[]>([]);
	let relationship = $state<Entity.Relationship | null>(null);
	let loading = $state(false);
	let error = $state<string | null>(null);
	let followBusy = $state(false);
	let followError = $state<string | null>(null);

	const isCurrentUser = $derived(
		Boolean(account && $auth.currentUserAccount && account.id === $auth.currentUserAccount.id)
	);
	// Local-only mute state (see the Settings page). Server-side muting through
	// the Mastodon API is a follow-up.
	const isMuted = $derived(Boolean(account && $settings.mutedUserIds.includes(account.id)));
	const displayName = $derived(account ? sanitizeHtml(account.display_name || account.username) : '');
	const note = $derived(account ? sanitizeHtml(account.note) : '');
	// Only when a Keyoxide instance is set in Settings and the profile links one.
	const keyoxideUrl = $derived(
		account ? keyoxideProfileUrl($settings.identityProviders, account.fields) : null
	);

	$effect(() => {
		if (!browser || !isAuthenticated || !acct) return;

		let cancelled = false;
		loading = true;
		error = null;
		account = null;
		statuses = [];
		relationship = null;

		(async () => {
			try {
				const acc = await getAccountByAcct(acct);
				if (cancelled) return;
				account = acc;

				const [posts, rel] = await Promise.all([
					getAccountStatuses(acc.id),
					acc.id !== $auth.currentUserAccount?.id
						? getRelationship(acc.id).catch(() => null)
						: Promise.resolve(null)
				]);
				if (cancelled) return;
				statuses = posts;
				relationship = rel;
			} catch (err: unknown) {
				if (cancelled) return;
				error = err instanceof Error ? err.message : translateCurrent(I18nTags.profile.failed_to_load, { acct });
			} finally {
				if (!cancelled) loading = false;
			}
		})();

		return () => {
			cancelled = true;
		};
	});

	function formatNumber(n: number): string {
		if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
		if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
		return n.toString();
	}

	function formatJoinDate(iso: string): string {
		return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(
			new Date(iso)
		);
	}

	async function toggleFollow(): Promise<void> {
		if (!account || followBusy) return;
		followBusy = true;
		followError = null;
		try {
			relationship = relationship?.following
				? await unfollowAccount(account.id)
				: await followAccount(account.id);
		} catch (err: unknown) {
			followError = err instanceof Error ? err.message : translateCurrent(I18nTags.profile.could_not_update_follow);
		} finally {
			followBusy = false;
		}
	}

	function toggleMute(): void {
		if (!account) return;
		if (isMuted) {
			settings.unmuteUser(account.id);
		} else {
			settings.muteUser(account.id);
		}
	}
</script>

<svelte:head>
	<title>{account ? `${account.display_name || account.username}, ${APP_NAME}` : `${$t(I18nTags.drawer.profile)}, ${APP_NAME}`}</title>
</svelte:head>

<main class="profile">
	{#if !isAuthenticated}
		<div class="status-hint">{$t(I18nTags.profile.sign_in)}</div>
	{:else if loading}
		<p class="status-hint">{$t(I18nTags.profile.loading, { acct })}</p>
	{:else if error}
		<p class="status-hint error">{error}</p>
	{:else if account}
		<div class="profile-header dialog-theme-bg-color">
			{#if account.header}
				<div class="profile-cover" style:background-image="url({account.header})"></div>
			{/if}

			<div class="profile-banner-content">
				<div class="profile-avatar-section">
					<img class="profile-avatar" src={account.avatar} alt={account.username} />
				</div>

				<div class="profile-name-row">
					<div class="profile-name-info">
						<span class="profile-display-name">{@html displayName}</span>
						{#if account.bot}<span class="badge">bot</span>{/if}
					</div>
					<div class="profile-handle">@{account.acct}</div>
					<div class="profile-stats">
						<span class="profile-stat"><strong>{formatNumber(account.statuses_count)}</strong> {$t(I18nTags.profile.posts_label)}</span>
						<span class="stat-separator">·</span>
						<span class="profile-stat"><strong>{formatNumber(account.following_count)}</strong> {$t(I18nTags.profile.following_label)}</span>
						<span class="stat-separator">·</span>
						<span class="profile-stat"><strong>{formatNumber(account.followers_count)}</strong> {$t(I18nTags.profile.followers_label)}</span>
					</div>
				</div>

				<div class="profile-actions">
					{#if !isCurrentUser}
						<button
							class="follow-btn primary-theme-bg-color"
							onclick={toggleFollow}
							disabled={followBusy}
						>
							{followBusy ? '…' : relationship?.following ? $t(I18nTags.profile.following) : $t(I18nTags.profile.follow)}
						</button>
						<!-- "Add" → lists (docs/Animations.md → "Circle picker") -->
						<ListPicker {account} bind:relationship />
						<button class="mute-btn" onclick={toggleMute} aria-pressed={isMuted}>
							{isMuted ? $t(I18nTags.profile.unmute) : $t(I18nTags.profile.mute)}
						</button>
						{#if followError}
							<span class="follow-error">{followError}</span>
						{/if}
					{/if}
				</div>
			</div>

			{#if account.note || (account.fields && account.fields.length > 0) || account.created_at}
				<div class="profile-bio-section">
					{#if account.note}
						<div class="profile-bio">{@html note}</div>
					{/if}
					{#if account.fields && account.fields.length > 0}
						<div class="profile-fields">
							{#each account.fields as field (field.name)}
								<div class="profile-field">
									<span class="profile-field-name">{field.name}</span>
									<span class="profile-field-value">{@html sanitizeHtml(field.value)}</span>
								</div>
							{/each}
						</div>
					{/if}
					{#if keyoxideUrl}
						<a class="profile-keyoxide" href={keyoxideUrl} target="_blank" rel="noopener noreferrer">
							<span class="material-symbols-outlined">verified_user</span>
							{$t(I18nTags.profile.verify_identity)}
						</a>
					{/if}
					{#if account.created_at}
						<div class="profile-joined">{$t(I18nTags.profile.joined)} {formatJoinDate(account.created_at)}</div>
					{/if}
				</div>
			{/if}
		</div>

		<section class="profile-content">
			{#if statuses.length === 0}
				<p class="status-hint">{$t(I18nTags.profile.no_posts)}</p>
			{:else}
				<div class="timeline">
					{#each statuses as status (status.id)}
						<StatusCard {status} />
					{/each}
				</div>
			{/if}
		</section>
	{/if}
</main>

<style>
	/* The global top bar (layout) replaces the old per-page header. */
	.profile {
		max-width: 720px;
		margin: 0 auto;
		padding: 20px;
	}
	.profile-header {
		border: 1px solid var(--border-color, #e0e0e0);
		border-radius: 8px;
		overflow: hidden;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
		margin-bottom: 16px;
	}
	.profile-cover {
		height: 200px;
		background-size: cover;
		background-position: center;
	}
	.profile-banner-content {
		padding: 0 16px 16px;
		margin-top: -48px;
		position: relative;
	}
	.profile-avatar-section {
		display: inline-block;
		background: var(--card-bg);
		border-radius: 50%;
		padding: 4px;
	}
	.profile-avatar {
		width: 96px;
		height: 96px;
		border-radius: 50%;
		border: 4px solid var(--card-bg);
		display: block;
	}
	.profile-name-row {
		margin-top: 8px;
	}
	.profile-name-info {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}
	.profile-display-name {
		font-size: 24px;
		font-weight: 600;
		color: var(--text);
	}
	.badge {
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--alternate-text);
		background: var(--primary);
		border-radius: 4px;
		padding: 2px 6px;
	}
	.profile-handle {
		color: var(--secondary-text);
		font-size: 0.95rem;
	}
	.profile-stats {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px;
		margin-top: 4px;
		font-size: 14px;
		color: var(--secondary-text);
	}
	.profile-stat strong {
		color: var(--text);
		font-weight: 600;
	}
	.stat-separator {
		color: var(--disabled);
	}
	.profile-actions {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 12px;
	}
	.follow-btn {
		border: none;
		border-radius: 4px;
		padding: 8px 20px;
		color: var(--alternate-text);
		font-family: var(--font-family);
		font-size: 14px;
		font-weight: 600;
		cursor: pointer;
	}
	.follow-btn:disabled {
		opacity: 0.6;
		cursor: default;
	}
	.mute-btn {
		border: 1px solid var(--border-color);
		border-radius: 4px;
		background: none;
		padding: 8px 20px;
		color: var(--text);
		font-family: var(--font-family);
		font-size: 14px;
		font-weight: 600;
		cursor: pointer;
	}
	.mute-btn:hover {
		background: color-mix(in srgb, var(--text) 6%, transparent);
	}
	.mute-btn[aria-pressed='true'] {
		color: var(--secondary);
		border-color: color-mix(in srgb, var(--secondary) 40%, var(--border-color));
	}
	.follow-error {
		color: var(--error);
		font-size: 13px;
	}
	.profile-bio-section {
		border-top: 1px solid var(--border-color, #e0e0e0);
		padding: 16px;
	}
	.profile-bio {
		font-size: 14px;
		color: var(--text);
		margin-bottom: 12px;
		line-height: 1.5;
	}
	.profile-bio :global(a) {
		color: var(--secondary);
	}
	.profile-keyoxide {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		margin-top: 8px;
		font-size: 13px;
	}
	.profile-keyoxide .material-symbols-outlined {
		font-size: 18px;
	}
	.profile-fields {
		margin-bottom: 12px;
	}
	.profile-field {
		display: flex;
		margin-bottom: 8px;
		flex-wrap: wrap;
	}
	.profile-field-name {
		font-weight: 600;
		margin-right: 8px;
		color: var(--text);
	}
	.profile-field-value {
		color: var(--secondary-text);
	}
	.profile-field-value :global(a) {
		color: var(--secondary);
	}
	.profile-joined {
		font-size: 13px;
		color: var(--secondary-text);
		margin-top: 8px;
	}
	.profile-content {
		padding: 0;
	}
	.timeline {
		max-width: 640px;
	}
	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}
	@media (max-width: 600px) {
		.profile-cover {
			height: 150px;
		}
		.profile-display-name {
			font-size: 20px;
		}
		.profile-avatar {
			width: 72px;
			height: 72px;
		}
	}
</style>