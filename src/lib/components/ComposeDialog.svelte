<script lang="ts">
	import { browser } from '$app/environment';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { postStatus } from '$lib/api';

	/**
	 * Mastodon character limit (same hardcoded 500 the old Vue dialog used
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
	// Followers-only, Unlisted, Direct) + getVisibilityDescInfo() in src.bak/util.ts
	// + the English labels in src.bak/i18n/en.ts.
	const VISIBILITY_OPTIONS: VisibilityOption[] = [
		{ value: 'public', label: 'Public', description: 'Post to public timelines', icon: 'public' },
		{ value: 'private', label: 'Followers-only', description: 'Post to followers only', icon: 'lock' },
		{ value: 'unlisted', label: 'Unlisted', description: 'Do not post to public timelines', icon: 'lock_open' },
		{ value: 'direct', label: 'Direct', description: 'Post to mentioned users only', icon: 'email' }
	];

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
		VISIBILITY_OPTIONS.find((option) => option.value === visibility) ?? VISIBILITY_OPTIONS[0]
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
		aria-label="Close compose dialog"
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
			aria-label="Compose a new post"
			tabindex="-1"
		>
			<header class="dialog-header">
				<div class="header-left">
					{#if currentUser}
						<img class="dialog-avatar" src={currentUser.avatar} alt="" />
					{:else}
						<span class="dialog-avatar dialog-avatar-placeholder">
							<span class="material-icons">account_circle</span>
						</span>
					{/if}
					<div class="dialog-user-info">
						{#if currentUser}
							<span class="dialog-user-name">{currentUser.display_name}</span>
						{/if}
						<div class="visibility-trigger-row">
							<span class="material-icons visibility-arrow secondary-theme-text-color">keyboard_arrow_down</span>
							<button
								class="visibility-trigger"
								type="button"
								aria-haspopup="menu"
								aria-expanded={showVisibilityMenu}
								onclick={() => (showVisibilityMenu = !showVisibilityMenu)}
							>
								<span class="visibility-trigger-label primary-read-text-color">{selectedVisibility.label}</span>
								<span class="material-icons visibility-trigger-icon secondary-read-text-color">{selectedVisibility.icon}</span>
							</button>
						</div>
					</div>
				</div>
				<button class="circle-btn dialog-close-btn" type="button" aria-label="Close" onclick={closeDialog}>
					<span class="material-icons secondary-read-text-color">close</span>
				</button>
			</header>

			<div class="dialog-body">
				{#if in_reply_to_id}
					<p class="reply-hint secondary-read-text-color">
						Replying to {presetMentions.length > 0 ? `@${presetMentions[0].replace(/^@/, '')}` : 'this post'}
					</p>
				{/if}
				{#if showSpoiler}
					<input
						class="spoiler-input"
						type="text"
						placeholder="Write your warning here"
						bind:value={spoilerText}
						maxlength={STATUS_MAX_LENGTH}
					/>
				{/if}
				<textarea
					class="compose-textarea"
					placeholder="What's on your mind?"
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
							title="Media upload coming soon"
							aria-label="Attach media (coming soon)"
						>
							<span class="material-icons secondary-read-text-color">camera_alt</span>
						</button>
						<button
							class="circle-btn toolbar-btn"
							class:active={showSpoiler}
							type="button"
							title="Add a content warning"
							aria-label="Add a content warning"
							onclick={() => (showSpoiler = !showSpoiler)}
						>
							<span
								class="material-icons {showSpoiler ? 'secondary-theme-text-color' : 'secondary-read-text-color'}"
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
							Cancel
						</button>
						<button
							class="post-btn primary-theme-bg-color"
							type="button"
							disabled={!canPost}
							onclick={() => void submit()}
						>
							{posting ? 'Posting…' : 'Post'}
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
					aria-label="Close visibility options"
					onclick={() => (showVisibilityMenu = false)}
					onkeydown={(event) => {
						if (event.key === 'Escape') showVisibilityMenu = false;
					}}
				></div>
				<div class="visibility-menu dialog-theme-bg-color" role="menu">
					{#each VISIBILITY_OPTIONS as option (option.value)}
						<button
							class="visibility-option"
							class:selected={option.value === visibility}
							type="button"
							role="menuitem"
							onclick={() => pickVisibility(option.value)}
						>
							<span class="material-icons visibility-option-icon secondary-read-text-color">{option.icon}</span>
							<span class="visibility-option-text">
								<span class="visibility-option-label primary-read-text-color">{option.label}</span>
								<span class="visibility-option-desc secondary-read-text-color">{option.description}</span>
							</span>
							{#if option.value === visibility}
								<span class="material-icons visibility-check secondary-theme-text-color">check</span>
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
		background: rgba(0, 0, 0, 0.12);
		display: flex;
		align-items: flex-start;
		justify-content: center;
		z-index: 1000;
		padding-top: 12vh;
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
		font-size: 15px;
		font-weight: 600;
		line-height: 1.2;
	}

	.visibility-trigger-row {
		display: flex;
		align-items: center;
	}

	.visibility-arrow {
		font-size: 18px;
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
		font-size: 13px;
		line-height: 1;
	}

	.visibility-trigger-icon {
		font-size: 16px;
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
		font-size: 15px;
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
		font-size: 15px;
		line-height: 1.5;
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
		font-size: 14px;
	}

	.cancel-btn {
		background: none;
		border: none;
		padding: 8px 12px;
		cursor: pointer;
		font-family: var(--font-family);
		font-size: 15px;
	}

	.post-btn {
		border: none;
		margin-left: 8px;
		padding: 8px 24px;
		cursor: pointer;
		color: var(--alternate-text);
		font-family: var(--font-family);
		font-size: 15px;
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
		font-size: 13px;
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
		font-size: 20px;
	}

	.visibility-option-text {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
	}

	.visibility-option-label {
		font-size: 14px;
		line-height: 1.3;
	}

	.visibility-option-desc {
		font-size: 12px;
		line-height: 1.3;
	}

	.visibility-check {
		font-size: 18px;
	}
</style>