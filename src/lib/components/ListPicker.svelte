<script lang="ts">
	import { browser } from '$app/environment';
	import { tick } from 'svelte';
	import type { Entity } from 'megalodon';
	import {
		addAccountToList,
		createList,
		followAccount,
		getAccountLists,
		getLists,
		removeAccountFromList
	} from '$lib/api';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { HOVER_INTENT_MS } from '$lib/motion';
	import { anchored } from '$lib/anchored';

	/**
	 * ListPicker: the "Add" button from the "Find people you know" walkthrough
	 * from the 2013 design.
	 *
	 * - Resting on the button opens the circle list after a short hover intent
	 *   (a click opens it at once); it settles out of the button over the 130ms
	 *   menu step and leaves instantly when the pointer goes.
	 * - "Create new circle" turns into an inline name field + Create; while the
	 *   request runs a spinner replaces the button; the new row arrives checked
	 *   and flashes yellow.
	 * - The button itself becomes green with the circle's name (one frame, no
	 *   transition).
	 *
	 * Mastodon only lets you add accounts you follow to a list, so ticking a
	 * circle follows first: the same "add = follow + circle" the original shows.
	 */

	let {
		account,
		relationship = $bindable(null)
	}: {
		account: Entity.Account;
		relationship?: Entity.Relationship | null;
	} = $props();

	/** Yellow "just created" flash on a new row. */
	const FLASH_MS = 1200;
	/** Grace period before closing when the pointer leaves, so crossing the gap is safe. */
	const LEAVE_GRACE_MS = 300;

	let open = $state(false);
	let lists = $state<Entity.List[] | null>(null);
	let memberOf = $state<Set<string>>(new Set());
	let busyIds = $state<Set<string>>(new Set());
	let error = $state<string | null>(null);

	let creating = $state(false);
	let newName = $state('');
	let createBusy = $state(false);
	let flashId = $state<string | null>(null);
	let nameInputEl = $state<HTMLInputElement | null>(null);
	let rootEl = $state<HTMLDivElement | null>(null);
	let btnEl = $state<HTMLButtonElement | null>(null);
	let menuEl = $state<HTMLDivElement | null>(null);
	const uid = $props.id();
	const menuId = $derived(`${uid}-menu`);

	let hoverTimer: ReturnType<typeof setTimeout> | undefined;
	let leaveTimer: ReturnType<typeof setTimeout> | undefined;

	const inCircles = $derived((lists ?? []).filter((l) => memberOf.has(l.id)));
	const label = $derived(
		inCircles.length === 0
			? $t(I18nTags.lists.picker_add)
			: inCircles.length === 1
				? inCircles[0].title
				: $t(I18nTags.lists.picker_in_many, { count: inCircles.length })
	);

	async function load() {
		if (lists !== null) return;
		try {
			const [all, mine] = await Promise.all([getLists(), getAccountLists(account.id)]);
			lists = all;
			memberOf = new Set(mine.map((l) => l.id));
		} catch (err) {
			lists = [];
			error = err instanceof Error ? err.message : String(err);
		}
	}

	// Know the membership up front so the button can already read green.
	$effect(() => {
		if (browser && account) void load();
	});

	function show() {
		clearTimeout(leaveTimer);
		open = true;
		void load();
	}

	function onEnter() {
		clearTimeout(leaveTimer);
		if (!open) hoverTimer = setTimeout(show, HOVER_INTENT_MS);
	}

	function onLeave() {
		clearTimeout(hoverTimer);
		if (createBusy || document.activeElement === nameInputEl) return;
		leaveTimer = setTimeout(close, LEAVE_GRACE_MS);
	}

	// The menu is portalled to <body> (so the profile cover's overflow can never
	// clip it), which makes it a sibling of the picker, not a descendant: outside
	// clicks must test both, and Escape returns focus to the button.
	$effect(() => {
		if (!open) return;
		function onDocumentClick(event: MouseEvent) {
			const path = event.composedPath();
			if (rootEl && path.includes(rootEl)) return;
			if (menuEl && path.includes(menuEl)) return;
			close();
		}
		function onDocumentKeydown(event: KeyboardEvent) {
			if (event.key !== 'Escape') return;
			close();
			btnEl?.focus();
		}
		document.addEventListener('click', onDocumentClick);
		document.addEventListener('keydown', onDocumentKeydown);
		return () => {
			document.removeEventListener('click', onDocumentClick);
			document.removeEventListener('keydown', onDocumentKeydown);
		};
	});

	function close() {
		clearTimeout(hoverTimer);
		clearTimeout(leaveTimer);
		open = false;
		creating = false;
		newName = '';
	}

	async function ensureFollowing() {
		if (relationship?.following || relationship?.requested) return;
		relationship = await followAccount(account.id);
	}

	async function toggle(list: Entity.List) {
		if (busyIds.has(list.id)) return;
		const wasIn = memberOf.has(list.id);
		const next = new Set(memberOf);
		if (wasIn) next.delete(list.id);
		else next.add(list.id);
		memberOf = next; // optimistic, like the original's instant tick
		busyIds = new Set([...busyIds, list.id]);
		error = null;
		try {
			if (wasIn) await removeAccountFromList(list.id, account.id);
			else {
				await ensureFollowing();
				await addAccountToList(list.id, account.id);
			}
		} catch (err) {
			const revert = new Set(memberOf);
			if (wasIn) revert.add(list.id);
			else revert.delete(list.id);
			memberOf = revert;
			error = err instanceof Error ? err.message : String(err);
		} finally {
			const b = new Set(busyIds);
			b.delete(list.id);
			busyIds = b;
		}
	}

	async function startCreate() {
		creating = true;
		await tick();
		nameInputEl?.focus();
	}

	async function create() {
		const title = newName.trim();
		if (!title || createBusy) return;
		createBusy = true;
		error = null;
		try {
			const list = await createList(title);
			await ensureFollowing();
			await addAccountToList(list.id, account.id);
			lists = [...(lists ?? []), list];
			memberOf = new Set([...memberOf, list.id]);
			flashId = list.id;
			setTimeout(() => {
				if (flashId === list.id) flashId = null;
			}, FLASH_MS);
			creating = false;
			newName = '';
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
		} finally {
			createBusy = false;
		}
	}
