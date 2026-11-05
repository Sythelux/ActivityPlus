<script lang="ts">
	import { page } from '$app/state';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { adminPaneTitleRepeatsTab, adminTabOf } from '$lib/adminTabs';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Notice from '$lib/components/Notice.svelte';
	import SelectMenu from '$lib/components/SelectMenu.svelte';
	import {
		isAdmin,
		isInsufficientScopeMessage,
		getInstanceInfo,
		updateInstance,
		listAdminAccounts,
		performAdminAction,
		setAccountRole,
		toggleLocked,
		getFeatureToggles,
		setFeatureToggle,
		type AdminAccount,
		type AdminRole
	} from '$lib/api/admin';

	/**
	 * `/admin` (issue #105, Workspace since #128 Step 2). Admin is a Workspace
	 * page and works like Settings: one frame with the grid measure, card
	 * surfaces, the shared action recipe in the Settings hue, and the three
	 * panes as Menubar query tabs (`$lib/adminTabs`) rather than a fourth tab
	 * chrome inside the page.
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

	// Set when the waffle admin grant dies on a scope 422 (?scopes_declined=a,b,c).
	const scopesDeclined = $derived(page.url.searchParams.get('scopes_declined'));

	// Accounts tab
	let q = $state('');
	let accounts = $state<AdminAccount[]>([]);
	let accountsLoading = $state(false);
	let accountsErr = $state('');

	// Instance tab
	let instanceTitle = $state('');
	let instanceDesc = $state('');
	let registrations = $state(true);
	let approvalRequired = $state(false);
	let instanceLoading = $state(false);
	let instanceMsg = $state('');
	let instanceErr = $state('');

	// Features tab
	let features = $state<{ registrations: boolean; approval_required: boolean } | null>(null);
	let featuresErr = $state('');
	let locked = $state(false);

	const insufficientScopeAccounts = $derived(isInsufficientScopeMessage(accountsErr) || accountsErr === 'insufficient_scope');
	const insufficientScopeInstance = $derived(isInsufficientScopeMessage(instanceErr) || instanceErr === 'insufficient_scope');
	const insufficientScopeFeatures = $derived(isInsufficientScopeMessage(featuresErr) || featuresErr === 'insufficient_scope');

	/** The three server roles, in ascending order (labels are the raw values). */
	const roleOptions: { value: AdminRole; label: string }[] = [
		{ value: 'user', label: 'user' },
		{ value: 'moderator', label: 'moderator' },
		{ value: 'admin', label: 'admin' }
	];

	function relogin(): void {
		auth.clearAuth();
		location.href = '/login';
	}

	$effect(() => {
		if (!isAuthenticated) { admin = null; return; }
		admin = null;
		isAdmin().then((v) => (admin = v)).catch((e) => { adminErr = e instanceof Error ? e.message : String(e); admin = false; });
	});

	async function loadAccounts(): Promise<void> {
		accountsLoading = true; accountsErr = '';
		try { accounts = await listAdminAccounts({ q: q.trim() || undefined }); }
		catch (e) { accountsErr = e instanceof Error ? e.message : String(e); }
		finally { accountsLoading = false; }
	}

	async function loadInstance(): Promise<void> {
		instanceLoading = true; instanceErr = '';
		try {
			const info = await getInstanceInfo();
			instanceTitle = (info as unknown as { title?: string }).title ?? '';
			instanceDesc = (info as unknown as { description?: string }).description ?? '';
			const regs = (info as unknown as { registrations?: { enabled?: boolean; approval_required?: boolean } }).registrations;
			if (typeof regs === 'object' && regs) {
				registrations = Boolean(regs.enabled);
				approvalRequired = Boolean(regs.approval_required);
			}
			features = await getFeatureToggles();
			locked = Boolean($auth.currentUserAccount?.locked);
		} catch (e) { instanceErr = e instanceof Error ? e.message : String(e); }
		finally { instanceLoading = false; }
	}

	$effect(() => {
		if (admin !== true) return;
		if (tab === 'accounts') loadAccounts();
		if (tab === 'instance' || tab === 'features') loadInstance();
	});

	async function saveInstance(): Promise<void> {
		instanceMsg = ''; instanceErr = '';
		try {
			await updateInstance({ title: instanceTitle, description: instanceDesc, registrations, approval_required: approvalRequired });
			instanceMsg = $t(I18nTags.admin.instance_saved);
		} catch (e) { instanceErr = e instanceof Error ? e.message : String(e); }
	}

	async function onToggleFeature(key: 'registrations' | 'approval_required', val: boolean): Promise<void> {
		featuresErr = '';
		try { await setFeatureToggle(key, val); if (features) features = { ...features, [key]: val }; }
		catch (e) { featuresErr = e instanceof Error ? e.message : String(e); }
	}

	async function onRoleChange(acct: AdminAccount, role: AdminRole): Promise<void> {
		accountsErr = '';
		try {
			await setAccountRole(acct.id, role);
			accounts = accounts.map((a) => (a.id === acct.id ? { ...a, role } : a));
		} catch (e) {
			accountsErr = e instanceof Error ? e.message : String(e);
		}
	}

	async function onSuspend(acct: AdminAccount): Promise<void> {
		accountsErr = '';
		try {
			const suspend = !acct.suspended;
			await performAdminAction(acct.id, suspend ? 'suspend' : 'unsuspend');
			accounts = accounts.map((a) => (a.id === acct.id ? { ...a, suspended: suspend } : a));
		} catch (e) {
			accountsErr = e instanceof Error ? e.message : String(e);
		}
	}

	async function onToggleLocked(): Promise<void> {
		featuresErr = '';
		try {
			const next = !locked;
			const updated = await toggleLocked(next);
			locked = Boolean(updated.locked);
			auth.setCurrentUserAccount(updated);
		} catch (e) {
			featuresErr = e instanceof Error ? e.message : String(e);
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
		<section class="card-surface panel" aria-labelledby="admin-accounts-title">
			<header
				class="panel-header"
				class:repeats-tab={paneTitleRepeatsTab(I18nTags.admin.tab_accounts)}
			>
				<h2 class="panel-title" id="admin-accounts-title">{$t(I18nTags.admin.tab_accounts)}</h2>
			</header>
			<div class="search-row">
				<input
					class="field-input"
					name="account_query"
					placeholder={$t(I18nTags.admin.accounts_search_placeholder)}
					aria-label={$t(I18nTags.admin.accounts_search_aria)}
					bind:value={q}
					onkeydown={(e) => e.key === 'Enter' && loadAccounts()}
				/>
				<button class="primary-action area-settings-bg-color" onclick={loadAccounts}
					>{$t(I18nTags.admin.accounts_search_btn)}</button
				>
			</div>
			{#if accountsLoading}
				<EmptyState tone="loading" title={$t(I18nTags.admin.accounts_loading)} compact />
			{:else if insufficientScopeAccounts}
				<div class="scope-block">
					<p class="err">{$t(I18nTags.admin.insufficient_scope)}</p>
					<p class="panel-sub">{$t(I18nTags.admin.insufficient_scope_hint)}</p>
					<button class="secondary-action" onclick={relogin}>{$t(I18nTags.admin.relogin)}</button>
				</div>
			{:else if accountsErr}
				<p class="err">{accountsErr}</p>
			{:else if accounts.length === 0}
				<EmptyState
					icon="person_search"
					title={$t(I18nTags.admin.accounts_empty)}
					description={$t(I18nTags.pageCopy.empty_accounts_hint)}
					compact
				/>
			{:else}
				<ul class="acct-list">
					{#each accounts as acct (acct.id)}
						<li class="acct-row">
							<img class="avatar" src={acct.avatar} alt="" />
							<span class="acct-name">{acct.display_name || acct.username}</span>
							<span class="acct-handle">@{acct.acct}</span>
							<span class="badge">{acct.role ?? 'user'}</span>
							{#if acct.locked}<span class="badge locked">{$t(I18nTags.admin.accounts_locked)}</span>{/if}
							<SelectMenu
								value={acct.role ?? 'user'}
								options={roleOptions}
								onchange={(next) => void onRoleChange(acct, next)}
								ariaLabel={$t(I18nTags.admin.accounts_role)}
								align="left"
							/>
							<button class="secondary-action small" onclick={() => onSuspend(acct)}
								>{acct.suspended
									? $t(I18nTags.admin.accounts_unsuspend)
									: $t(I18nTags.admin.accounts_suspend)}</button
							>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{:else if tab === 'instance'}
		<section class="card-surface panel" aria-labelledby="admin-instance-title">
			<header
				class="panel-header"
				class:repeats-tab={paneTitleRepeatsTab(I18nTags.admin.instance_title)}
			>
				<h2 class="panel-title" id="admin-instance-title">{$t(I18nTags.admin.instance_title)}</h2>
			</header>
			{#if instanceLoading}
				<EmptyState tone="loading" title={$t(I18nTags.admin.instance_loading)} compact />
			{:else}
				<label class="field"><span>Title</span><input class="field-input" name="instance_title" bind:value={instanceTitle} /></label>
				<label class="field"
					><span>Description</span><textarea class="field-input" name="instance_description" bind:value={instanceDesc} rows={3}
					></textarea></label
				>
				<label class="check"
					><input type="checkbox" name="registrations" bind:checked={registrations} />
					{$t(I18nTags.admin.instance_registrations)}</label
				>
				<label class="check"
					><input type="checkbox" name="approval_required" bind:checked={approvalRequired} />
					{$t(I18nTags.admin.instance_approval)}</label
				>
				<button class="primary-action area-settings-bg-color" onclick={saveInstance}
					>{$t(I18nTags.admin.instance_save)}</button
				>
				{#if instanceMsg}<p class="ok">{instanceMsg}</p>{/if}
				{#if insufficientScopeInstance}
					<div class="scope-block">
						<p class="err">{$t(I18nTags.admin.insufficient_scope)}</p>
						<p class="panel-sub">{$t(I18nTags.admin.insufficient_scope_hint)}</p>
						<button class="secondary-action" onclick={relogin}>{$t(I18nTags.admin.relogin)}</button>
					</div>
				{:else if instanceErr}
					<p class="err">{instanceErr}</p>
				{/if}
			{/if}
		</section>
	{:else}
		<section class="card-surface panel" aria-labelledby="admin-features-title">
			<header
				class="panel-header"
				class:repeats-tab={paneTitleRepeatsTab(I18nTags.admin.features_title)}
			>
				<h2 class="panel-title" id="admin-features-title">{$t(I18nTags.admin.features_title)}</h2>
				<p class="panel-sub">{$t(I18nTags.admin.features_hint)}</p>
			</header>
			<label class="check"
				><input
					type="checkbox"
					name="registrations"
					checked={features?.registrations ?? registrations}
					onchange={(e) => onToggleFeature('registrations', (e.currentTarget as HTMLInputElement).checked)}
				/>
				{$t(I18nTags.admin.instance_registrations)}</label
			>
			<label class="check"
				><input
					type="checkbox"
					name="approval_required"
					checked={features?.approval_required ?? approvalRequired}
					onchange={(e) => onToggleFeature('approval_required', (e.currentTarget as HTMLInputElement).checked)}
				/>
				{$t(I18nTags.admin.instance_approval)}</label
			>
			<label class="check"
				><input type="checkbox" name="locked" checked={locked} onchange={onToggleLocked} />
				{$t(I18nTags.admin.locked_toggle)}</label
			>
			<p class="panel-sub">{$t(I18nTags.admin.locked_hint)}</p>
			{#if insufficientScopeFeatures}
				<div class="scope-block">
					<p class="err">{$t(I18nTags.admin.insufficient_scope)}</p>
					<p class="panel-sub">{$t(I18nTags.admin.insufficient_scope_hint)}</p>
					<button class="secondary-action" onclick={relogin}>{$t(I18nTags.admin.relogin)}</button>
				</div>
			{:else if featuresErr}
				<p class="err">{featuresErr}</p>
			{/if}
		</section>
	{/if}
</div>

<style>
	/* The frame owns the 1080px measure and the 20px first step (#128); only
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

	.search-row {
		display: flex;
		gap: 8px;
		margin-bottom: 12px;
	}
	.field-input {
		flex: 1;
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

	.field {
		display: flex;
		flex-direction: column;
		gap: 4px;
		margin-bottom: 10px;
		color: var(--text);
		font-size: var(--type-button-size);
	}
	.check {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 8px 0;
		color: var(--text);
		font-size: var(--icon-inline);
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
