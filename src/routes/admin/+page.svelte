<script lang="ts">
	import { page } from '$app/state';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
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

	const isAuthenticated = $derived(Boolean($auth.accessToken));
	let admin = $state<boolean | null>(null);
	let adminErr = $state('');
	let tab = $state<'accounts' | 'instance' | 'features'>('accounts');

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

<main class="admin">
	<PageHeader description={$t(I18nTags.pageCopy.admin_sub)} />

	{#if scopesDeclined}
		<p class="err scope-declined" role="alert">
			{$t(I18nTags.oauth.scopes_declined, { scopes: scopesDeclined })}
		</p>
	{/if}

	{#if !isAuthenticated}
		<EmptyState tone="signedOut" title={$t(I18nTags.admin.sign_in_hint)} />
	{:else if admin === null}
		<EmptyState tone="loading" title={$t(I18nTags.admin.instance_loading)} />
	{:else if admin === false}
		<div class="card dialog-theme-bg-color forbidden">
			<span class="material-icons">block</span>
			<p>{$t(I18nTags.admin.forbidden)}</p>
			<p class="secondary-read-text-color">{$t(I18nTags.admin.forbidden_hint)}</p>
			{#if adminErr}<p class="err">{adminErr}</p>{/if}
		</div>
	{:else}
		<div class="tabs" role="tablist">
			<button role="tab" aria-selected={tab==='accounts'} class:active={tab==='accounts'} onclick={() => tab='accounts'}>{$t(I18nTags.admin.tab_accounts)}</button>
			<button role="tab" aria-selected={tab==='instance'} class:active={tab==='instance'} onclick={() => tab='instance'}>{$t(I18nTags.admin.tab_instance)}</button>
			<button role="tab" aria-selected={tab==='features'} class:active={tab==='features'} onclick={() => tab='features'}>{$t(I18nTags.admin.tab_features)}</button>
		</div>

		{#if tab === 'accounts'}
			<section class="card dialog-theme-bg-color">
				<div class="search-row">
					<input placeholder={$t(I18nTags.admin.accounts_search_placeholder)} aria-label={$t(I18nTags.admin.accounts_search_aria)} bind:value={q} onkeydown={(e) => e.key==='Enter' && loadAccounts()} />
					<button class="btn" onclick={loadAccounts}>{$t(I18nTags.admin.accounts_search_btn)}</button>
				</div>
				{#if accountsLoading}<EmptyState tone="loading" title={$t(I18nTags.admin.accounts_loading)} compact />
				{:else if insufficientScopeAccounts}
					<div class="card">
						<p class="err">{$t(I18nTags.admin.insufficient_scope)}</p>
						<p class="hint secondary-read-text-color">{$t(I18nTags.admin.insufficient_scope_hint)}</p>
						<button class="btn" onclick={relogin}>{$t(I18nTags.admin.relogin)}</button>
					</div>
				{:else if accountsErr}<p class="err">{accountsErr}</p>
				{:else if accounts.length===0}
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
								<span class="acct-handle secondary-read-text-color">@{acct.acct}</span>
								<span class="badge">{acct.role ?? 'user'}</span>
								{#if acct.locked}<span class="badge locked">{$t(I18nTags.admin.accounts_locked)}</span>{/if}
								<SelectMenu
									value={acct.role ?? 'user'}
									options={roleOptions}
									onchange={(next) => void onRoleChange(acct, next)}
									ariaLabel={$t(I18nTags.admin.accounts_role)}
									align="left"
								/>
								<button class="btn small" onclick={() => onSuspend(acct)}>{acct.suspended ? $t(I18nTags.admin.accounts_unsuspend) : $t(I18nTags.admin.accounts_suspend)}</button>
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		{:else if tab === 'instance'}
			<section class="card dialog-theme-bg-color">
				<h2>{$t(I18nTags.admin.instance_title)}</h2>
				{#if instanceLoading}<EmptyState tone="loading" title={$t(I18nTags.admin.instance_loading)} compact />
				{:else}
					<label class="field"><span>Title</span><input bind:value={instanceTitle} /></label>
					<label class="field"><span>Description</span><textarea bind:value={instanceDesc} rows={3}></textarea></label>
					<label class="check"><input type="checkbox" bind:checked={registrations} /> {$t(I18nTags.admin.instance_registrations)}</label>
					<label class="check"><input type="checkbox" bind:checked={approvalRequired} /> {$t(I18nTags.admin.instance_approval)}</label>
					<button class="btn" onclick={saveInstance}>{$t(I18nTags.admin.instance_save)}</button>
					{#if instanceMsg}<p class="ok">{instanceMsg}</p>{/if}
					{#if insufficientScopeInstance}
						<div class="card">
							<p class="err">{$t(I18nTags.admin.insufficient_scope)}</p>
							<p class="hint secondary-read-text-color">{$t(I18nTags.admin.insufficient_scope_hint)}</p>
							<button class="btn" onclick={relogin}>{$t(I18nTags.admin.relogin)}</button>
						</div>
					{:else if instanceErr}<p class="err">{instanceErr}</p>{/if}
				{/if}
			</section>
		{:else}
			<section class="card dialog-theme-bg-color">
				<h2>{$t(I18nTags.admin.features_title)}</h2>
				<p class="hint secondary-read-text-color">{$t(I18nTags.admin.features_hint)}</p>
				<label class="check"><input type="checkbox" checked={features?.registrations ?? registrations} onchange={(e) => onToggleFeature('registrations', (e.currentTarget as HTMLInputElement).checked)} /> {$t(I18nTags.admin.instance_registrations)}</label>
				<label class="check"><input type="checkbox" checked={features?.approval_required ?? approvalRequired} onchange={(e) => onToggleFeature('approval_required', (e.currentTarget as HTMLInputElement).checked)} /> {$t(I18nTags.admin.instance_approval)}</label>
				<label class="check"><input type="checkbox" checked={locked} onchange={onToggleLocked} /> {$t(I18nTags.admin.locked_toggle)}</label>
				<p class="hint secondary-read-text-color">{$t(I18nTags.admin.locked_hint)}</p>
				{#if insufficientScopeFeatures}
					<div class="card">
						<p class="err">{$t(I18nTags.admin.insufficient_scope)}</p>
						<p class="hint secondary-read-text-color">{$t(I18nTags.admin.insufficient_scope_hint)}</p>
						<button class="btn" onclick={relogin}>{$t(I18nTags.admin.relogin)}</button>
					</div>
				{:else if featuresErr}<p class="err">{featuresErr}</p>{/if}
			</section>
		{/if}
	{/if}
</main>

<style>
	.admin{max-width:720px;margin:0 auto;padding:20px;}
	.card{border:1px solid var(--border-color);border-radius:2px;box-shadow:0 1px 4px rgba(0,0,0,.14);padding:16px;margin-bottom:16px;}
	.forbidden{display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;}
	.tabs{display:flex;gap:8px;margin-bottom:12px;}
	.tabs button{padding:8px 16px;border:1px solid var(--border-color);background:var(--dialog-bg);color:var(--text);cursor:pointer;border-radius:4px;font-family:var(--font-family);}
	.tabs button.active{background:color-mix(in srgb, var(--primary) 12%, var(--dialog-bg));color:var(--primary);border-color:var(--primary);}
	.search-row{display:flex;gap:8px;margin-bottom:12px;}
	.search-row input{flex:1;padding:8px 10px;border:1px solid var(--border-color);border-radius:4px;background:var(--dialog-bg);color:var(--text);font-family:var(--font-family);}
	.btn{padding:8px 16px;border:1px solid var(--border-color);border-radius:4px;background:var(--primary);color:var(--alternate-text);cursor:pointer;font-family:var(--font-family);font-weight:600;}
	.btn.small{padding:4px 10px;font-size:13px;}
	.hint{font-size:14px;}
	.err{color:var(--error);font-size:14px;}
	.scope-declined{margin:0 0 12px;padding:10px 12px;border:1px solid var(--error);border-radius:2px;background:color-mix(in srgb, var(--error) 8%, transparent);}
	.ok{color:var(--success);font-size:14px;}
	.acct-list{list-style:none;margin:0;padding:0;}
	.acct-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 0;border-top:1px solid color-mix(in srgb, var(--border-color) 60%, transparent);}
	.acct-row:first-child{border-top:none;}
	.avatar{width:32px;height:32px;border-radius:50%;}
	.acct-name{font-weight:600;color:var(--text);font-size:14px;}
	.acct-handle{font-size:13px;}
	.badge{font-size:12px;padding:2px 6px;border-radius:4px;background:color-mix(in srgb, var(--text) 8%, transparent);color:var(--text);}
	.badge.locked{background:color-mix(in srgb, var(--primary) 12%, transparent);color:var(--primary);}
	.field{display:flex;flex-direction:column;gap:4px;margin-bottom:10px;color:var(--text);font-size:14px;}
	.field input,.field textarea{padding:8px 10px;border:1px solid var(--border-color);border-radius:4px;background:var(--dialog-bg);color:var(--text);font-family:var(--font-family);}
	.check{display:flex;align-items:center;gap:8px;margin:8px 0;color:var(--text);font-size:14px;}
</style>
