<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { browser } from '$app/environment';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { get } from 'svelte/store';
	import { getAccount } from '$lib/api';
	import { sanitizeHtml } from '$lib/sanitize';
	import ThemePicker from '$lib/components/ThemePicker.svelte';
	import { t, setLocale, locale } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { LOCALE_LABELS, SUPPORTED_LOCALES, type LocaleCode } from '$lib/i18n/locales';

	/**
	 * Settings page. Server-side
	 * muting through the Mastodon API (megalodon `muteAccount` / status mute)
	 * is a follow-up; the muted lists below are persisted locally only.
	 */

	const isAuthenticated = $derived(Boolean($auth.accessToken));

	const multiLineMode = $derived($settings.multiLineMode);
	const maxColumns = $derived($settings.maximumNumberOfColumnsInMultiLineMode);
	const mutedUserIds = $derived($settings.mutedUserIds);
	const mutedStatusIds = $derived($settings.mutedStatusIds);
	const groupProviders = $derived($settings.groupProviders);
	let newProvider = $state('');
	const videoProviders = $derived($settings.videoProviders);
	let newVideoProvider = $state('');
	const streamLinks = $derived($settings.streamLinks);
	let newStreamLink = $state('');
	// Folded by default; opens on load when something is already set up.
	const initial = get(settings);
	const gatheringsConfigured = initial.videoProviders.length > 0 || initial.streamLinks.length > 0;

	function addStreamLink(): void {
		settings.addStreamLink(newStreamLink);
		newStreamLink = '';
	}
	const identityProviders = $derived($settings.identityProviders);
	let newIdentityProvider = $state('');

	function addIdentityProvider(): void {
		settings.addIdentityProvider(newIdentityProvider);
		newIdentityProvider = '';
	}

	function addVideoProvider(): void {
		settings.addVideoProvider(newVideoProvider);
		newVideoProvider = '';
	}

	/**
	 * The theme machinery stays (presets, applyTheme, ThemePicker) but there is
	 * only one finished theme, so the picker is hidden until Dark covers every
	 * component (docs/Themes.md).
	 */
	const SHOW_THEME_PICKER = false;

	function addProvider(): void {
		settings.addGroupProvider(newProvider);
		newProvider = '';
	}

	const COLUMN_OPTIONS = [1, 2, 3, 4];
	const COLUMN_MIN = 1;
	const COLUMN_MAX = 4;

	const currentLocale = $derived($locale);
	const columnsFootnote = $derived(
		$t(I18nTags.settings.columns_footnote, { columns: COLUMN_OPTIONS.join(', ') })
	);

	function onLocaleChange(event: Event): void {
		const code = (event.currentTarget as HTMLSelectElement).value as LocaleCode;
		setLocale(code);
	}

	function onToggleMultiLine(event: Event): void {
		settings.setMultiLineMode((event.currentTarget as HTMLInputElement).checked);
	}

	function stepColumns(delta: number): void {
		settings.setMaximumNumberOfColumns(maxColumns + delta);
	}

	// Resolve muted user ids to accounts (avatar + name) for a friendlier
	// list. Falls back to the raw id when signed out or the lookup fails.
	let mutedAccounts = $state<Record<string, Entity.Account | null>>({});

	$effect(() => {
		const ids = $settings.mutedUserIds;
		if (!browser || !isAuthenticated || ids.length === 0) {
			mutedAccounts = {};
			return;
		}
		let cancelled = false;
		Promise.all(
			ids.map(async (id) => {
				try {
					return { id, account: await getAccount(id) };
				} catch {
					return { id, account: null };
				}
			})
		).then((results) => {
			if (cancelled) return;
			mutedAccounts = Object.fromEntries(results.map((r) => [r.id, r.account]));
		});
		return () => {
			cancelled = true;
		};
	});
</script>

<svelte:head>
	<title>{$t(I18nTags.drawer.settings)}, {APP_NAME}</title>
</svelte:head>

