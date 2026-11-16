<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { adminPaneTitleRepeatsTab, adminTabOf } from '$lib/adminTabs';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Notice from '$lib/components/Notice.svelte';
	import AreaFilter from '$lib/components/AreaFilter.svelte';
	import SelectMenu from '$lib/components/SelectMenu.svelte';
	import SettingRow from '$lib/components/settings/SettingRow.svelte';
	import Switch from '$lib/components/settings/Switch.svelte';
	import { SettingsPageState, setSettingsPage } from '$lib/settings/settingsPage.svelte';
	import {
		isAdmin,
		isInsufficientScopeMessage,
		adminCapabilities,
		adminFamilyOf,
		accountMatches,
		buildAccountsRequest,
		getAdminSNS,
		listAdminAccounts,
		loadInstanceSettings,
		setAccountRole,
		setAccountSuspended,
		updateInstance,
		type AccountOrigin,
		type AdminAccount,
		type AdminRole,
		type InstanceSettings
	} from '$lib/api/admin';

	/**
	 * `/admin`. Admin is a Workspace
	 * page and works like Settings: one frame with the grid measure, card
	 * surfaces, the shared action recipe in the Settings hue, and the two
	 * panes as Menubar query tabs (`$lib/adminTabs`) rather than a third tab
	 * chrome inside the page. Every server difference (account shape, filters,
	 * paging, what an admin may change) is answered by `$lib/api/admin`; this
	 * page only asks `caps` what to offer.
	 */
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	/** The pane the Menubar tab selected; unknown or missing means Accounts. */
	const tab = $derived(adminTabOf(page.url.searchParams.get('tab')));

	/**
	 * A card heading that only restates the active Menubar tab is the redundant
	 * title `STYLE_GUIDE` forbids, so it is not rendered as a second visible
	 * title (the Settings `[category]` pane does the same). It stays in the
	 * tree because the section's `aria-labelledby` points at it, which is how
	 * the pane keeps an accessible name.
	 */
	const paneTitleRepeatsTab = (headingTag: string): boolean =>
		adminPaneTitleRepeatsTab(headingTag, tab, (key) => $t(key));
	let admin = $state<boolean | null>(null);
	let adminErr = $state('');

	// `SettingRow` reads the Settings page context; Admin has no account to
	// autosave, so it gets an inert one (nothing is ever searching here).
	setSettingsPage(new SettingsPageState(() => null));

	// Set when the waffle admin grant dies on a scope 422 (?scopes_declined=a,b,c).
	const scopesDeclined = $derived(page.url.searchParams.get('scopes_declined'));

	/** The signed-in server's admin dialect, and what an admin may do on it. */
	const family = $derived.by(() => {
		void $auth.mastodonServerUri;
		return adminFamilyOf(getAdminSNS());
	});
	const caps = $derived(adminCapabilities(family));

	// Accounts tab. `q` is the area filter's live text and narrows the loaded
	// rows at once; `appliedQ` is what it settles to, which is what the server
	// is asked (when the server can narrow that text honestly).
	let q = $state('');
	let appliedQ = $state('');
	let origin = $state<AccountOrigin>('local');
	let accounts = $state<AdminAccount[]>([]);
	let nextCursor = $state<string | null>(null);
	let accountsLoading = $state(false);
	let moreLoading = $state(false);
	let accountsErr = $state('');
	let loadSeq = 0;
	let pagesPulled = 0;
	/** A server that only matches whole values makes the filter walk the pages. */
	const MAX_FILTER_PAGES = 10;

	// Instance tab
	let instance = $state<InstanceSettings | null>(null);
	let instanceTitle = $state('');
	let instanceShort = $state('');
	let instanceDesc = $state('');
	let instanceLoading = $state(false);
	let instanceSaving = $state(false);
	let instanceMsg = $state('');
	let instanceErr = $state('');

	const insufficientScopeAccounts = $derived(isInsufficientScopeMessage(accountsErr) || accountsErr === 'insufficient_scope');
	const insufficientScopeInstance = $derived(isInsufficientScopeMessage(instanceErr) || instanceErr === 'insufficient_scope');

	const roleLabel = (role: AdminRole): string =>
		$t(
			role === 'admin'
				? I18nTags.admin.role_admin
				: role === 'moderator'
					? I18nTags.admin.role_moderator
					: I18nTags.admin.role_user
		);

	/** The three roles, in ascending order, with translated sentence-case labels. */
	const roleOptions = $derived<{ value: AdminRole; label: string }[]>([
		{ value: 'user', label: roleLabel('user') },
		{ value: 'moderator', label: roleLabel('moderator') },
		{ value: 'admin', label: roleLabel('admin') }
	]);

	const originOptions = $derived<{ value: AccountOrigin; label: string }[]>([
		{ value: 'local', label: $t(I18nTags.admin.origin_local) },
		{ value: 'remote', label: $t(I18nTags.admin.origin_remote) }
	]);

	/** Rows the filter keeps: the typed text against name, handle and domain. */
	const visibleAccounts = $derived(accounts.filter((a) => accountMatches(a, q)));

	function relogin(): void {
		auth.clearAuth();
		location.href = '/login';
	}

	$effect(() => {
		if (!isAuthenticated) { admin = null; return; }
		admin = null;
		isAdmin().then((v) => (admin = v)).catch((e) => { adminErr = e instanceof Error ? e.message : String(e); admin = false; });
	});

	async function loadAccounts(reset: boolean): Promise<void> {
		const seq = ++loadSeq;
		const cursor = reset ? null : nextCursor;
		if (reset) { accountsLoading = true; nextCursor = null; pagesPulled = 0; }
		else moreLoading = true;
		accountsErr = '';
		try {
			const result = await listAdminAccounts({ q: appliedQ, origin, cursor });
			if (seq !== loadSeq) return;
			const have = new Set(reset ? [] : accounts.map((a) => a.id));
			accounts = [...(reset ? [] : accounts), ...result.accounts.filter((a) => !have.has(a.id))];
			nextCursor = result.next;
		} catch (e) {
			if (seq !== loadSeq) return;
			accountsErr = e instanceof Error ? e.message : String(e);
		} finally {
			if (seq === loadSeq) { accountsLoading = false; moreLoading = false; }
		}
	}

	async function loadInstance(): Promise<void> {
		instanceLoading = true; instanceErr = ''; instanceMsg = '';
		try {
			const info = await loadInstanceSettings();
			instance = info;
			instanceTitle = info.title;
			instanceShort = info.shortDescription;
			instanceDesc = info.description;
		} catch (e) { instanceErr = e instanceof Error ? e.message : String(e); }
		finally { instanceLoading = false; }
	}

	// Narrow as you type, one settle per pause rather than per keystroke. An
	// emptied filter (cleared, closed, or left with the tab) applies at once.
	$effect(() => {
		// The row closes with its pane, so its text must not outlive it.
		if (tab !== 'accounts') q = '';
		const next = q;
		if (!next) { appliedQ = ''; return; }
		const timer = setTimeout(() => (appliedQ = next), 300);
		return () => clearTimeout(timer);
	});

	/**
	 * The request the list is currently asking for. The load effect depends on
	 * this string, so it re-runs exactly when the server would be asked
	 * something different: a new origin, or filter text the server can use
	 * (GoToSocial ignores plain words, so typing one costs no request).
	 */
	const accountsRequest = $derived(buildAccountsRequest(family, { q: appliedQ, origin }));

	$effect(() => {
		if (admin !== true || tab !== 'accounts') return;
		void accountsRequest;
		untrack(() => void loadAccounts(true));
	});

	// A server that matches whole values only cannot narrow plain words itself,
	// so while a filter is typed the loaded rows are narrowed here and the next
	// pages are pulled (bounded) until it has seen the whole list.
	$effect(() => {
		if (admin !== true || tab !== 'accounts') return;
		if (caps.serverFilterIsPartial || !appliedQ.trim()) return;
		if (!nextCursor || accountsLoading || moreLoading || pagesPulled >= MAX_FILTER_PAGES) return;
		pagesPulled++;
		untrack(() => void loadAccounts(false));
	});

	$effect(() => {
		if (admin === true && tab === 'instance') untrack(() => void loadInstance());
	});

	async function saveInstance(): Promise<void> {
		instanceMsg = ''; instanceErr = ''; instanceSaving = true;
		try {
			await updateInstance({ title: instanceTitle, shortDescription: instanceShort, description: instanceDesc });
			instanceMsg = $t(I18nTags.admin.instance_saved);
		} catch (e) { instanceErr = e instanceof Error ? e.message : String(e); }
		finally { instanceSaving = false; }
	}

	async function onRoleChange(acct: AdminAccount, role: AdminRole): Promise<void> {
		accountsErr = '';
		try {
			await setAccountRole(acct, role);
			accounts = accounts.map((a) => (a.id === acct.id ? { ...a, role } : a));
		} catch (e) {
			accountsErr = e instanceof Error ? e.message : String(e);
		}
	}

	async function onSuspend(acct: AdminAccount): Promise<void> {
		accountsErr = '';
		try {
			const suspend = !acct.suspended;
			await setAccountSuspended(acct, suspend);
			accounts = accounts.map((a) => (a.id === acct.id ? { ...a, suspended: suspend } : a));
		} catch (e) {
			accountsErr = e instanceof Error ? e.message : String(e);
		}
	}
