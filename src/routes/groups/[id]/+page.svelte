<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { getAccount } from '$lib/api';
	import {
		getGroupTimeline,
		getGroupMembers,
		getMembership,
		joinGroup,
		leaveGroup,
		postToGroup
	} from '$lib/api/groups';
	import { sanitizeHtml } from '$lib/sanitize';
	import { rememberGroup, forgetGroup } from '$lib/stores/groups';
	import StatusCard from '$lib/components/StatusCard.svelte';
	import { t, translateCurrent } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	// The group actor's account id (the browse page navigates here with it).
	const groupId = $derived(page.params.id ?? '');
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let account = $state<Entity.Account | null>(null);
	let statuses = $state<Entity.Status[]>([]);
	let members = $state<Entity.Account[]>([]);
	let membership = $state<Entity.Relationship | null>(null);
	let loading = $state(false);
	let error = $state<string | null>(null);

	// join/leave
	let toggling = $state(false);
	let actionError = $state<string | null>(null);

	// post to the group (mention composer)
	let draft = $state('');
	let posting = $state(false);
	let postError = $state<string | null>(null);

	const isJoined = $derived(Boolean(membership?.following));
	const displayName = $derived(account ? sanitizeHtml(account.display_name || account.username) : '');
	const memberLabel = $derived(
		account && account.followers_count === 1
			? $t(I18nTags.groups.member_one, { count: account.followers_count })
			: $t(I18nTags.groups.member_many, { count: account?.followers_count ?? 0 })
	);

	$effect(() => {
		if (!browser || !isAuthenticated || !groupId) return;

		let cancelled = false;
		loading = true;
		error = null;
		account = null;
		statuses = [];
		members = [];
		membership = null;

		(async () => {
			try {
				const group = await getAccount(groupId);
				if (cancelled) return;
				account = group;

				// Timeline / members / membership are best-effort on top of the
				// group itself, each fails closed so a single dead endpoint
				// cannot take the whole page down.
				const [posts, memberAccounts, rel] = await Promise.all([
					getGroupTimeline(group.id).catch(() => []),
					getGroupMembers(group.id).catch(() => []),
					getMembership(group.id).catch(() => null)
				]);
				if (cancelled) return;
				statuses = posts;
				members = memberAccounts;
				membership = rel;
			} catch (err: unknown) {
				if (cancelled) return;
				error =
					err instanceof Error
						? err.message
						: translateCurrent(I18nTags.groups.failed_to_load);
			} finally {
				if (!cancelled) loading = false;
			}
		})();

		return () => {
			cancelled = true;
		};
	});

	async function toggleJoin(): Promise<void> {
		if (!account || toggling) return;
		toggling = true;
		actionError = null;
		try {
			membership = isJoined ? await leaveGroup(account.id) : await joinGroup(account.id);
			// Keep the `/groups` menubar tabs in sync: a joined group appears,
			// a left one disappears (a locked group that answers `requested`
			// is not a membership yet, so it is not shown).
			if (membership.following) rememberGroup(account);
			else forgetGroup(account.id);
		} catch (err: unknown) {
			actionError =
				err instanceof Error
					? err.message
					: translateCurrent(I18nTags.groups.could_not_update_join);
		} finally {
			toggling = false;
		}
	}

	/** Post to the group by mentioning `@group@domain` in a public post. */
	async function submitPost(): Promise<void> {
		if (!account || posting) return;
		const text = draft.trim();
		if (!text) return;
		posting = true;
		postError = null;
		try {
			const posted = await postToGroup(account, text);
			statuses = [posted, ...statuses];
			draft = '';
		} catch (err: unknown) {
			postError =
				err instanceof Error
					? err.message
					: translateCurrent(I18nTags.groups.could_not_update_join);
		} finally {
			posting = false;
		}
	}

	function openMember(member: Entity.Account): void {
		void goto(`/accounts/${encodeURIComponent(member.acct)}`);
	}
</script>

<svelte:head>
	<title>
		{account ? `${account.display_name || account.username}, ${APP_NAME}` : `${$t(I18nTags.groups.title)}, ${APP_NAME}`}
	</title>
</svelte:head>

