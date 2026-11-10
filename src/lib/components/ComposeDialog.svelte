<script lang="ts">
	import { browser } from '$app/environment';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { postStatus } from '$lib/api';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * Mastodon character limit (same hardcoded 500 the old Vue dialog used,
	 * megalodon's `postStatus` has no per-instance limit helper here).
	 */
	const STATUS_MAX_LENGTH = 500;

	interface VisibilityOption {
		value: Entity.StatusVisibility;
		label: string;
		description: string;
		icon: string;
	}

	// Ported from src.bak/components/VisibilitySelectPopOver.vue (order: Public,
	// Followers-only, Unlisted, Direct) + getVisibilityDescInfo() in src.bak/util.ts.
	// Labels/descriptions are translated via $t (keys map 1:1 to the old
	// `common.status_visibility_*` / `*_desc` catalogs).
	const VISIBILITY_VALUES: Entity.StatusVisibility[] = ['public', 'private', 'unlisted', 'direct'];
	const VISIBILITY_ICONS: Record<string, string> = {
		public: 'public',
		private: 'lock',
		unlisted: 'lock_open',
		direct: 'email'
	};

	function visibilityKeys(value: Entity.StatusVisibility): { label: string; desc: string } {
		switch (value) {
			case 'public':
				return { label: I18nTags.common.status_visibility_public, desc: I18nTags.common.status_visibility_public_desc };
			case 'private':
				return { label: I18nTags.common.status_visibility_private, desc: I18nTags.common.status_visibility_private_desc };
			case 'unlisted':
				return { label: I18nTags.common.status_visibility_unlisted, desc: I18nTags.common.status_visibility_unlisted_desc };
			case 'direct':
				return { label: I18nTags.common.status_visibility_direct, desc: I18nTags.common.status_visibility_direct_desc };
			default:
				return { label: I18nTags.common.status_visibility_public, desc: I18nTags.common.status_visibility_public_desc };
		}
	}

	const visibilityOptions = $derived(
		VISIBILITY_VALUES.map((value) => ({
			value,
			label: $t(visibilityKeys(value).label),
			description: $t(visibilityKeys(value).desc),
			icon: VISIBILITY_ICONS[value]
		}))
	);

	let {
		open = false,
		in_reply_to_id = undefined,
		presetMentions = [],
		onclose,
		onposted
	}: {
		open?: boolean;
		/** When set, the submitted status is posted as a reply to this status id. */
		in_reply_to_id?: string;
		/**
		 * Accounts to prefill as mentions when the dialog opens (bare accts,
		 * e.g. `user@instance`). Rendered as `@acct ` at the start of the draft.
		 */
		presetMentions?: string[];
		onclose?: () => void;
		/** Fired after a post is successfully published (used to refresh a thread). */
		onposted?: () => void;
	} = $props();

	const currentUser = $derived($auth.currentUserAccount);

	let statusText = $state('');
	let visibility = $state<Entity.StatusVisibility>('public');
	let spoilerText = $state('');
	let showSpoiler = $state(false);
	let showVisibilityMenu = $state(false);
	let posting = $state(false);
	let error = $state<string | null>(null);

	let textareaEl = $state<HTMLTextAreaElement | null>(null);

	const selectedVisibility = $derived(
		visibilityOptions.find((option) => option.value === visibility) ?? visibilityOptions[0]
	);
	const canPost = $derived(!posting && statusText.trim().length > 0);

	function resetDraft() {
		statusText = '';
		spoilerText = '';
		showSpoiler = false;
		error = null;
	}

	function closeDialog() {
		showVisibilityMenu = false;
		onclose?.();
	}

	function pickVisibility(value: Entity.StatusVisibility) {
		visibility = value;
		showVisibilityMenu = false;
	}

	async function submit() {
		if (!canPost) return;
		posting = true;
		error = null;
		try {
			await postStatus({
				status: statusText,
				visibility,
				spoiler_text: showSpoiler && spoilerText.trim() ? spoilerText : undefined,
				in_reply_to_id
			});
			onposted?.();
			resetDraft();
			closeDialog();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Failed to post. Please try again.';
		} finally {
			posting = false;
		}
	}

	function onKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.preventDefault();
			closeDialog();
		} else if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
			event.preventDefault();
			void submit();
		}
	}

	$effect(() => {
		if (!browser || !open) return;
		// Fresh open: collapse the visibility menu, surface no stale error, and
		// prefill the reply mentions when this dialog was opened in reply mode.
		showVisibilityMenu = false;
		error = null;
		if (presetMentions.length > 0) {
			statusText = presetMentions.map((acct) => `@${acct.replace(/^@/, '')} `).join('');
		}
		queueMicrotask(() => textareaEl?.focus());
		window.addEventListener('keydown', onKeydown);
		return () => window.removeEventListener('keydown', onKeydown);
	});
</script>