</script>

<svelte:head><title>{$t(I18nTags.admin.title)}, {APP_NAME}</title></svelte:head>

<div class="page-frame page-frame--grid admin">
	<PageHeader description={$t(I18nTags.pageCopy.admin_sub)} />

	{#if scopesDeclined}
		<div class="declined">
			<Notice tone="warning">
				{$t(I18nTags.oauth.scopes_declined, { scopes: scopesDeclined })}
			</Notice>
		</div>
	{/if}

	{#if !isAuthenticated}
		<EmptyState tone="signedOut" title={$t(I18nTags.admin.sign_in_hint)} />
	{:else if admin === null}
		<EmptyState tone="loading" title={$t(I18nTags.admin.instance_loading)} />
	{:else if admin === false}
		<div class="card-surface panel forbidden">
			<span class="material-symbols-outlined forbidden-icon" aria-hidden="true">block</span>
			<p class="forbidden-title">{$t(I18nTags.admin.forbidden)}</p>
			<p class="panel-sub">{$t(I18nTags.admin.forbidden_hint)}</p>
			{#if adminErr}<p class="err">{adminErr}</p>{/if}
		</div>
	{:else if tab === 'accounts'}
		<AreaFilter area="admin" bind:query={q} />
		<section class="card-surface panel" aria-labelledby="admin-accounts-title">
			<header
				class="panel-header"
				class:repeats-tab={paneTitleRepeatsTab(I18nTags.admin.tab_accounts)}
			>
				<h2 class="panel-title" id="admin-accounts-title">{$t(I18nTags.admin.tab_accounts)}</h2>
			</header>
			<div class="acct-toolbar">
				<SelectMenu
					value={origin}
					options={originOptions}
					onchange={(next) => (origin = next)}
					ariaLabel={$t(I18nTags.admin.origin_label)}
					align="left"
				/>
			</div>
			{#if accountsLoading}
				<EmptyState tone="loading" title={$t(I18nTags.admin.accounts_loading)} compact />
			{:else if insufficientScopeAccounts}
				<div class="scope-block">
					<p class="err">{$t(I18nTags.admin.insufficient_scope)}</p>
					<p class="panel-sub">{$t(I18nTags.admin.insufficient_scope_hint)}</p>
					<button class="secondary-action" onclick={relogin}>{$t(I18nTags.admin.relogin)}</button>
				</div>
			{:else if accountsErr && accounts.length === 0}
				<p class="err">{accountsErr}</p>
			{:else if visibleAccounts.length === 0 && !nextCursor}
				<EmptyState
					icon="person_search"
					title={$t(I18nTags.admin.accounts_empty)}
					description={$t(I18nTags.pageCopy.empty_accounts_hint)}
					compact
				/>
			{:else}
				{#if accountsErr}<p class="err">{accountsErr}</p>{/if}
				<ul class="acct-list">
					{#each visibleAccounts as acct (acct.id)}
						<li class="acct-row">
							{#if acct.avatar}<img class="avatar" src={acct.avatar} alt="" />{:else}<span class="avatar" aria-hidden="true"></span>{/if}
							<span class="acct-name">{acct.displayName}</span>
							<span class="acct-handle">{acct.handle}</span>
							{#if acct.system}<span class="badge">{$t(I18nTags.admin.accounts_system)}</span>{/if}
							{#if acct.role !== 'user'}<span class="badge">{roleLabel(acct.role)}</span>{/if}
							{#if acct.locked}<span class="badge locked">{$t(I18nTags.admin.accounts_locked)}</span>{/if}
							{#if acct.suspended}<span class="badge">{$t(I18nTags.admin.accounts_suspended)}</span>{/if}
							{#if !acct.system}
								{#if caps.canSetRole && !acct.domain}
									<SelectMenu
										value={acct.role}
										options={roleOptions}
										onchange={(next) => void onRoleChange(acct, next)}
										ariaLabel={$t(I18nTags.admin.accounts_role)}
										align="left"
									/>
								{/if}
								{#if !acct.suspended || caps.canUnsuspend}
									<button class="secondary-action small" onclick={() => onSuspend(acct)}
										>{acct.suspended
											? $t(I18nTags.admin.accounts_unsuspend)
											: $t(I18nTags.admin.accounts_suspend)}</button
									>
								{/if}
							{/if}
						</li>
					{/each}
				</ul>
				{#if nextCursor}
					<button
						class="load-more secondary-action"
						type="button"
						disabled={moreLoading}
						onclick={() => void loadAccounts(false)}
					>
						{$t(moreLoading ? I18nTags.admin.accounts_loading_more : I18nTags.admin.accounts_load_more)}
					</button>
				{/if}
			{/if}
		</section>
	{:else}
		<section class="card-surface panel" aria-labelledby="admin-instance-title">
			<header
				class="panel-header"
				class:repeats-tab={paneTitleRepeatsTab(I18nTags.admin.instance_title)}
			>
				<h2 class="panel-title" id="admin-instance-title">{$t(I18nTags.admin.instance_title)}</h2>
			</header>
			{#if instanceLoading}
				<EmptyState tone="loading" title={$t(I18nTags.admin.instance_loading)} compact />
			{:else if insufficientScopeInstance}
				<div class="scope-block">
					<p class="err">{$t(I18nTags.admin.insufficient_scope)}</p>
					<p class="panel-sub">{$t(I18nTags.admin.insufficient_scope_hint)}</p>
					<button class="secondary-action" onclick={relogin}>{$t(I18nTags.admin.relogin)}</button>
				</div>
			{:else if instance}
				{@const registrationsOn = instance.registrations === true}
				{@const approvalOn = instance.approvalRequired === true}
				{#if !caps.canEditInstance}
					<Notice tone="info">{$t(I18nTags.admin.instance_readonly)}</Notice>
				{/if}
				<SettingRow id="admin.instance.title" label={$t(I18nTags.admin.instance_name)} stacked disabled={!caps.canEditInstance}>
					{#snippet control({ labelId })}
						<input
							class="field-input"
							name="instance_title"
							aria-labelledby={labelId}
							bind:value={instanceTitle}
							disabled={!caps.canEditInstance}
						/>
					{/snippet}
				</SettingRow>
				<SettingRow id="admin.instance.short" label={$t(I18nTags.admin.instance_short_description)} stacked disabled={!caps.canEditInstance}>
					{#snippet control({ labelId })}
						<textarea
							class="field-input"
							name="instance_short_description"
							aria-labelledby={labelId}
							bind:value={instanceShort}
							rows={2}
							disabled={!caps.canEditInstance}
						></textarea>
					{/snippet}
				</SettingRow>
				{#if caps.canEditInstance || instanceDesc}
					<SettingRow id="admin.instance.description" label={$t(I18nTags.admin.instance_description)} stacked disabled={!caps.canEditInstance}>
						{#snippet control({ labelId })}
							<textarea
								class="field-input"
								name="instance_description"
								aria-labelledby={labelId}
								bind:value={instanceDesc}
								rows={4}
								disabled={!caps.canEditInstance}
							></textarea>
						{/snippet}
					</SettingRow>
				{/if}
				<!-- Neither switch can ever be changed from here: no server exposes
				     registration settings through its API, so they show the
				     server's real state, greyed, with the reason in view. -->
				{#if instance.registrations !== null}
					<SettingRow
						id="admin.instance.registrations"
						label={$t(I18nTags.admin.instance_registrations)}
						disabled
						reason={$t(I18nTags.admin.instance_registrations_reason)}
					>
						{#snippet control({ labelId, describedBy })}
							<Switch checked={registrationsOn} disabled labelledby={labelId} describedby={describedBy} onchange={() => {}} />
						{/snippet}
					</SettingRow>
				{/if}
				{#if instance.approvalRequired !== null}
					<SettingRow
						id="admin.instance.approval"
						label={$t(I18nTags.admin.instance_approval)}
						disabled
						reason={$t(I18nTags.admin.instance_registrations_reason)}
					>
						{#snippet control({ labelId, describedBy })}
							<Switch checked={approvalOn} disabled labelledby={labelId} describedby={describedBy} onchange={() => {}} />
						{/snippet}
					</SettingRow>
				{/if}
				{#if caps.canEditInstance}
					<button class="primary-action area-settings-bg-color" disabled={instanceSaving} onclick={saveInstance}
						>{$t(I18nTags.admin.instance_save)}</button
					>
				{/if}
				{#if instanceMsg}<p class="ok">{instanceMsg}</p>{/if}
				{#if instanceErr}<p class="err">{instanceErr}</p>{/if}
			{:else if instanceErr}
				<p class="err">{instanceErr}</p>
			{/if}
		</section>
	{/if}
</div>

<style>
	/* The frame owns the 1080px measure and the 20px first step; only
	   the tail is this page's own. */
	.admin {
		padding-bottom: 40px;
	}
	.declined {
		margin-bottom: 16px;
	}

	/* Sections are the Settings group tile (SettingsGroup.svelte): same chrome,
	   same title/sub scale, so the two Workspace pages read as one page shape. */
	.panel {
		padding: 14px 16px 12px;
		margin-bottom: 12px;
	}
	.panel:last-child {
		margin-bottom: 0;
	}
	.panel-header {
		margin-bottom: 8px;
	}
	/* The heading restates the Menubar tab, so it is out of sight instead of
	   said twice: the section's `aria-labelledby` still names the pane with it,
	   and a header with nothing visible contributes no gap. */
	.panel-header.repeats-tab {
		margin-bottom: 0;
	}
	.panel-header.repeats-tab .panel-title {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}
	.panel-title {
		margin: 0;
		font-size: var(--type-section-size);
		line-height: var(--type-section-leading);
		font-weight: 700;
		color: var(--text);
	}
	.panel-sub {
		margin: 2px 0 0;
		font-size: var(--type-small-size);
		line-height: var(--type-small-leading);
		color: var(--secondary-text);
	}
	.forbidden {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		text-align: center;
	}
	.forbidden-icon {
		font-size: var(--icon-feature);
		color: var(--secondary-text);
	}
	.forbidden-title {
		margin: 0;
		font-size: var(--type-section-size);
		font-weight: 700;
		color: var(--text);
	}

	.field-input {
		flex: 1;
		width: 100%;
		box-sizing: border-box;
		min-width: 0;
		padding: 8px 10px;
		border: 1px solid var(--border-color);
		border-radius: 4px;
		background: var(--input-bg);
		color: var(--text);
		font-family: var(--font-family);
		font-size: var(--type-button-size);
	}
	.field-input:focus-visible {
		outline: 2px solid var(--area-settings-ink, var(--primary));
		outline-offset: -2px;
	}

	/* An account row is a row, not a card: the list already sits on one. */
	.acct-list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.acct-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		padding: 8px 0;
		border-top: 1px solid color-mix(in srgb, var(--border-color) 60%, transparent);
	}
	.acct-row:first-child {
		border-top: none;
	}
	.avatar {
		width: 32px;
		height: 32px;
		border-radius: 50%;
	}
	.acct-name {
		font-weight: 600;
		color: var(--text);
		font-size: var(--type-button-size);
	}
	.acct-handle {
		font-size: var(--type-small-size);
		color: var(--secondary-text);
	}
	.badge {
		font-size: var(--type-small-size);
		padding: 2px 6px;
		border-radius: 4px;
		background: color-mix(in srgb, var(--text) 8%, transparent);
		color: var(--text);
	}
	.badge.locked {
		background: color-mix(in srgb, var(--area-settings-ink, var(--primary)) 12%, transparent);
		color: var(--area-settings-ink, var(--primary));
	}

	.acct-toolbar {
		display: flex;
		justify-content: flex-end;
		margin-bottom: 8px;
	}
	.load-more {
		display: block;
		margin: 16px auto 0;
	}
	.avatar {
		flex-shrink: 0;
		background: color-mix(in srgb, var(--text) 8%, transparent);
	}
	textarea.field-input {
		resize: vertical;
	}
	.panel > .primary-action {
		margin-top: 12px;
	}
	.field-input:disabled {
		cursor: not-allowed;
	}
	.small {
		padding: 4px 10px;
		font-size: var(--type-body-size);
	}
	.scope-block {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 8px;
		margin-top: 12px;
	}
	.err {
		margin: 8px 0 0;
		color: var(--error);
		font-size: var(--type-button-size);
	}
	.ok {
		margin: 8px 0 0;
		color: var(--success);
		font-size: var(--type-button-size);
	}
</style>
