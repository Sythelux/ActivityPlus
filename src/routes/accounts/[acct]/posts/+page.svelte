<script lang="ts">
	import { browser } from '$app/environment';
	import type { Entity } from 'megalodon';
	import { getAccountStatuses } from '$lib/api';
	import StatusCard from '$lib/components/StatusCard.svelte';
	import ComposeDialog from '$lib/components/ComposeDialog.svelte';
	import ProfileSidebar from '$lib/components/ProfileSidebar.svelte';
	import { t, translateCurrent } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { getProfileState } from '$lib/profile/context';

	/**
	 * Profile → Posts tab (`/accounts/<acct>/posts`; About is the default, #70). Two columns: the person's posts on the
	 * left (with a composer for the owner), and the followers/following sidebar on the right
	 *: matching docs/research/reference-2013-2013-profile.md.
	 */
	const profile = getProfileState();

	let statuses = $state<Entity.Status[]>([]);
	let loading = $state(false);
	let error = $state<string | null>(null);
	let composeOpen = $state(false);
	// Bumped after a successful post to refetch the account's statuses.
	let reload = $state(0);

	$effect(() => {
		const acc = profile.account;
		if (!browser || !acc) return;
		void reload;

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

	function onPosted(): void {
		composeOpen = false;
		reload += 1;
	}
</script>

<main class="profile-posts">
	<div class="posts-column">
		{#if profile.isCurrentUser}
			<button class="composer-card dialog-theme-bg-color" type="button" onclick={() => (composeOpen = true)}>
				<span class="material-symbols-outlined composer-icon">edit</span>
				<span class="composer-hint">{$t(I18nTags.statusCard.post_new_status_placeholder)}</span>
			</button>
		{/if}

		{#if loading}
			<p class="status-hint">{$t(I18nTags.profile.loading, { acct: profile.account?.acct ?? '' })}</p>
		{:else if error}
			<p class="status-hint error">{error}</p>
		{:else if statuses.length === 0}
			<p class="status-hint">{$t(I18nTags.profile.no_posts)}</p>
		{:else}
			<div class="feed">
				{#each statuses as status (status.id)}
					<StatusCard {status} />
				{/each}
			</div>
		{/if}
	</div>

	<ProfileSidebar />
</main>

<ComposeDialog open={composeOpen} onclose={() => (composeOpen = false)} onposted={onPosted} />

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
	.composer-card {
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		border: 1px solid var(--border-color, #e5e5e5);
		border-radius: 2px;
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
		padding: 14px 16px;
		margin-bottom: 16px;
		cursor: pointer;
		font-family: var(--font-family);
		text-align: left;
	}
	.composer-card:hover {
		box-shadow: 0 3px 6px rgba(0, 0, 0, 0.15);
	}
	.composer-icon {
		font-size: 20px;
		color: var(--secondary-text);
	}
	.composer-hint {
		font-size: 14px;
		color: var(--track);
	}
	.feed {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}
	@media (max-width: 860px) {
		.profile-posts {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