{#if open}
	<div
		class="dialog-overlay"
		role="button"
		tabindex="-1"
		aria-label={$t(I18nTags.statusCard.close_compose_dialog)}
		onclick={(event) => {
			if (event.target === event.currentTarget) closeDialog();
		}}
		onkeydown={(event) => {
			if (event.key === 'Escape') closeDialog();
		}}
	>
		<div
			class="compose-dialog dialog-theme-bg-color"
			role="dialog"
			aria-modal="true"
			aria-label={$t(I18nTags.statusCard.compose_new_post)}
			tabindex="-1"
		>
			<header class="dialog-header">
				<div class="header-left">
					{#if currentUser}
						<img class="dialog-avatar" src={currentUser.avatar} alt="" />
					{:else}
						<span class="dialog-avatar dialog-avatar-placeholder">
							<span class="material-symbols-outlined">account_circle</span>
						</span>
					{/if}
					<div class="dialog-user-info">
						{#if currentUser}
							<span class="dialog-user-name">{currentUser.display_name}</span>
						{/if}
						<div class="visibility-trigger-row">
							<span class="material-symbols-outlined visibility-arrow secondary-theme-text-color">keyboard_arrow_down</span>
							<button
								class="visibility-trigger"
								type="button"
								aria-haspopup="menu"
								aria-expanded={showVisibilityMenu}
								onclick={() => (showVisibilityMenu = !showVisibilityMenu)}
							>
								<span class="visibility-trigger-label primary-read-text-color">{selectedVisibility.label}</span>
								<span class="material-symbols-outlined visibility-trigger-icon secondary-read-text-color">{selectedVisibility.icon}</span>
							</button>
						</div>
					</div>
				</div>
				<button class="circle-btn dialog-close-btn" type="button" aria-label={$t(I18nTags.statusCard.close)} onclick={closeDialog}>
					<span class="material-symbols-outlined secondary-read-text-color">close</span>
				</button>
			</header>

			<div class="dialog-body">
				{#if in_reply_to_id}
					<p class="reply-hint secondary-read-text-color">
						{$t(I18nTags.statusCard.replying_to, {
							name: presetMentions.length > 0 ? `@${presetMentions[0].replace(/^@/, '')}` : $t(I18nTags.statusCard.reply_to_main_status)
						})}
					</p>
				{/if}
				{#if showSpoiler}
					<input
						class="spoiler-input"
						type="text"
						name="spoiler_text"
						aria-label={$t(I18nTags.common.write_your_warning_here)}
						placeholder={$t(I18nTags.common.write_your_warning_here)}
						bind:value={spoilerText}
						maxlength={STATUS_MAX_LENGTH}
					/>
				{/if}
				<textarea
					class="compose-textarea"
					name="status"
					aria-label={$t(I18nTags.statusCard.post_new_status_placeholder)}
					placeholder={$t(I18nTags.statusCard.post_new_status_placeholder)}
					bind:value={statusText}
					bind:this={textareaEl}
					maxlength={STATUS_MAX_LENGTH}
				></textarea>

				<div class="dialog-bottom">
					<div class="toolbar">
						<button
							class="circle-btn toolbar-btn"
							type="button"
							disabled
							title={$t(I18nTags.statusCard.attach_media_coming_soon)}
							aria-label={$t(I18nTags.statusCard.attach_media_aria)}
						>
							<span class="material-symbols-outlined secondary-read-text-color">camera_alt</span>
						</button>
						<button
							class="circle-btn toolbar-btn"
							class:active={showSpoiler}
							type="button"
							title={$t(I18nTags.statusCard.add_content_warning)}
							aria-label={$t(I18nTags.statusCard.add_content_warning)}
							onclick={() => (showSpoiler = !showSpoiler)}
						>
							<span
								class="material-symbols-outlined {showSpoiler ? 'secondary-theme-text-color' : 'secondary-read-text-color'}"
							>
								add_alert
							</span>
						</button>
					</div>

					<div class="dialog-actions">
						<span class="char-counter secondary-read-text-color">
							{statusText.length}/{STATUS_MAX_LENGTH}
						</span>
						<button class="cancel-btn secondary-theme-text-color" type="button" onclick={closeDialog}>
							{$t(I18nTags.common.cancel)}
						</button>
						<button
							class="post-btn primary-theme-bg-color"
							type="button"
							disabled={!canPost}
							onclick={() => void submit()}
						>
							{posting ? $t(I18nTags.statusCard.posting) : $t(I18nTags.statusCard.submit_post)}
						</button>
					</div>
				</div>

				{#if error}
					<p class="compose-error" role="alert">{error}</p>
				{/if}
			</div>

			{#if showVisibilityMenu}
				<div
					class="visibility-menu-backdrop"
					role="button"
					tabindex="-1"
					aria-label={$t(I18nTags.statusCard.close_visibility_options)}
					onclick={() => (showVisibilityMenu = false)}
					onkeydown={(event) => {
						if (event.key === 'Escape') showVisibilityMenu = false;
					}}
				></div>
				<div class="visibility-menu dialog-theme-bg-color" role="menu">
					{#each visibilityOptions as option (option.value)}
						<button
							class="visibility-option"
							class:selected={option.value === visibility}
							type="button"
							role="menuitem"
							onclick={() => pickVisibility(option.value)}
						>
							<span class="material-symbols-outlined visibility-option-icon secondary-read-text-color">{option.icon}</span>
							<span class="visibility-option-text">
								<span class="visibility-option-label primary-read-text-color">{option.label}</span>
								<span class="visibility-option-desc secondary-read-text-color">{option.description}</span>
							</span>
							{#if option.value === visibility}
								<span class="material-symbols-outlined visibility-check secondary-theme-text-color">check</span>
							{/if}
						</button>
					{/each}
				</div>
			{/if}
		</div>
	</div>
{/if}

<style>
	.dialog-overlay {
		position: fixed;
		inset: 0;
		background: color-mix(in srgb, var(--shade) 12%, transparent);
		display: flex;
		align-items: flex-start;
		justify-content: center;
		z-index: 1000;
		padding-top: 12vh; /* fallback: no dvh support */
		padding-top: 12dvh;
	}

	.compose-dialog {
		position: relative;
		width: 530px;
		max-width: calc(100vw - 32px);
		border: 1px solid var(--border-color);
		box-shadow: 0 4px 16px 0 rgba(0, 0, 0, 0.24);
	}

	.dialog-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 16px 16px 8px;
	}

	.header-left {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}

	.dialog-avatar {
		width: 40px;
		height: 40px;
		border-radius: 50%;
		flex-shrink: 0;
	}

	.dialog-avatar-placeholder {
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--secondary-text);
		background: var(--background);
	}

	.dialog-user-info {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.dialog-user-name {
		font-size: var(--type-section-size);
		font-weight: 700;
		line-height: var(--type-section-leading);
	}

	.visibility-trigger-row {
		display: flex;
		align-items: center;
	}

	.visibility-arrow {
		font-size: var(--icon-nav);
		margin-right: 2px;
	}

	.visibility-trigger {
		display: flex;
		align-items: center;
		gap: 4px;
		background: none;
		border: none;
		padding: 2px 0;
		cursor: pointer;
		font-family: var(--font-family);
		font-size: var(--type-body-size);
		line-height: 1;
	}

	.visibility-trigger-icon {
		font-size: var(--icon-inline);
	}

	.dialog-close-btn {
		margin: 0;
		background: none;
	}

	.dialog-body {
		padding: 0 16px;
	}

	.spoiler-input {
		width: 100%;
		border: none;
		border-bottom: 1px solid var(--border-color);
		padding: 8px 0;
		background: transparent;
		color: var(--text);
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		outline: none;
	}

	.compose-textarea {
		width: 100%;
		height: 150px;
		resize: none;
		border: none;
		padding: 8px 0;
		background: transparent;
		color: var(--text);
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		line-height: 1.4;
		outline: none;
	}

	.dialog-bottom {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 4px 0 16px;
	}

	.toolbar {
		display: flex;
	}

	.toolbar-btn {
		margin: 0 4px 0 0;
		background: none;
	}

	.toolbar-btn:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}

	.toolbar-btn.active {
		color: var(--secondary);
	}

	.dialog-actions {
		display: flex;
		align-items: center;
	}

	.char-counter {
		margin-right: 16px;
		font-size: var(--type-button-size);
	}

	.cancel-btn {
		background: none;
		border: none;
		padding: 8px 12px;
		cursor: pointer;
		font-family: var(--font-family);
		font-size: var(--type-button-size);
	}

	.post-btn {
		border: none;
		margin-left: 8px;
		padding: 8px 24px;
		cursor: pointer;
		color: var(--alternate-text);
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		font-weight: 600;
	}

	.post-btn:hover:not(:disabled) {
		opacity: 0.92;
	}

	.post-btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.compose-error {
		margin: 0 0 12px;
		color: var(--error);
	}

	.reply-hint {
		margin: 0 0 4px;
		font-size: var(--type-small-size);
	}

	.visibility-menu-backdrop {
		position: fixed;
		inset: 0;
		z-index: 1002;
	}

	.visibility-menu {
		position: absolute;
		top: 62px;
		left: 64px;
		z-index: 1003;
		min-width: 280px;
		padding: 4px 0;
		border: 1px solid var(--border-color);
		box-shadow: 0 2px 10px 0 rgba(0, 0, 0, 0.2);
	}

	.visibility-option {
		display: flex;
		align-items: center;
		gap: 12px;
		width: 100%;
		padding: 10px 16px;
		border: none;
		background: none;
		cursor: pointer;
		text-align: left;
		font-family: var(--font-family);
	}

	.visibility-option:hover {
		background: var(--background);
	}

	.visibility-option-icon {
		font-size: var(--icon-nav);
	}

	.visibility-option-text {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
	}

	.visibility-option-label {
		font-size: var(--type-button-size);
		line-height: var(--type-button-leading);
	}

	.visibility-option-desc {
		font-size: var(--type-small-size);
		line-height: var(--type-small-leading);
	}

	.visibility-check {
		font-size: var(--icon-nav);
	}
</style>