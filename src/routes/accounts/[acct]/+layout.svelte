<script lang="ts">
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import {
		getAccountByAcct,
		getRelationship,
		followAccount,
		unfollowAccount,
		getFollowing,
		getFollowers
	} from '$lib/api';
	import { sanitizeHtml } from '$lib/sanitize';
	import { forgetGroup } from '$lib/stores/groups';
	import ListPicker from '$lib/components/ListPicker.svelte';
	import Notice from '$lib/components/Notice.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import PhotoPickerDialog from '$lib/components/PhotoPickerDialog.svelte';
	import { t, translateCurrent } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { setProfileState } from '$lib/profile/context';

	/**
	 * Profile shell for `/accounts/[acct]`.
	 *
	 * The 2013 profile moved its tabs into the grey sub bar (our `Menubar`,
	 * wired in the root layout) and put one large cover photo at the top with
	 * the avatar/name overlaid. This layout owns the cover, fetches the account
	 * once, and shares it with the tab routes (Posts · About · Photos · Videos)
	 * through the profile context. Scrolling past the cover collapses it into a
	 * thin sticky strip under the Menubar.
	 *
	 * The owner can change the avatar (hover the avatar) and the cover; both
	 * open the shared `PhotoPickerDialog` and update the account in place.
	 *
	 * Titles belong to the tab pages, not here: a title tag in a
	 * layout `svelte:head` is appended, not replaced, so a second one would
	 * leave two title elements and the layout's would win the browser tab.
	 */
	let { children } = $props();

	const acct = $derived((page.params.acct ?? '').replace(/^@/, ''));
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let account = $state<Entity.Account | null>(null);
	let relationship = $state<Entity.Relationship | null>(null);
	let following = $state<Entity.Account[]>([]);
	let followers = $state<Entity.Account[]>([]);
	let peopleLoading = $state(false);
	let peopleLoaded = false;
	let loading = $state(false);
	let error = $state<string | null>(null);
	let followBusy = $state(false);
	let followError = $state<string | null>(null);

	const isCurrentUser = $derived(
		Boolean(account && $auth.currentUserAccount && account.id === $auth.currentUserAccount.id)
	);
	// Local-only mute ("hide from my feeds") state; server-side muting is a follow-up.
	const isMuted = $derived(Boolean(account && $settings.mutedUserIds.includes(account.id)));
	const displayName = $derived(account ? sanitizeHtml(account.display_name || account.username) : '');
	const statsLabel = $derived(
		account
			? `${formatNumber(account.following_count)} ${$t(I18nTags.profile.following_label)} · ${formatNumber(account.followers_count)} ${$t(I18nTags.profile.followers_label)}`
			: ''
	);

	function formatNumber(n: number): string {
		if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
		if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
		return n.toString();
	}
	const followButtonLabel = $derived(
		followBusy
			? '…'
			: relationship?.following
				? $t(I18nTags.profile.following)
				: $t(I18nTags.profile.follow)
	);

	// The relationship and people subsets are best-effort on top of the account
	// itself: a hidden followers list (403 on many remote servers) must not take
	// the page down.
	$effect(() => {
		if (!browser || !isAuthenticated || !acct) return;

		let cancelled = false;
		loading = true;
		error = null;
		account = null;
		relationship = null;
		following = [];
		followers = [];
		peopleLoaded = false;

		(async () => {
			try {
				const acc = await getAccountByAcct(acct);
				if (cancelled) return;
				account = acc;
				const rel =
					acc.id !== $auth.currentUserAccount?.id
						? await getRelationship(acc.id).catch(() => null)
						: null;
				if (cancelled) return;
				relationship = rel;
			} catch (err: unknown) {
				if (cancelled) return;
				error =
					err instanceof Error
						? err.message
						: translateCurrent(I18nTags.profile.failed_to_load, { acct });
			} finally {
				if (!cancelled) loading = false;
			}
		})();

		return () => {
			cancelled = true;
		};
	});

	// People subsets are loaded lazily (sidebar / About) and capped to what is
	// rendered, so browsing Posts costs no extra requests.
	function ensurePeople(): void {
		if (peopleLoaded || !account) return;
		peopleLoaded = true;
		peopleLoading = true;
		const id = account.id;
		Promise.all([
			getFollowing(id, 12).catch(() => [] as Entity.Account[]),
			getFollowers(id, 12).catch(() => [] as Entity.Account[])
		])
			.then(([nextFollowing, nextFollowers]) => {
				// Ignore a late response if the account changed meanwhile.
				if (account?.id !== id) return;
				following = nextFollowing;
				followers = nextFollowers;
			})
			.finally(() => {
				peopleLoading = false;
			});
	}

	async function toggleFollow(): Promise<void> {
		if (!account || followBusy) return;
		followBusy = true;
		followError = null;
		try {
			const next = relationship?.following
				? await unfollowAccount(account.id)
				: await followAccount(account.id);
			relationship = next;
			// Leaving a Group actor must also drop it from My groups (and its
			// persisted registry), otherwise the tab comes back on reload.
			if (!next.following) forgetGroup(account.id);
		} catch (err: unknown) {
			followError =
				err instanceof Error
					? err.message
					: translateCurrent(I18nTags.profile.could_not_update_follow);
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

	// --- Owner photo picker -------------------------------------------------
	let pickerOpen = $state(false);
	let pickerMode = $state<'avatar' | 'cover'>('avatar');
	let saved = $state(false);
	let savedTimer: ReturnType<typeof setTimeout> | undefined;

	function openPhotoPicker(mode: 'avatar' | 'cover'): void {
		pickerMode = mode;
		pickerOpen = true;
	}

	function onPhotoSaved(updated: Entity.Account): void {
		account = updated;
		if (updated.id === $auth.currentUserAccount?.id) {
			auth.setCurrentUserAccount(updated);
		}
		saved = true;
		clearTimeout(savedTimer);
		savedTimer = setTimeout(() => (saved = false), 4000);
	}

	$effect(() => {
		return () => clearTimeout(savedTimer);
	});

	// Getters over the reactive state keep the shared object stable while its
	// values stay live for the tab routes.
	setProfileState({
		get account() {
			return account;
		},
		get relationship() {
			return relationship;
		},
		get isCurrentUser() {
			return isCurrentUser;
		},
		get loading() {
			return loading;
		},
		get error() {
			return error;
		},
		get following() {
			return following;
		},
		get followers() {
			return followers;
		},
		get peopleLoading() {
			return peopleLoading;
		},
		get isMuted() {
			return isMuted;
		},
		get followBusy() {
			return followBusy;
		},
		get followError() {
			return followError;
		},
		toggleFollow,
		toggleMute,
		ensurePeople,
		openPhotoPicker
	});

	// Collapsing cover: once the cover scrolls under the Topbar + Menubar
	// (112px), swap it for the thin sticky strip.
	let coverEl = $state<HTMLElement | null>(null);
	let coverCollapsed = $state(false);
	$effect(() => {
		if (!browser || !coverEl) return;
		const observer = new IntersectionObserver(
			([entry]) => {
				coverCollapsed = !entry.isIntersecting;
			},
			{ rootMargin: '-112px 0px 0px 0px', threshold: 0 }
		);
		observer.observe(coverEl);
		return () => observer.disconnect();
	});
</script>

<div class="page-frame page-frame--lake page-frame--flush profile">
	{#if !isAuthenticated}
		<EmptyState tone="signedOut" title={$t(I18nTags.profile.sign_in)} />
	{:else if loading}
		<EmptyState tone="loading" title={$t(I18nTags.profile.loading, { acct })} />
	{:else if error}
		<EmptyState tone="error" title={$t(I18nTags.common.error)} description={error} />
	{:else if account}
		<header class="profile-cover" bind:this={coverEl}>
			{#if account.header}
				<div class="cover-image" style:background-image="url({account.header})"></div>
			{/if}
			<div class="cover-gradient"></div>

			<div class="cover-content">
				{#if isCurrentUser}
					<button
						class="cover-avatar-btn"
						type="button"
						title={$t(I18nTags.profile.change_profile_photo)}
						aria-label={$t(I18nTags.profile.change_profile_photo)}
						onclick={() => openPhotoPicker('avatar')}
					>
						<img class="cover-avatar" src={account.avatar} alt={account.username} />
						<span class="avatar-overlay">
							<span class="material-symbols-outlined">photo_camera</span>
							<span class="avatar-label">{$t(I18nTags.profile.change_profile_photo)}</span>
						</span>
					</button>
				{:else}
					<img class="cover-avatar" src={account.avatar} alt={account.username} />
				{/if}
				<div class="cover-meta">
					<h1 class="cover-name">{@html displayName}</h1>
					<div class="cover-sub">
						<span class="cover-handle">@{account.acct}</span>
						{#if account.bot}<span class="badge">bot</span>{/if}
					</div>
					<span class="cover-stats">{statsLabel}</span>
				</div>

				<div class="cover-actions">
					{#if isCurrentUser}
						<button class="cover-btn ghost" type="button" onclick={() => openPhotoPicker('cover')}>
							{$t(I18nTags.profile.change_cover)}
						</button>
					{:else}
						<button
							class="cover-btn primary-theme-bg-color"
							type="button"
							onclick={toggleFollow}
							disabled={followBusy}
						>
							{followButtonLabel}
						</button>
						<div class="cover-picker">
							<ListPicker {account} bind:relationship />
						</div>
						<button
							class="cover-btn ghost"
							type="button"
							aria-pressed={isMuted}
							onclick={toggleMute}
						>
							{isMuted
								? $t(I18nTags.profile.unhide_from_feeds)
								: $t(I18nTags.profile.hide_from_feeds)}
						</button>
					{/if}
				</div>
			</div>

			{#if followError}
				<span class="cover-follow-error">{followError}</span>
			{/if}
		</header>

		<div class="collapsed-strip" class:visible={coverCollapsed}>
			<div class="strip-inner">
				<img class="strip-avatar" src={account.avatar} alt="" />
				<div class="strip-meta">
					<span class="strip-name">{@html displayName}</span>
					<span class="strip-stats">{statsLabel}</span>
				</div>
				<div class="strip-actions">
					{#if isCurrentUser}
						<button class="strip-btn primary-theme-bg-color" type="button" onclick={() => openPhotoPicker('cover')}>
							{$t(I18nTags.profile.change_cover)}
						</button>
					{:else}
						<button
							class="strip-btn primary-theme-bg-color"
							type="button"
							onclick={toggleFollow}
							disabled={followBusy}
						>
							{followButtonLabel}
						</button>
					{/if}
				</div>
			</div>
		</div>

		{@render children()}
	{/if}
</div>

{#if saved}
	<Notice tone="success" placement="floating">
		{$t(I18nTags.profile.profile_saved)}
	</Notice>
{/if}

<PhotoPickerDialog
	mode={pickerMode}
	open={pickerOpen}
	onclose={() => (pickerOpen = false)}
	onsaved={onPhotoSaved}
/>

<style>
	.profile {
		padding-bottom: 24px;
	}

	/* --- Cover ------------------------------------------------------------ */
	.profile-cover {
		position: relative;
		height: clamp(220px, 30vw, 380px);
		border-radius: 2px;
		overflow: hidden;
		background: linear-gradient(135deg, #455a64, #263238);
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
	}
	.cover-image {
		position: absolute;
		inset: 0;
		background-size: cover;
		background-position: center;
	}
	.cover-gradient {
		position: absolute;
		inset: 0;
		background: linear-gradient(
			to bottom,
			rgba(0, 0, 0, 0) 40%,
			rgba(0, 0, 0, 0.55) 100%
		);
	}
	.cover-content {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		display: flex;
		align-items: flex-end;
		gap: 16px;
		padding: 20px 24px;
	}
	.cover-avatar-btn {
		position: relative;
		flex-shrink: 0;
		border: none;
		padding: 0;
		background: none;
		cursor: pointer;
		border-radius: 50%;
	}
	.cover-avatar {
		width: 112px;
		height: 112px;
		border-radius: 50%;
		border: 4px solid #fff;
		object-fit: cover;
		display: block;
		background: var(--card-bg);
	}
	.avatar-overlay {
		position: absolute;
		inset: 4px;
		border-radius: 50%;
		background: rgba(0, 0, 0, 0.45);
		color: #fff;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		opacity: 0;
		transition: opacity var(--motion-fast) var(--ease-out);
		text-align: center;
		padding: 8px;
	}
	.avatar-overlay .material-symbols-outlined {
		font-size: var(--icon-standard);
	}
	.avatar-label {
		font-size: var(--type-meta-size);
		font-weight: 400;
		line-height: var(--type-meta-leading);
	}
	.cover-avatar-btn:hover .avatar-overlay,
	.cover-avatar-btn:focus-visible .avatar-overlay {
		opacity: 1;
	}
	.cover-meta {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
		flex: 1;
		text-shadow: 0 1px 3px rgba(0, 0, 0, 0.5);
	}
	.cover-name {
		margin: 0;
		font-size: var(--type-display-size);
		font-weight: 400;
		line-height: var(--type-display-leading);
		color: #fff;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.cover-sub {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.cover-handle,
	.cover-stats {
		font-size: var(--type-body-size);
		color: rgba(255, 255, 255, 0.85);
	}
	.badge {
		font-size: var(--type-meta-size);
		color: var(--alternate-text);
		background: var(--primary);
		border-radius: 4px;
		padding: 2px 6px;
		text-shadow: none;
	}
	.cover-actions {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-shrink: 0;
	}
	.cover-picker {
		text-shadow: none;
	}
	.cover-btn {
		border: none;
		border-radius: 4px;
		padding: 8px 18px;
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		font-weight: 600;
		cursor: pointer;
	}
	.cover-btn.primary-theme-bg-color {
		color: var(--alternate-text);
	}
	.cover-btn.ghost {
		background: rgba(255, 255, 255, 0.18);
		color: #fff;
	}
	.cover-btn:disabled {
		opacity: 0.6;
		cursor: default;
	}
	.cover-follow-error {
		position: absolute;
		right: 24px;
		top: 16px;
		font-size: var(--type-small-size);
		color: #fff;
		background: rgba(217, 48, 37, 0.9);
		padding: 4px 8px;
		border-radius: 4px;
	}

	/* --- Collapsing strip (theme-aware dark/light bar) -------------------- */
	.collapsed-strip {
		position: fixed;
		/* Directly under the two bars, from the same tokens the shell sums. */
		top: calc(var(--topbar-height) + var(--menubar-height));
		left: 0;
		right: 0;
		height: 48px;
		z-index: 35;
		background: color-mix(in srgb, var(--text) 85%, var(--background));
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
		transform: translateY(-120%);
		opacity: 0;
		pointer-events: none;
		transition:
			transform var(--motion-fast) var(--ease-out),
			opacity var(--motion-fast) var(--ease-out);
	}
	.collapsed-strip.visible {
		transform: translateY(0);
		opacity: 1;
		pointer-events: auto;
	}
	.strip-inner {
		max-width: var(--content-max-width);
		height: 100%;
		margin: 0 auto;
		padding: 0 20px;
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.strip-avatar {
		width: 32px;
		height: 32px;
		border-radius: 50%;
		object-fit: cover;
		flex-shrink: 0;
	}
	.strip-meta {
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: 1.4;
	}
	.strip-name {
		font-size: var(--type-button-size);
		font-weight: 600;
		color: var(--background);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.strip-stats {
		font-size: var(--type-small-size);
		color: color-mix(in srgb, var(--background) 75%, transparent);
	}
	.strip-actions {
		margin-left: auto;
	}
	.strip-btn {
		border: none;
		border-radius: 4px;
		padding: 6px 14px;
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		font-weight: 600;
		cursor: pointer;
	}
	.strip-btn.primary-theme-bg-color {
		color: var(--alternate-text);
	}
	.strip-btn:disabled {
		opacity: 0.6;
		cursor: default;
	}

	@media (prefers-reduced-motion: reduce) {
		.collapsed-strip {
			transition: none;
		}
	}
	@media (max-width: 600px) {
		.cover-avatar {
			width: 72px;
			height: 72px;
		}
		.cover-name {
			font-size: var(--type-title-size);
		}
		.cover-content {
			padding: 12px 14px;
			gap: 10px;
		}
		.cover-actions {
			flex-direction: column;
			align-items: flex-end;
		}
	}
</style>