<main class="settings">
	<header class="page-header">
		<h1 class="page-title">{$t(I18nTags.drawer.settings)}</h1>
		<p class="page-sub secondary-read-text-color">{$t(I18nTags.settings.page_sub)}</p>
	</header>

	{#if SHOW_THEME_PICKER}
	<section class="settings-card dialog-theme-bg-color">
		<h2 class="section-title">{$t(I18nTags.settings.appearance)}</h2>
		<p class="section-sub secondary-read-text-color">
			{$t(I18nTags.settings.appearance_sub)}
		</p>
		<div class="setting-row">
			<span class="setting-label">{$t(I18nTags.settings.theme_label)}</span>
			<div class="setting-control theme-control">
				<ThemePicker />
			</div>
		</div>
	</section>
	{/if}

	<section class="settings-card dialog-theme-bg-color">
		<h2 class="section-title">{$t(I18nTags.settings.choose_language)}</h2>
		<p class="section-sub secondary-read-text-color">
			{$t(I18nTags.settings.language_sub)}
		</p>
		<div class="setting-row">
			<span class="setting-label">{$t(I18nTags.settings.choose_language)}</span>
			<div class="setting-control">
				<select class="locale-select" value={currentLocale} onchange={onLocaleChange} aria-label={$t(I18nTags.settings.choose_language)}>
					{#each SUPPORTED_LOCALES as code (code)}
						<option value={code}>{LOCALE_LABELS[code]}</option>
					{/each}
				</select>
			</div>
		</div>
	</section>

	<section class="settings-card dialog-theme-bg-color">
		<h2 class="section-title">{$t(I18nTags.settings.timeline)}</h2>
		<p class="section-sub secondary-read-text-color">
			{$t(I18nTags.settings.timeline_sub)}
		</p>

		<div class="setting-row">
			<div class="setting-text">
				<span class="setting-label">{$t(I18nTags.settings.multi_line_timeline)}</span>
				<span class="setting-hint secondary-read-text-color">
					{$t(I18nTags.settings.multi_line_timeline_hint)}
				</span>
			</div>
			<label class="switch">
				<input
					type="checkbox"
					checked={multiLineMode}
					onchange={onToggleMultiLine}
					aria-label={$t(I18nTags.settings.multi_line_timeline)}
				/>
				<span class="track"><span class="knob"></span></span>
			</label>
		</div>

		<div class="setting-row" class:disabled={!multiLineMode}>
			<div class="setting-text">
				<span class="setting-label">{$t(I18nTags.settings.maximum_columns)}</span>
				<span class="setting-hint secondary-read-text-color">
					{$t(I18nTags.settings.maximum_columns_hint)}
				</span>
			</div>
			<div class="stepper" aria-label={$t(I18nTags.settings.max_columns_aria)}>
				<button
					type="button"
					class="stepper-btn"
					onclick={() => stepColumns(-1)}
					disabled={!multiLineMode || maxColumns <= COLUMN_MIN}
					aria-label={$t(I18nTags.settings.fewer_columns)}
				>−</button>
				<span class="stepper-value">{maxColumns}</span>
				<button
					type="button"
					class="stepper-btn"
					onclick={() => stepColumns(1)}
					disabled={!multiLineMode || maxColumns >= COLUMN_MAX}
					aria-label={$t(I18nTags.settings.more_columns)}
				>+</button>
			</div>
		</div>
		<p class="setting-footnote secondary-read-text-color">
			{columnsFootnote}
		</p>
	</section>

	<section class="settings-card dialog-theme-bg-color">
		<h2 class="section-title">{$t(I18nTags.settings.group_providers)}</h2>
		<p class="section-sub secondary-read-text-color">
			{$t(I18nTags.settings.group_providers_sub)}
		</p>
		<form
			class="provider-form"
			onsubmit={(e) => {
				e.preventDefault();
				addProvider();
			}}
		>
			<input
				class="provider-input"
				type="text"
				bind:value={newProvider}
				placeholder={$t(I18nTags.settings.group_provider_placeholder)}
				aria-label={$t(I18nTags.settings.group_provider_placeholder)}
			/>
			<button class="unmute-btn" type="submit" disabled={!newProvider.trim()}>
				{$t(I18nTags.settings.group_provider_add)}
			</button>
		</form>
		{#if groupProviders.length === 0}
			<p class="section-sub secondary-read-text-color">{$t(I18nTags.settings.no_group_providers)}</p>
		{:else}
			<ul class="muted-list">
				{#each groupProviders as provider (provider)}
					<li class="muted-row">
						<span class="muted-id">{provider}</span>
						<button class="unmute-btn" type="button" onclick={() => settings.removeGroupProvider(provider)}>
							{$t(I18nTags.settings.group_provider_remove)}
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<details class="settings-card dialog-theme-bg-color accordion" open={gatheringsConfigured}>
		<summary class="accordion-summary">
			<h2 class="section-title">{$t(I18nTags.settings.gathering_providers)}</h2>
			<span class="material-symbols-outlined accordion-chevron" aria-hidden="true">expand_more</span>
		</summary>
		<p class="section-sub secondary-read-text-color">
			{$t(I18nTags.settings.gathering_providers_sub)}
		</p>
		<div class="accordion-block">
		<h3 class="muted-heading">{$t(I18nTags.settings.video_providers)}</h3>
		<p class="section-sub secondary-read-text-color">
			{$t(I18nTags.settings.video_providers_sub)}
		</p>
		<form
			class="provider-form"
			onsubmit={(e) => {
				e.preventDefault();
				addVideoProvider();
			}}
		>
			<input
				class="provider-input"
				type="text"
				bind:value={newVideoProvider}
				placeholder={$t(I18nTags.settings.video_provider_placeholder)}
				aria-label={$t(I18nTags.settings.video_provider_placeholder)}
			/>
			<button class="unmute-btn" type="submit" disabled={!newVideoProvider.trim()}>
				{$t(I18nTags.settings.group_provider_add)}
			</button>
		</form>
		{#if videoProviders.length === 0}
			<p class="section-sub secondary-read-text-color">{$t(I18nTags.settings.no_video_providers)}</p>
		{:else}
			<ul class="muted-list">
				{#each videoProviders as provider (provider)}
					<li class="muted-row">
						<span class="muted-id">{provider}</span>
						<button class="unmute-btn" type="button" onclick={() => settings.removeVideoProvider(provider)}>
							{$t(I18nTags.settings.group_provider_remove)}
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
		<div class="accordion-block">
			<h3 class="muted-heading">{$t(I18nTags.settings.stream_links)}</h3>
			<p class="section-sub secondary-read-text-color">
				{$t(I18nTags.settings.stream_links_sub)}
			</p>
			<form
				class="provider-form"
				onsubmit={(e) => {
					e.preventDefault();
					addStreamLink();
				}}
			>
				<input
					class="provider-input"
					type="text"
					bind:value={newStreamLink}
					placeholder={$t(I18nTags.settings.stream_link_placeholder)}
					aria-label={$t(I18nTags.settings.stream_link_placeholder)}
				/>
				<button class="unmute-btn" type="submit" disabled={!newStreamLink.trim()}>
					{$t(I18nTags.settings.group_provider_add)}
				</button>
			</form>
			{#if streamLinks.length === 0}
				<p class="section-sub secondary-read-text-color">{$t(I18nTags.settings.no_stream_links)}</p>
			{:else}
				<ul class="muted-list">
					{#each streamLinks as link (link)}
						<li class="muted-row">
							<span class="muted-id">{link}</span>
							<button class="unmute-btn" type="button" onclick={() => settings.removeStreamLink(link)}>
								{$t(I18nTags.settings.group_provider_remove)}
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	</details>

	<section class="settings-card dialog-theme-bg-color">
		<h2 class="section-title">{$t(I18nTags.settings.identity_providers)}</h2>
		<p class="section-sub secondary-read-text-color">
			{$t(I18nTags.settings.identity_providers_sub)}
		</p>
		<form
			class="provider-form"
			onsubmit={(e) => {
				e.preventDefault();
				addIdentityProvider();
			}}
		>
			<input
				class="provider-input"
				type="text"
				bind:value={newIdentityProvider}
				placeholder={$t(I18nTags.settings.identity_provider_placeholder)}
				aria-label={$t(I18nTags.settings.identity_provider_placeholder)}
			/>
			<button class="unmute-btn" type="submit" disabled={!newIdentityProvider.trim()}>
				{$t(I18nTags.settings.group_provider_add)}
			</button>
		</form>
		{#if identityProviders.length === 0}
			<p class="section-sub secondary-read-text-color">{$t(I18nTags.settings.no_identity_providers)}</p>
		{:else}
			<ul class="muted-list">
				{#each identityProviders as provider (provider)}
					<li class="muted-row">
						<span class="muted-id">{provider}</span>
						<button class="unmute-btn" type="button" onclick={() => settings.removeIdentityProvider(provider)}>
							{$t(I18nTags.settings.group_provider_remove)}
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<section class="settings-card dialog-theme-bg-color">
		<h2 class="section-title">{$t(I18nTags.settings.muted)}</h2>
		<p class="section-sub secondary-read-text-color">
			{$t(I18nTags.settings.muted_sub)}
		</p>

		<div class="muted-block">
			<h3 class="muted-heading">{$t(I18nTags.settings.muted_users)}</h3>
			{#if mutedUserIds.length === 0}
				<p class="muted-empty secondary-read-text-color">
					{$t(I18nTags.settings.no_muted_users)}
				</p>
			{:else}
				<ul class="muted-list">
					{#each mutedUserIds as id (id)}
						{@const account = mutedAccounts[id] ?? null}
						<li class="muted-row">
							{#if account}
								<img class="muted-avatar" src={account.avatar} alt="" />
								<span class="muted-name">{@html sanitizeHtml(account.display_name || account.username)}</span>
								<span class="muted-handle secondary-read-text-color">@{account.acct}</span>
							{:else}
								<span class="muted-id">{$t(I18nTags.settings.user_id_label, { id })}</span>
							{/if}
							<button type="button" class="unmute-btn" onclick={() => settings.unmuteUser(id)}>
								{$t(I18nTags.settings.unmute)}
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</div>

		<div class="muted-block">
			<h3 class="muted-heading">{$t(I18nTags.settings.muted_posts)}</h3>
			{#if mutedStatusIds.length === 0}
				<p class="muted-empty secondary-read-text-color">
					{$t(I18nTags.settings.no_muted_posts)}
				</p>
			{:else}
				<ul class="muted-list">
					{#each mutedStatusIds as id (id)}
						<li class="muted-row">
							<span class="muted-id">{$t(I18nTags.settings.post_id_label, { id })}</span>
							<button type="button" class="unmute-btn" onclick={() => settings.unmuteStatus(id)}>
								{$t(I18nTags.settings.unmute)}
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	</section>
</main>

<style>
	.settings {
		max-width: 720px;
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

	.settings-card {
		border: 1px solid var(--border-color);
		border-radius: 2px;
		box-shadow: 0 1px 4px 0 rgba(0, 0, 0, 0.14);
		padding: 16px;
		margin-bottom: 16px;
	}
	.section-title {
		margin: 0;
		font-size: 16px;
		font-weight: 600;
		color: var(--text);
	}
	.section-sub {
		margin: 4px 0 12px;
		font-size: 14px;
	}

	/* Row: label block on the left, control on the right (ported from the old
	 * `.setting-row` flex layout in src.bak/pages/settings.vue). */
	.setting-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		padding: 10px 0;
		border-top: 1px solid color-mix(in srgb, var(--border-color) 60%, transparent);
	}
	.setting-row:first-of-type {
		border-top: none;
	}
	.setting-row.disabled {
		opacity: 0.55;
	}
	.setting-text {
		min-width: 0;
	}
	.setting-label {
		display: block;
		font-size: 15px;
		font-weight: 600;
		color: var(--text);
	}
	.setting-hint {
		display: block;
		font-size: 13px;
		margin-top: 2px;
	}
	.setting-footnote {
		margin: 4px 0 0;
		font-size: 13px;
	}
	.theme-control {
		flex-shrink: 0;
		min-width: 220px;
	}
	.theme-control :global(.theme-picker) {
		margin: 0;
	}

	/* Language select, matches the theme picker's control slot. */
	.accordion-summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		cursor: pointer;
		list-style: none;
	}
	.accordion-summary::-webkit-details-marker {
		display: none;
	}
	.accordion-chevron {
		color: var(--text);
		transition: transform 150ms ease;
	}
	.accordion[open] .accordion-chevron {
		transform: rotate(180deg);
	}
	.accordion-block {
		padding-top: 12px;
		border-top: 1px solid color-mix(in srgb, var(--border-color) 60%, transparent);
		margin-top: 12px;
	}
	.provider-form {
		display: flex;
		gap: 8px;
		margin: 8px 0 12px;
	}
	.provider-input {
		flex: 1;
		min-width: 0;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		padding: 6px 8px;
		font-family: inherit;
		font-size: 14px;
		color: var(--text);
		background: var(--card-bg);
	}
	.provider-input:focus {
		outline: none;
		border-color: var(--secondary);
	}

	.locale-select {
		flex-shrink: 0;
		min-width: 200px;
		padding: 8px 10px;
		border: 1px solid var(--border-color);
		border-radius: 4px;
		background: var(--dialog-bg);
		color: var(--text);
		font-family: var(--font-family);
		font-size: 14px;
	}
	.locale-select:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: 1px;
	}

	/* Switch, subtle 2013-style track with a round knob. */
	.switch {
		position: relative;
		display: inline-block;
		width: 40px;
		height: 20px;
		flex-shrink: 0;
		cursor: pointer;
	}
	.switch input {
		position: absolute;
		opacity: 0;
		width: 0;
		height: 0;
	}
	.switch .track {
		position: absolute;
		inset: 0;
		border-radius: 10px;
		background: var(--track);
		transition: background 0.2s;
	}
	.switch .knob {
		position: absolute;
		top: 2px;
		left: 2px;
		width: 16px;
		height: 16px;
		border-radius: 50%;
		background: #fff;
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
		transition: transform 0.2s;
	}
	.switch input:checked + .track {
		background: var(--secondary);
	}
	.switch input:checked + .track .knob {
		transform: translateX(20px);
	}
	.switch input:focus-visible + .track {
		outline: 2px solid var(--secondary);
		outline-offset: 2px;
	}

	/* Column stepper. */
	.stepper {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		flex-shrink: 0;
	}
	.stepper-btn {
		width: 30px;
		height: 30px;
		border: 1px solid var(--border-color);
		border-radius: 4px;
		background: none;
		color: var(--text);
		font-size: 16px;
		line-height: 1;
		cursor: pointer;
		font-family: var(--font-family);
	}
	.stepper-btn:hover:not(:disabled) {
		background: color-mix(in srgb, var(--text) 6%, transparent);
	}
	.stepper-btn:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.stepper-btn:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: 1px;
	}
	.stepper-value {
		min-width: 20px;
		text-align: center;
		font-size: 15px;
		font-weight: 600;
		color: var(--text);
	}

	/* Muted lists. */
	.muted-block {
		margin-top: 12px;
	}
	.muted-heading {
		margin: 0 0 6px;
		font-size: 14px;
		font-weight: 600;
		color: var(--text);
	}
	.muted-empty {
		margin: 0;
		font-size: 13px;
	}
	.muted-list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.muted-row {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 0;
		border-top: 1px solid color-mix(in srgb, var(--border-color) 60%, transparent);
	}
	.muted-row:first-child {
		border-top: none;
	}
	.muted-avatar {
		width: 32px;
		height: 32px;
		border-radius: 50%;
		flex-shrink: 0;
	}
	.muted-name {
		font-size: 14px;
		font-weight: 600;
		color: var(--text);
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.muted-handle {
		font-size: 13px;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		flex: 1;
	}
	.muted-id {
		font-size: 14px;
		color: var(--text);
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.unmute-btn {
		flex-shrink: 0;
		border: 1px solid var(--border-color);
		border-radius: 4px;
		background: none;
		padding: 4px 14px;
		font-family: var(--font-family);
		font-size: 13px;
		font-weight: 600;
		color: var(--secondary);
		cursor: pointer;
	}
	.unmute-btn:hover {
		background: color-mix(in srgb, var(--secondary) 8%, transparent);
	}
	.unmute-btn:focus-visible {
		outline: 2px solid var(--secondary);
		outline-offset: 1px;
	}
</style>