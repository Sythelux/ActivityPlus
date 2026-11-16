<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import {
		getList,
		getAccountsInList,
		updateList,
		deleteList,
		addAccountToList,
		removeAccountFromList,
		getAccountByAcct,
		getRelationship,
		followAccount
	} from '$lib/api';
	import { sanitizeHtml } from '$lib/sanitize';
	import { t, translateCurrent } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { BACK_PARAM, safeBackPath } from '$lib/backLink';

	// Reached only from `/lists`; the list's timeline is `/lists/[id]`.
	const circleId = $derived(page.params.id ?? '');
	// Back returns to where the page was opened from (a list's catch-up), else the lists page.
	const backHref = $derived(safeBackPath(page.url.searchParams.get(BACK_PARAM), '/lists'));
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let circle = $state<Entity.List | null>(null);
	let accounts = $state<Entity.Account[]>([]);
	let loading = $state(false);
	let error = $state<string | null>(null);

	// rename
	let editing = $state(false);
	let editingTitle = $state('');
	let saving = $state(false);

	// members
	let removingId = $state<string | null>(null);
	let addHandle = $state('');
	let adding = $state(false);
	let addError = $state<string | null>(null);

	function displayNameOf(account: Entity.Account): string {
		return sanitizeHtml(account.display_name || account.username);
	}

	async function loadMembers(listId: string): Promise<Entity.Account[]> {
		try {
			return await getAccountsInList(listId);
		} catch {
			return [];
		}
	}

	$effect(() => {
		if (!browser || !isAuthenticated || !circleId) return;

		let cancelled = false;
		loading = true;
		error = null;

		(async () => {
			try {
				const [list, members] = await Promise.all([getList(circleId), loadMembers(circleId)]);
				if (cancelled) return;
				circle = list;
				accounts = members;
				editingTitle = list.title;
			} catch (err: unknown) {
				if (cancelled) return;
				error = err instanceof Error ? err.message : translateCurrent(I18nTags.lists.failed_to_load_list);
			} finally {
				if (!cancelled) loading = false;
			}
		})();

		return () => {
			cancelled = true;
		};
	});

	async function saveRename(): Promise<void> {
		if (!circle) return;
		const title = editingTitle.trim();
		if (!title || saving) return;
		saving = true;
		error = null;
		try {
			const updated = await updateList(circle.id, title);
			circle = updated;
			editing = false;
		} catch (err: unknown) {
			error = err instanceof Error ? err.message : translateCurrent(I18nTags.lists.could_not_rename);
		} finally {
			saving = false;
		}
	}

	async function removeCircle(): Promise<void> {
		if (!circle) return;
		const ok = window.confirm(translateCurrent(I18nTags.lists.delete_confirm, { title: circle.title }));
		if (!ok) return;
		try {
			await deleteList(circle.id);
			await goto('/lists');
		} catch (err: unknown) {
			error = err instanceof Error ? err.message : translateCurrent(I18nTags.lists.could_not_delete);
		}
	}

	async function removeMember(account: Entity.Account): Promise<void> {
		if (!circle || removingId) return;
		removingId = account.id;
		error = null;
		try {
			await removeAccountFromList(circle.id, account.id);
			accounts = accounts.filter((a) => a.id !== account.id);
		} catch (err: unknown) {
			error = err instanceof Error ? err.message : translateCurrent(I18nTags.lists.could_not_remove_member);
		} finally {
			removingId = null;
		}
	}

	async function addMember(): Promise<void> {
		if (!circle || adding) return;
		const handle = addHandle.trim();
		if (!handle) return;
		adding = true;
		addError = null;
		try {
			const account = await getAccountByAcct(handle);
			if (accounts.some((a) => a.id === account.id)) {
				addError = translateCurrent(I18nTags.lists.already_in_list, { acct: account.acct });
				return;
			}
			// Mastodon only lists accounts you follow, follow first, like the picker.
			const rel = await getRelationship(account.id);
			if (!rel.following && !rel.requested) await followAccount(account.id);
			await addAccountToList(circle.id, account.id);
			accounts = [...accounts, account];
			addHandle = '';
		} catch (err: unknown) {
			addError = err instanceof Error ? err.message : translateCurrent(I18nTags.lists.could_not_add_member);
		} finally {
			adding = false;
		}
	}

	function openAccount(account: Entity.Account): void {
		void goto(`/accounts/${encodeURIComponent(account.acct)}`);
	}
