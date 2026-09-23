<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import {
		getAccountsInList,
		createList,
		updateList,
		deleteList
	} from '$lib/api';
	import { loadLists, setLists } from '$lib/stores/lists';
	import { t, translateCurrent } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import ListEditor from '$lib/components/ListEditor.svelte';

	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let lists = $state<Entity.List[]>([]);
	let membersByList = $state<Record<string, Entity.Account[]>>({});
	let loading = $state(false);
	let error = $state<string | null>(null);

	let newCircleTitle = $state('');
	let creating = $state(false);

	let editingId = $state<string | null>(null);
	let editingTitle = $state('');
	let savingId = $state<string | null>(null);
	let deletingId = $state<string | null>(null);

	const membersOf = (id: string): Entity.Account[] => membersByList[id] ?? [];

	$effect(() => {
		if (!browser || !isAuthenticated) return;

		let cancelled = false;
		loading = true;
		error = null;

		(async () => {
			try {
				const fetched = await loadLists();
				if (cancelled) return;
				lists = fetched;

				// Member counts per circle, fetched in parallel. A single circle
				// failing (e.g. deleted server-side) must not blank the page.
				const results = await Promise.allSettled(fetched.map((l) => getAccountsInList(l.id)));
				if (cancelled) return;
				const next: Record<string, Entity.Account[]> = {};
				fetched.forEach((l, i) => {
					next[l.id] = results[i].status === 'fulfilled' ? results[i].value : [];
				});
				membersByList = next;
			} catch (err: unknown) {
				if (cancelled) return;
				error = err instanceof Error ? err.message : translateCurrent(I18nTags.lists.failed_to_load);
			} finally {
				if (!cancelled) loading = false;
			}
		})();

		return () => {
			cancelled = true;
		};
	});

	async function createCircle(): Promise<void> {
		const title = newCircleTitle.trim();
		if (!title || creating) return;
		creating = true;
		error = null;
		try {
			const list = await createList(title);
			lists = [...lists, list];
			setLists(lists);
			membersByList = { ...membersByList, [list.id]: [] };
			newCircleTitle = '';
		} catch (err: unknown) {
			error = err instanceof Error ? err.message : translateCurrent(I18nTags.lists.could_not_create);
		} finally {
			creating = false;
		}
	}

	function startRename(circle: Entity.List): void {
		editingId = circle.id;
		editingTitle = circle.title;
	}

	async function saveRename(circle: Entity.List): Promise<void> {
		const title = editingTitle.trim();
		if (!title || savingId) return;
		savingId = circle.id;
		error = null;
		try {
			const updated = await updateList(circle.id, title);
			lists = lists.map((c) => (c.id === updated.id ? updated : c));
			setLists(lists);
			editingId = null;
		} catch (err: unknown) {
			error = err instanceof Error ? err.message : translateCurrent(I18nTags.lists.could_not_rename);
		} finally {
			savingId = null;
		}
	}

	async function removeCircle(circle: Entity.List): Promise<void> {
		const ok = window.confirm($t(I18nTags.lists.delete_confirm, { title: circle.title }));
		if (!ok || deletingId) return;
		deletingId = circle.id;
		error = null;
		try {
			await deleteList(circle.id);
			lists = lists.filter((c) => c.id !== circle.id);
			setLists(lists);
			const next = { ...membersByList };
			delete next[circle.id];
			membersByList = next;
		} catch (err: unknown) {
			error = err instanceof Error ? err.message : translateCurrent(I18nTags.lists.could_not_delete);
		} finally {
			deletingId = null;
		}
	}

	function openCircle(circle: Entity.List): void {
		void goto(`/lists/${encodeURIComponent(circle.id)}/manage`);
	}
</script>

<svelte:head>
	<title>{$t(I18nTags.lists.title)}, {APP_NAME}</title>
</svelte:head>