</script>

<div class="picker" role="group" bind:this={rootEl} onpointerenter={onEnter} onpointerleave={onLeave}>
	<button
		type="button"
		bind:this={btnEl}
		aria-controls={open ? menuId : undefined}
		class="picker-btn"
		class:in-circles={inCircles.length > 0}
		aria-haspopup="true"
		aria-expanded={open}
		onclick={() => (open ? close() : show())}
	>
		<span class="material-symbols-outlined">{inCircles.length > 0 ? 'radio_button_unchecked' : 'person_add'}</span>
		<span class="picker-label">{label}</span>
	</button>

	{#if open}
		<!-- Portalled: the profile cover is overflow:hidden and would cut the list. -->
		<div
			class="picker-menu"
			id={menuId}
			role="group"
			aria-label={label}
			bind:this={menuEl}
			use:anchored={{ anchor: () => btnEl, placement: 'overlay-left' }}
			onpointerenter={onEnter}
			onpointerleave={onLeave}
		>
			{#if lists === null}
				<div class="picker-row muted"><span class="spinner"></span></div>
			{:else}
				{#each lists as list (list.id)}
					<label class="picker-row" class:flash={flashId === list.id}>
						<input
							type="checkbox"
							name="list"
							checked={memberOf.has(list.id)}
							disabled={busyIds.has(list.id)}
							onchange={() => void toggle(list)}
						/>
						<span class="picker-title">{list.title}</span>
					</label>
				{/each}
			{/if}

			<div class="picker-create">
				{#if creating}
					<form
						class="create-form"
						onsubmit={(e) => {
							e.preventDefault();
							void create();
						}}
					>
						<input
							class="create-input"
							type="text"
							name="list_name"
							bind:value={newName}
							bind:this={nameInputEl}
							aria-label={$t(I18nTags.lists.listName)}
							disabled={createBusy}
							onkeydown={(e) => {
								if (e.key === 'Escape') creating = false;
							}}
						/>
						{#if createBusy}
							<span class="spinner" aria-label="…"></span>
						{:else}
							<button class="create-btn" type="submit" disabled={!newName.trim()}>
								{$t(I18nTags.lists.picker_create_btn)}
							</button>
						{/if}
					</form>
				{:else}
					<button class="create-link" type="button" onclick={() => void startCreate()}>
						{$t(I18nTags.lists.picker_create_new)}
					</button>
				{/if}
			</div>
			{#if error}
				<p class="picker-error">{error}</p>
			{/if}
		</div>
	{/if}
</div>

<style>
	.picker {
		position: relative;
		display: inline-block;
	}
	.picker-btn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-width: 110px;
		justify-content: center;
		padding: 6px 14px;
		border: 1px solid var(--track);
		border-radius: 2px;
		background: var(--dialog-bg);
		color: var(--text);
		font-family: inherit;
		font-size: var(--type-button-size);
		font-weight: 600;
		cursor: pointer;
	}
	.picker-btn:hover {
		border-color: var(--secondary-text);
		box-shadow: 0 1px 1px rgba(0, 0, 0, 0.1);
	}
	/* In a list: shows the list name (switches in one frame).
	   Membership is a selected state, not the Lists section action, so it takes
	   the global selected role: the section CTA would read as a second action
	   beside the real one. */
	.picker-btn.in-circles {
		background: var(--primary);
		border-color: var(--primary);
		color: var(--alternate-text);
	}
	.picker-btn .material-symbols-outlined {
		font-size: var(--icon-inline);
	}
	.picker-label {
		max-width: 160px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	/* Opens over the button, left-aligned to it, and settles
	   out of it: the trigger IS the top-left corner, so the origin is that
	   corner and the menu travels 4px down its own axis. */
	.picker-menu {
		position: absolute;
		top: 0;
		left: 0;
		z-index: 60;
		min-width: 220px;
		max-height: calc(100vh - 16px);
		overflow-y: auto;
		background: var(--card-bg);
		border: 1px solid var(--track);
		border-radius: 2px;
		box-shadow: 0 2px 10px rgba(0, 0, 0, 0.18);
		padding: 4px 0;
		transform-origin: top left;
		transition:
			opacity var(--motion-menu) var(--ease-out),
			transform var(--motion-menu) var(--ease-out);
	}
	@starting-style {
		.picker-menu {
			opacity: 0;
			transform: translateY(-4px);
		}
	}
	.picker-row {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 5px 12px;
		font-size: var(--type-body-size);
		cursor: pointer;
		transition: background-color 900ms ease;
	}
	.picker-row:hover {
		background: var(--surface-hover);
		transition: none;
	}
	.picker-row.muted {
		cursor: default;
	}
	/* The circle you just created flashes yellow, then fades back */
	.picker-row.flash {
		background: color-mix(in srgb, var(--warning) 28%, var(--dialog-bg));
		transition: none;
	}
	.picker-title {
		flex: 1;
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.picker-create {
		border-top: 1px solid var(--border-color);
		margin-top: 4px;
		padding: 6px 12px 4px;
	}
	.create-link {
		border: none;
		background: none;
		padding: 0;
		color: var(--primary);
		font-family: inherit;
		font-size: var(--type-button-size);
		cursor: pointer;
	}
	.create-link:hover {
		text-decoration: underline;
	}
	.create-form {
		display: flex;
		align-items: center;
		gap: 6px;
	}
	.create-input {
		flex: 1;
		min-width: 0;
		border: 1px solid var(--secondary);
		border-radius: 2px;
		padding: 4px 6px;
		font-family: inherit;
		font-size: var(--type-button-size);
		outline: none;
	}
	.create-btn {
		background: var(--area-places);
		border: 1px solid var(--area-places);
		color: var(--area-on-fill);
		border-radius: 2px;
		padding: 4px 10px;
		font-family: inherit;
		font-size: var(--type-button-size);
		font-weight: 600;
		cursor: pointer;
	}
	.create-btn:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.spinner {
		width: 16px;
		height: 16px;
		margin: 0 12px;
		border: 2px solid var(--track);
		border-top-color: var(--secondary);
		border-radius: 50%;
		animation: spin 700ms linear infinite;
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	.picker-error {
		margin: 4px 12px;
		font-size: var(--type-small-size);
		color: var(--error);
	}
</style>
