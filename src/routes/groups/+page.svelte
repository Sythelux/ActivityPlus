<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { goto } from '$app/navigation';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { browser } from '$app/environment';
	import { settings } from '$lib/stores/settings';
	import {
		resolveGroupAcct,
		getMembership,
		joinGroup,
		leaveGroup,
		discoverGroups,
		type ProviderResult
	} from '$lib/api/groups';
	import { sanitizeHtml } from '$lib/sanitize';
	import { t, translateCurrent } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let query = $state('');
	let searching = $state(false);
	let result = $state<Entity.Account | null>(null);
	let resultError = $state<string | null>(null);
	let membership = $state<Entity.Relationship | null>(null);
	let toggling = $state(false);
	let actionError = $state<string | null>(null);

	// Suggestions come from the group providers in Settings. Picking one fills
	// the search box and resolves it through the home server.
	const providers = $derived($settings.groupProviders);
	let providerResults = $state<ProviderResult[]>([]);
	let loadingSuggestions = $state(false);

	$effect(() => {
		if (!browser) return;
		const list = providers;
		if (!list.length) {
			providerResults = [];
			return;
		}
		let cancelled = false;
		loadingSuggestions = true;
		discoverGroups(list)
			.then((results) => {
				if (!cancelled) providerResults = results;
			})
			.finally(() => {
				if (!cancelled) loadingSuggestions = false;
			});
		return () => {
			cancelled = true;
		};
	});

	const displayName = $derived(result ? sanitizeHtml(result.display_name || result.username) : '');
	const isJoined = $derived(Boolean(membership?.following));
	const memberLabel = $derived(
		result && result.followers_count === 1
			? $t(I18nTags.groups.member_one, { count: result.followers_count })
			: $t(I18nTags.groups.member_many, { count: result?.followers_count ?? 0 })
	);

	/**
	 * Resolve a group handle. Successful Group actor resolution (search, with
	 * a WebFinger fallback) is the enablement signal for the whole feature
	 * it is what the page gates on, fail-closed.
	 */
	async function search(handle?: string): Promise<void> {
		const acct = (handle ?? query).trim().replace(/^@/, '');
		if (!acct || searching) return;
		searching = true;
		resultError = null;
		actionError = null;
		result = null;
		membership = null;
		try {
			const account = await resolveGroupAcct(acct);
			result = account;
			if (isAuthenticated) {
				try {
					membership = await getMembership(account.id);
				} catch {
					membership = null; // join state unknown, the button can still try
				}
			}
		} catch (err: unknown) {
			resultError =
				err instanceof Error ? err.message : translateCurrent(I18nTags.groups.not_found, { acct });
		} finally {
			searching = false;
		}
	}

	function pickRecommended(handle: string): void {
		query = handle;
		void search(handle);
	}

	async function toggleJoin(): Promise<void> {
		if (!result || toggling) return;
		toggling = true;
		actionError = null;
		try {
			membership = isJoined ? await leaveGroup(result.id) : await joinGroup(result.id);
		} catch (err: unknown) {
			actionError =
				err instanceof Error
					? err.message
					: translateCurrent(I18nTags.groups.could_not_update_join);
		} finally {
			toggling = false;
		}
	}

	function openGroup(account: Entity.Account): void {
		void goto(`/groups/${encodeURIComponent(account.id)}`);
	}
</script>

<svelte:head>
	<title>{$t(I18nTags.groups.title)}, {APP_NAME}</title>
</svelte:head>