<main class="group-page">
	{#if !isAuthenticated}
		<p class="status-hint">{$t(I18nTags.groups.sign_in)}</p>
	{:else if loading}
		<p class="status-hint">{$t(I18nTags.groups.loading)}</p>
	{:else if error && !account}
		<p class="status-hint error">{error}</p>
	{:else if account}
		<header class="group-header dialog-theme-bg-color">
			<a
				class="back-link secondary-read-text-color"
				href="/groups"
				title={$t(I18nTags.groups.back_to_groups)}
			>
				<span class="material-icons">arrow_back</span>
			</a>
			<img class="group-avatar" src={account.avatar} alt={account.username} />
			<div class="group-heading">
				<h1 class="group-title">{@html displayName}</h1>
				<span class="group-acct secondary-read-text-color">@{account.acct}</span>
				<span class="group-count secondary-read-text-color">{memberLabel}</span>
			</div>
			<span class="group-actions">
				<button
					class="join-btn primary-theme-bg-color"
					type="button"
					disabled={toggling}
					onclick={() => void toggleJoin()}
				>
					{toggling
						? $t(I18nTags.groups.searching)
						: isJoined
							? $t(I18nTags.groups.leave_btn)
							: $t(I18nTags.groups.join_btn)}
				</button>
			</span>
		</header>

		{#if error}
			<p class="status-hint error">{error}</p>
		{/if}
		{#if actionError}
			<p class="status-hint error action-error">{actionError}</p>
		{/if}

		<section class="compose-section dialog-theme-bg-color">
			<h2 class="section-title">{$t(I18nTags.groups.post_by_mentioning, { acct: account.acct })}</h2>
			<form
				class="compose-row"
				onsubmit={(e) => {
					e.preventDefault();
					void submitPost();
				}}
			>
				<textarea
					class="compose-input"
					placeholder={$t(I18nTags.groups.post_placeholder)}
					aria-label={$t(I18nTags.groups.post_placeholder)}
					bind:value={draft}
				></textarea>
				<button class="post-btn primary-theme-bg-color" type="submit" disabled={posting || !draft.trim()}>
					{posting ? $t(I18nTags.groups.searching) : $t(I18nTags.statusCard.submit_post)}
				</button>
			</form>
			{#if postError}
				<p class="status-hint error post-error">{postError}</p>
			{/if}
		</section>

		{#if members.length > 0}
			<section class="members-section dialog-theme-bg-color">
				<h2 class="section-title">{$t(I18nTags.groups.members_section)}</h2>
				<div class="members-grid">
					{#each members as member (member.id)}
						<button class="member-item" type="button" onclick={() => openMember(member)}>
							<img class="member-avatar" src={member.avatar} alt="" />
							<span class="member-name primary-read-text-color">
								{sanitizeHtml(member.display_name || member.username)}
							</span>
							<span class="member-acct secondary-read-text-color">@{member.acct}</span>
						</button>
					{/each}
				</div>
			</section>
		{/if}

		<section class="timeline-section">
			<h2 class="section-title">{$t(I18nTags.groups.posts_section)}</h2>
			{#if statuses.length === 0}
				<p class="status-hint">{$t(I18nTags.groups.empty_timeline)}</p>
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
	.group-page {
		max-width: 720px;
		margin: 0 auto;
		padding: 20px;
	}

	.group-header {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 16px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
		margin-bottom: 16px;
	}
	.back-link {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 36px;
		height: 36px;
		border-radius: 50%;
		flex-shrink: 0;
	}
	.back-link:hover {
		background: rgba(0, 0, 0, 0.05);
		text-decoration: none;
	}
	.group-avatar {
		width: 56px;
		height: 56px;
		border-radius: 50%;
		object-fit: cover;
		flex-shrink: 0;
	}
	.group-heading {
		flex: 1;
		min-width: 0;
	}
	.group-title {
		margin: 0;
		font-size: 22px;
		font-weight: 600;
		color: var(--text);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.group-acct {
		font-size: 13px;
	}
	.group-count {
		font-size: 13px;
	}
	.group-actions {
		display: flex;
		align-items: center;
		gap: 4px;
		flex-shrink: 0;
	}
	.join-btn {
		border: none;
		border-radius: 4px;
		padding: 8px 20px;
		color: var(--alternate-text);
		font-family: var(--font-family);
		font-size: 14px;
		font-weight: 600;
		cursor: pointer;
	}
	.join-btn:disabled {
		opacity: 0.6;
		cursor: default;
	}

	.section-title {
		margin: 0 0 12px;
		font-size: 15px;
		font-weight: 600;
		color: var(--text);
	}

	.compose-section {
		border: 1px solid var(--border-color);
		border-radius: 2px;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
		padding: 16px;
		margin-bottom: 24px;
	}
	.compose-row {
		display: flex;
		align-items: flex-end;
		gap: 10px;
	}
	.compose-input {
		flex: 1;
		min-width: 0;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		padding: 10px 12px;
		font-family: var(--font-family);
		font-size: 14px;
		color: var(--text);
		background: var(--background);
		outline: none;
		resize: vertical;
		min-height: 44px;
	}
	.compose-input:focus {
		border-color: var(--secondary);
	}
	.post-btn {
		border: none;
		border-radius: 4px;
		padding: 10px 20px;
		color: var(--alternate-text);
		font-family: var(--font-family);
		font-size: 14px;
		font-weight: 600;
		cursor: pointer;
		flex-shrink: 0;
	}
	.post-btn:disabled {
		opacity: 0.6;
		cursor: default;
	}
	.post-error {
		margin: 8px 0 0;
	}

	.members-section {
		border: 1px solid var(--border-color);
		border-radius: 2px;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
		padding: 16px;
		margin-bottom: 24px;
	}
	.members-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
		gap: 12px;
	}
	.member-item {
		border: 1px solid var(--border-color);
		border-radius: 2px;
		padding: 12px 8px 8px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		background: var(--background);
		cursor: pointer;
		font-family: var(--font-family);
	}
	.member-item:hover {
		background: color-mix(in srgb, var(--text) 6%, transparent);
	}
	.member-item:hover .member-name {
		text-decoration: underline;
	}
	.member-avatar {
		width: 56px;
		height: 56px;
		border-radius: 50%;
		object-fit: cover;
	}
	.member-name {
		font-size: 13px;
		font-weight: 600;
		text-align: center;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.member-acct {
		font-size: 11px;
		text-align: center;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.timeline-section .section-title {
		margin-bottom: 0;
	}
	.timeline {
		max-width: 640px;
	}
	.timeline-section :global(.timeline) {
		padding: 0;
	}

	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}
	.action-error {
		margin-top: -8px;
		margin-bottom: 16px;
	}
</style>