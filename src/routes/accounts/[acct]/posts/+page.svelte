<script lang="ts">
	import { browser } from '$app/environment';
	import type { Entity } from 'megalodon';
	import { getAccountStatuses } from '$lib/api';
	import StatusCard from '$lib/components/StatusCard.svelte';
	import ProfileSidebar from '$lib/components/ProfileSidebar.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { t, translateCurrent } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { getProfileState } from '$lib/profile/context';
	import { profileTabTitle } from '$lib/profile/head';
	import { composerTrigger } from '$lib/stores/composerTrigger';
	import { sharedPost } from '$lib/stores/sharedPost';

	/**
	 * Profile → Posts tab (`/accounts/<acct>/posts`; About is the default). Two columns: the person's posts on the
	 * left (with a composer for the owner), and the followers/following sidebar on the right.
	 *
	 * The owner's composer is the shell's sharebox, the same one the Topbar
	 * Share opens: this page only asks `composerTrigger` to open
	 * it. A published post arrives back through `sharedPost`, filtered by the
	 * viewed account, which refetches this feed.
	 */
	const profile = getProfileState();

	let statuses = $state<Entity.Status[]>([]);
	let loading = $state(false);
	let error = $state<string | null>(null);

	// A post published by the shell's sharebox (the shared composer this page's
	// card opens) bumps this token, and the fetch below refetches on it. Only a
	// post authored by the profile being viewed counts; anyone else's share must
	// not reload this feed.
	const publishedToken = $derived.by(() => {
		const posted = $sharedPost;
		const acc = profile.account;
		if (!posted || !acc) return 0;
		const author = (posted.status.reblog ?? posted.status).account;
		return author?.id === acc.id ? posted.token : 0;
	});

	$effect(() => {
		const acc = profile.account;
		if (!browser || !acc) return;
		void publishedToken;

		let cancelled = false;
		loading = true;
		error = null;

		getAccountStatuses(acc.id)
			.then((list) => {
				if (!cancelled) statuses = list;
			})
			.catch((err: unknown) => {
				if (!cancelled) {
					error =
						err instanceof Error
							? err.message
							: translateCurrent(I18nTags.profile.failed_to_load_posts);
				}
			})
			.finally(() => {
				if (!cancelled) loading = false;
			});

		return () => {
			cancelled = true;
		};
	});
</script>

<svelte:head>
	<title>{profileTabTitle(profile.account?.display_name || profile.account?.username, $t(I18nTags.profile.posts))}</title>
</svelte:head>

<div class="profile-posts">
	<div class="posts-column">
		{#if profile.isCurrentUser}
			<button
				class="composer-card card-surface card-surface--interactive"
				type="button"
				onclick={() => composerTrigger.set('topbar-share')}
			>
				<span class="material-symbols-outlined composer-icon">edit</span>
				<span class="composer-hint">{$t(I18nTags.statusCard.post_new_status_placeholder)}</span>
			</button>
		{/if}

		{#if loading}
			<EmptyState tone="loading" title={$t(I18nTags.profile.loading, { acct: profile.account?.acct ?? '' })} />
		{:else if error}
			<EmptyState tone="error" title={$t(I18nTags.common.error)} description={error} />
		{:else if statuses.length === 0}
			<EmptyState
				icon="forum"
				title={$t(I18nTags.profile.no_posts)}
				description={$t(I18nTags.pageCopy.empty_account_posts_hint)}
			/>
		{:else}
			<div class="feed">
				{#each statuses as status (status.id)}
					<StatusCard {status} />
				{/each}
			</div>
		{/if}
	</div>

	<ProfileSidebar />
</div>

<style>
	.profile-posts {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 300px;
		gap: 24px;
		align-items: start;
		margin-top: 20px;
	}
	.posts-column {
		min-width: 0;
	}
	/* The compose trigger is a card you click: `.card-surface` owns the chrome
	   and the hover lift. */
	.composer-card {
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		padding: 14px 16px;
		margin-bottom: 16px;
		cursor: pointer;
		font-family: var(--font-family);
		text-align: left;
	}
	.composer-icon {
		font-size: var(--icon-nav);
		color: var(--secondary-text);
	}
	.composer-hint {
		font-size: var(--type-small-size);
		color: var(--track);
	}
	.feed {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	@media (max-width: 860px) {
		.profile-posts {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