</script>

<svelte:head>
	<title>{circle ? `${circle.title} - ${APP_NAME}` : `${$t(I18nTags.lists.title)} - ${APP_NAME}`}</title>
</svelte:head>

<div class="page-frame page-frame--lake">
	{#if !isAuthenticated}
		<EmptyState tone="signedOut" title={$t(I18nTags.lists.sign_in)} />
	{:else if loading}
		<EmptyState tone="loading" title={$t(I18nTags.lists.loading_list)} />
	{:else if error && !circle}
		<EmptyState tone="error" title={$t(I18nTags.common.error)} description={error} />
	{:else if circle}
		<!-- The page's one description opens the page; it used to sit between the
		     identity header and the member list, where it read as a caption for
		     the list rather than for the page. -->
		<PageHeader description={$t(I18nTags.pageCopy.lists_manage_sub)} />

		<header class="circle-header card-surface">
			<a class="back-link secondary-read-text-color" href={backHref} title={$t(I18nTags.lists.back_to_lists)}>
				<span class="material-symbols-outlined">arrow_back</span>
			</a>
			<div class="circle-heading">
				{#if editing}
					<input
						class="rename-input"
						type="text"
						name="list_name"
						bind:value={editingTitle}
						aria-label={$t(I18nTags.lists.listName)}
						onkeydown={(e) => {
							if (e.key === 'Enter') void saveRename();
							if (e.key === 'Escape') editing = false;
						}}
					/>
				{:else}
					<h1 class="circle-title">{circle.title}</h1>
				{/if}
				<span class="circle-count secondary-read-text-color">
					{accounts.length === 1
						? $t(I18nTags.lists.member_one, { count: accounts.length })
						: $t(I18nTags.lists.member_many, { count: accounts.length })}
				</span>
			</div>
			<span class="circle-actions">
				{#if editing}
					<button
						class="circle-btn"
						type="button"
						title={$t(I18nTags.lists.save_name)}
						aria-label={$t(I18nTags.lists.save_name)}
						disabled={saving}
						onclick={() => void saveRename()}
					>
						<span class="material-symbols-outlined">check</span>
					</button>
					<button class="circle-btn" type="button" title={$t(I18nTags.common.cancel)} aria-label={$t(I18nTags.common.cancel)} onclick={() => (editing = false)}>
						<span class="material-symbols-outlined">close</span>
					</button>
				{:else}
					<button class="circle-btn" type="button" title={$t(I18nTags.lists.rename_list)} aria-label={$t(I18nTags.lists.rename_list)} onclick={() => (editing = true)}>
						<span class="material-symbols-outlined">edit</span>
					</button>
					<button class="circle-btn" type="button" title={$t(I18nTags.lists.delete_list_btn)} aria-label={$t(I18nTags.lists.delete_list_btn)} onclick={() => void removeCircle()}>
						<span class="material-symbols-outlined">delete</span>
					</button>
				{/if}
			</span>
		</header>

		{#if error}
			<p class="status-hint error">{error}</p>
		{/if}

		<section class="members-section card-surface">
			<h2 class="section-title">{$t(I18nTags.lists.members_section)}</h2>

			<form class="add-row" onsubmit={(e) => { e.preventDefault(); void addMember(); }}>
				<span class="material-symbols-outlined add-icon secondary-read-text-color">person_add</span>
				<input
					class="add-input"
					type="text"
					name="member_handle"
					placeholder={$t(I18nTags.lists.add_by_handle_placeholder)}
					aria-label={$t(I18nTags.lists.add_handle_aria)}
					bind:value={addHandle}
				/>
				<button class="add-btn area-places-bg-color" type="submit" disabled={adding || !addHandle.trim()}>
					{adding ? '…' : $t(I18nTags.lists.add_btn)}
				</button>
			</form>
			{#if addError}
				<p class="status-hint error add-error">{addError}</p>
			{/if}

			{#if accounts.length === 0}
				<EmptyState
					icon="person_add"
					title={$t(I18nTags.pageCopy.empty_no_members_title)}
					description={$t(I18nTags.pageCopy.empty_add_member_hint)}
					compact
				/>
			{:else}
				<div class="members-grid">
					{#each accounts as account (account.id)}
						<div class="member-item">
							<button class="member-open" type="button" onclick={() => openAccount(account)}>
								<img class="member-avatar" src={account.avatar} alt="" />
								<span class="member-name primary-read-text-color">{displayNameOf(account)}</span>
								<span class="member-acct secondary-read-text-color">@{account.acct}</span>
							</button>
							<button
								class="circle-btn member-remove"
								type="button"
								title={$t(I18nTags.lists.removeFromList)}
								aria-label={$t(I18nTags.lists.remove_member_aria, { acct: account.acct })}
								disabled={removingId === account.id}
								onclick={() => void removeMember(account)}
							>
								<span class="material-symbols-outlined">{removingId === account.id ? 'hourglass_empty' : 'close'}</span>
							</button>
						</div>
					{/each}
				</div>
			{/if}
		</section>
	{/if}
</div>

<style>
	/* Lists use the wide card-lake role. */
	/* Card chrome is `.card-surface`; the header row keeps its padding. */
	.circle-header {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 16px;
		margin-bottom: 16px;
	}
	.back-link {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 36px;
		height: 36px;
		border-radius: 50%;
	}
	.back-link:hover {
		background: var(--surface-hover);
		text-decoration: none;
	}
	.circle-heading {
		flex: 1;
		min-width: 0;
	}
	.circle-title {
		margin: 0;
		font-size: var(--type-section-size);
		font-weight: 700;
		color: var(--text);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.circle-count {
		font-size: var(--type-meta-size);
	}

	.rename-input {
		border: 1px solid var(--border-color);
		border-radius: 2px;
		padding: 6px 8px;
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		font-weight: 600;
		color: var(--text);
		background: var(--background);
		outline: none;
		width: 280px;
		max-width: 100%;
	}
	.rename-input:focus {
		border-color: var(--secondary);
	}

	.circle-actions {
		display: flex;
		align-items: center;
		gap: 4px;
		flex-shrink: 0;
	}
	.circle-actions :global(.circle-btn),
	.members-section :global(.circle-btn) {
		margin: 0;
	}
	.circle-actions :global(.circle-btn:hover),
	.members-section :global(.circle-btn:hover) {
		background: var(--surface-hover);
		box-shadow: none;
	}
	.circle-actions :global(.circle-btn:disabled),
	.members-section :global(.circle-btn:disabled) {
		opacity: 0.5;
		cursor: default;
	}

	/* Card chrome is `.card-surface`. */
	.members-section {
		padding: 16px;
		margin-bottom: 24px;
	}
	.section-title {
		margin: 0 0 12px;
		font-size: var(--type-section-size);
		font-weight: 700;
		color: var(--text);
	}

	.add-row {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 12px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		background: var(--background);
		margin-bottom: 12px;
	}
	.add-icon {
		font-size: var(--icon-nav);
		flex-shrink: 0;
	}
	.add-input {
		flex: 1;
		min-width: 0;
		border: none;
		outline: none;
		background: none;
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		color: var(--text);
	}
	.add-btn {
		border: none;
		border-radius: 4px;
		padding: 7px 16px;
		color: var(--area-on-fill);
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		font-weight: 600;
		cursor: pointer;
		flex-shrink: 0;
	}
	.add-btn:disabled {
		opacity: 0.6;
		cursor: default;
	}
	.add-error {
		margin: -4px 0 12px;
	}

	.members-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
		gap: 12px;
	}
	.member-item {
		position: relative;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		padding: 12px 8px 8px;
		display: flex;
		flex-direction: column;
		align-items: center;
		background: var(--background);
	}
	.member-open {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		width: 100%;
		padding: 0;
		background: none;
		border: none;
		cursor: pointer;
		font-family: var(--font-family);
	}
	.member-open:hover .member-name {
		text-decoration: underline;
	}
	.member-avatar {
		width: 56px;
		height: 56px;
		border-radius: 50%;
		object-fit: cover;
	}
	.member-name {
		font-size: var(--type-body-size);
		font-weight: 400;
		text-align: center;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.member-acct {
		font-size: var(--type-small-size);
		text-align: center;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.member-remove {
		position: absolute;
		top: 4px;
		right: 4px;
		width: 28px;
		height: 28px;
		font-size: var(--type-button-size);
	}

	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}
</style>