<main class="groups-page">
	{#if !isAuthenticated}
		<p class="status-hint">{$t(I18nTags.groups.sign_in)}</p>
	{:else}
		<header class="page-header">
			<span class="page-eyebrow primary-text-color">{$t(I18nTags.groups.discover)}</span>
			<h1 class="page-title">{$t(I18nTags.groups.title)}</h1>
			<p class="page-sub secondary-read-text-color">{$t(I18nTags.groups.page_sub)}</p>
		</header>

		<form
			class="search-row dialog-theme-bg-color"
			onsubmit={(e) => {
				e.preventDefault();
				void search();
			}}
		>
			<span class="material-icons search-icon secondary-read-text-color">search</span>
			<input
				class="search-input"
				type="text"
				placeholder={$t(I18nTags.groups.search_placeholder)}
				aria-label={$t(I18nTags.groups.search_aria)}
				bind:value={query}
			/>
			<button class="search-btn primary-theme-bg-color" type="submit" disabled={searching || !query.trim()}>
				{searching ? $t(I18nTags.groups.searching) : $t(I18nTags.groups.search_btn)}
			</button>
		</form>

		{#if resultError}
			<p class="status-hint error">{resultError}</p>
		{/if}

		{#if result}
			<section class="result-card dialog-theme-bg-color">
				<div class="result-main">
					<img class="result-avatar" src={result.avatar} alt="" />
					<div class="result-info">
						<span class="result-name primary-read-text-color">{@html displayName}</span>
						<span class="result-acct secondary-read-text-color">@{result.acct}</span>
						<span class="result-count secondary-read-text-color">
							{memberLabel}
						</span>
					</div>
				</div>
				<div class="result-actions">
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
					<button
						class="open-btn"
						type="button"
						onclick={() => {
							if (result) openGroup(result);
						}}
					>
						{$t(I18nTags.groups.view_group)}
					</button>
				</div>
				{#if actionError}
					<p class="status-hint error action-error">{actionError}</p>
				{/if}
			</section>
		{/if}

		<section class="recommended-section">
			<h2 class="section-title">{$t(I18nTags.groups.recommended_label)}</h2>
			<p class="section-sub secondary-read-text-color">{$t(I18nTags.groups.recommended_hint)}</p>
			{#if providers.length === 0}
				<p class="section-sub secondary-read-text-color">
					{$t(I18nTags.groups.no_providers_hint)}
					<a href="/settings">{$t(I18nTags.groups.open_settings)}</a>
				</p>
			{:else if loadingSuggestions}
				<p class="section-sub secondary-read-text-color">{$t(I18nTags.groups.loading_suggestions)}</p>
			{:else}
				{#each providerResults as res (res.provider)}
					<div class="provider-block">
						<h3 class="provider-name">{res.provider}</h3>
						{#if res.error}
							<p class="section-sub secondary-read-text-color">{res.error}</p>
						{:else}
							<div class="chips">
								{#each res.suggestions as g (g.acct)}
									<button class="chip" type="button" title={g.name} onclick={() => pickRecommended(g.acct)}>
										{#if g.avatar}<img class="chip-avatar" src={g.avatar} alt="" />{/if}
										@{g.acct}
									</button>
								{/each}
							</div>
						{/if}
					</div>
				{/each}
			{/if}
		</section>

		<section class="explainer dialog-theme-bg-color">
			<h2 class="explainer-title">{$t(I18nTags.groups.explainer_title)}</h2>
			<p class="explainer-body secondary-read-text-color">{$t(I18nTags.groups.explainer_body)}</p>
		</section>
	{/if}
</main>

<style>
	.groups-page {
		max-width: 720px;
		margin: 0 auto;
		padding: 20px;
	}

	.page-header {
		margin-bottom: 16px;
	}
	.page-eyebrow {
		display: block;
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		margin-bottom: 4px;
	}
	.page-title {
		margin: 0;
		font-size: 28px;
		font-weight: 700;
		color: var(--text);
	}
	.page-sub {
		margin: 4px 0 0;
		font-size: 14px;
	}

	.search-row {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 12px 16px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
		margin-bottom: 16px;
	}
	.search-icon {
		font-size: 22px;
		flex-shrink: 0;
	}
	.search-input {
		flex: 1;
		min-width: 0;
		border: none;
		outline: none;
		background: none;
		font-family: var(--font-family);
		font-size: 15px;
		color: var(--text);
	}
	.search-btn {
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
	.search-btn:disabled {
		opacity: 0.6;
		cursor: default;
	}

	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}

	.result-card {
		border: 1px solid var(--border-color);
		border-radius: 2px;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
		padding: 16px;
		margin-bottom: 24px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.result-main {
		display: flex;
		align-items: center;
		gap: 14px;
	}
	.result-avatar {
		width: 56px;
		height: 56px;
		border-radius: 50%;
		object-fit: cover;
		flex-shrink: 0;
	}
	.result-info {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.result-name {
		font-size: 16px;
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.result-acct {
		font-size: 13px;
	}
	.result-count {
		font-size: 12px;
		margin-top: 2px;
	}
	.result-actions {
		display: flex;
		align-items: center;
		gap: 8px;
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
	.open-btn {
		border: 1px solid var(--border-color);
		border-radius: 4px;
		background: none;
		padding: 8px 20px;
		color: var(--text);
		font-family: var(--font-family);
		font-size: 14px;
		font-weight: 600;
		cursor: pointer;
	}
	.open-btn:hover {
		background: color-mix(in srgb, var(--text) 6%, transparent);
	}
	.action-error {
		margin: 0;
	}

	.recommended-section {
		margin-bottom: 24px;
	}
	.section-title {
		margin: 0 0 4px;
		font-size: 15px;
		font-weight: 600;
		color: var(--text);
	}
	.section-sub {
		margin: 0 0 12px;
		font-size: 13px;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.chip {
		border: 1px solid var(--border-color);
		border-radius: 9999px;
		background: none;
		padding: 6px 14px;
		font-family: var(--font-family);
		font-size: 13px;
		font-weight: 600;
		color: var(--text);
		cursor: pointer;
	}
	.chip:hover {
		background: color-mix(in srgb, var(--text) 6%, transparent);
	}

	.explainer {
		border: 1px solid var(--border-color);
		border-radius: 2px;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
		padding: 16px;
	}
	.explainer-title {
		margin: 0 0 8px;
		font-size: 15px;
		font-weight: 600;
		color: var(--text);
	}
	.explainer-body {
		margin: 0;
		font-size: 13px;
		line-height: 1.5;
	}

	.provider-block + .provider-block {
		margin-top: 12px;
	}
	.provider-name {
		margin: 0 0 6px;
		font-size: 13px;
		font-weight: 600;
		color: var(--secondary-text);
	}
	.chip-avatar {
		width: 18px;
		height: 18px;
		border-radius: 50%;
		object-fit: cover;
		margin-right: 6px;
		vertical-align: middle;
	}
</style>