<main class="circles-page">
	{#if !isAuthenticated}
		<p class="status-hint">{$t(I18nTags.lists.sign_in)}</p>
	{:else}
		<header class="page-header">
			<h1 class="page-title">{$t(I18nTags.lists.title)}</h1>
			<p class="page-sub secondary-read-text-color">
				{$t(I18nTags.lists.page_sub)}
			</p>
		</header>

		<form class="create-row dialog-theme-bg-color" onsubmit={(e) => { e.preventDefault(); void createCircle(); }}>
			<span class="material-icons create-icon secondary-read-text-color">group_work</span>
			<input
				class="create-input"
				type="text"
				placeholder={$t(I18nTags.lists.new_list_placeholder)}
				aria-label={$t(I18nTags.lists.new_list_aria)}
				bind:value={newCircleTitle}
			/>
			<button class="create-btn primary-theme-bg-color" type="submit" disabled={creating || !newCircleTitle.trim()}>
				{creating ? '…' : $t(I18nTags.lists.create_btn)}
			</button>
		</form>

		{#if error}
			<p class="status-hint error">{error}</p>
		{/if}

		{#if !loading}
			<!-- Drag-and-drop editor (docs/Animations.md → "Circle editor") -->
			<ListEditor bind:lists bind:membersByList />
		{/if}

		{#if loading}
			<p class="status-hint">{$t(I18nTags.lists.loading)}</p>
		{:else if lists.length === 0}
			<div class="empty-state">
				<span class="material-icons empty-icon">group_work</span>
				<p class="empty-text primary-read-text-color">{$t(I18nTags.lists.empty_title)}</p>
				<p class="empty-sub secondary-read-text-color">{$t(I18nTags.lists.empty_sub)}</p>
			</div>
		{:else}
			<ul class="circles-list">
				{#each lists as circle (circle.id)}
					{@const accounts = membersOf(circle.id)}
					{@const displayedAvatars = accounts.slice(0, 4)}
					{@const memberLabel = accounts.length === 1
						? $t(I18nTags.lists.member_one, { count: accounts.length })
						: $t(I18nTags.lists.member_many, { count: accounts.length })}
					<li class="circle-card dialog-theme-bg-color">
						<button class="circle-open" type="button" onclick={() => openCircle(circle)}>
							<span class="circle-badge primary-theme-bg-color">
								{#if displayedAvatars.length > 0}
									{#each displayedAvatars as account, index (account.id)}
										<img
											class="circle-mini-avatar"
											class:pos-0={index === 0}
											class:pos-1={index === 1}
											class:pos-2={index === 2}
											class:pos-3={index === 3}
											src={account.avatar}
											alt=""
										/>
									{/each}
								{:else}
									<span class="material-icons circle-placeholder-icon">people</span>
								{/if}
							</span>
							<span class="circle-info">
								{#if editingId === circle.id}
									<input
										class="rename-input"
										type="text"
										bind:value={editingTitle}
										aria-label={$t(I18nTags.lists.listName)}
										onkeydown={(e) => {
											if (e.key === 'Enter') void saveRename(circle);
											if (e.key === 'Escape') editingId = null;
										}}
									/>
								{:else}
									<span class="circle-name primary-read-text-color">{circle.title}</span>
								{/if}
								<span class="circle-count secondary-read-text-color">{memberLabel}</span>
							</span>
						</button>

						<span class="circle-actions">
							{#if editingId === circle.id}
								<button
									class="circle-btn"
									type="button"
									title={$t(I18nTags.lists.save_name)}
									aria-label={$t(I18nTags.lists.save_name)}
									disabled={savingId === circle.id}
									onclick={() => void saveRename(circle)}
								>
									<span class="material-icons">check</span>
								</button>
								<button
									class="circle-btn"
									type="button"
									title={$t(I18nTags.common.cancel)}
									aria-label={$t(I18nTags.common.cancel)}
									onclick={() => (editingId = null)}
								>
									<span class="material-icons">close</span>
								</button>
							{:else}
								<button
									class="circle-btn"
									type="button"
									title={$t(I18nTags.lists.rename_list)}
									aria-label={$t(I18nTags.lists.rename_list)}
									onclick={() => startRename(circle)}
								>
									<span class="material-icons">edit</span>
								</button>
								<button
									class="circle-btn"
									type="button"
									title={$t(I18nTags.lists.delete_list_btn)}
									aria-label={$t(I18nTags.lists.delete_list_btn)}
									disabled={deletingId === circle.id}
									onclick={() => void removeCircle(circle)}
								>
									<span class="material-icons">{deletingId === circle.id ? 'hourglass_empty' : 'delete'}</span>
								</button>
							{/if}
						</span>
					</li>
				{/each}
			</ul>
		{/if}
	{/if}
</main>

<style>
	.circles-page {
		max-width: 1080px;
		margin: 0 auto;
		padding: 20px;
	}

	.page-header {
		margin-bottom: 16px;
	}
	.page-title {
		margin: 0;
		font-size: 24px;
		font-weight: 600;
		color: var(--text);
	}
	.page-sub {
		margin: 4px 0 0;
		font-size: 14px;
	}

	.create-row {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 12px 16px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
		margin-bottom: 24px;
	}
	.create-icon {
		font-size: 22px;
		flex-shrink: 0;
	}
	.create-input {
		flex: 1;
		min-width: 0;
		border: none;
		outline: none;
		background: none;
		font-family: var(--font-family);
		font-size: 15px;
		color: var(--text);
	}
	.create-btn {
		border: none;
		border-radius: 4px;
		padding: 8px 16px;
		color: var(--alternate-text);
		font-family: var(--font-family);
		font-size: 14px;
		font-weight: 600;
		cursor: pointer;
		flex-shrink: 0;
	}
	.create-btn:disabled {
		opacity: 0.6;
		cursor: default;
	}

	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 48px 24px;
		text-align: center;
	}
	.empty-icon {
		font-size: 64px;
		color: var(--disabled);
		margin-bottom: 16px;
	}
	.empty-text {
		font-size: 16px;
		font-weight: 600;
		margin: 0;
	}
	.empty-sub {
		font-size: 14px;
		margin: 8px 0 0;
	}

	.circles-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.circle-card {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px 12px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
	}
	.circle-card:hover {
		box-shadow: 0 1px 6px 0 rgba(0, 0, 0, 0.22);
	}

	.circle-open {
		display: flex;
		align-items: center;
		gap: 16px;
		flex: 1;
		min-width: 0;
		padding: 8px;
		background: none;
		border: none;
		cursor: pointer;
		font-family: var(--font-family);
		text-align: left;
	}
	.circle-open:hover {
		background: rgba(0, 0, 0, 0.04);
	}

	.circle-badge {
		position: relative;
		width: 64px;
		height: 64px;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		overflow: hidden;
		flex-shrink: 0;
	}
	.circle-placeholder-icon {
		color: var(--alternate-text);
		font-size: 32px;
	}
	.circle-mini-avatar {
		position: absolute;
		width: 24px;
		height: 24px;
		border-radius: 50%;
		border: 2px solid var(--alternate-text);
		object-fit: cover;
	}
	.circle-mini-avatar.pos-0 {
		top: 0;
		left: 0;
	}
	.circle-mini-avatar.pos-1 {
		top: 0;
		right: 0;
	}
	.circle-mini-avatar.pos-2 {
		bottom: 0;
		left: 0;
	}
	.circle-mini-avatar.pos-3 {
		bottom: 0;
		right: 0;
	}

	.circle-info {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.circle-name {
		font-size: 15px;
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.circle-count {
		font-size: 12px;
		margin-top: 2px;
	}

	.rename-input {
		border: 1px solid var(--border-color);
		border-radius: 2px;
		padding: 6px 8px;
		font-family: var(--font-family);
		font-size: 15px;
		color: var(--text);
		background: var(--background);
		outline: none;
		width: 240px;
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
	.circle-actions :global(.circle-btn) {
		margin: 0;
	}
	.circle-actions :global(.circle-btn:hover) {
		background: rgba(0, 0, 0, 0.05);
		box-shadow: none;
	}
	.circle-actions :global(.circle-btn:disabled) {
		opacity: 0.5;
		cursor: default;
	}

	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}
</style>