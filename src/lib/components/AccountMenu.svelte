<script lang="ts">
	import { auth } from '$lib/stores/auth';
	import { sanitizeHtml } from '$lib/sanitize';
	import Popover from '$lib/components/Popover.svelte';
	import { topbarPopup } from '$lib/stores/topbarPopup';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * AccountMenu: avatar button in the topbar that opens the account popover
	 * (view profile / settings / log out), ported from the old Vue drawer's
	 * logout entry (`src.bak` drawer, i18n keys `drawer_logout` /
	 * `drawer_do_logout_message_*` predate this port and were unused until now).
	 * Uses Popover for the shared shell like WaffleMenu/NotificationPanel, but
	 * with the avatar image as the trigger instead of PopupButton's icon.
	 */

	const currentUser = $derived($auth.currentUserAccount);

	let open = $state(false);
	let confirmingLogout = $state(false);

	$effect(() => {
		if (open) {
			topbarPopup.set('account');
		} else if ($topbarPopup === 'account') {
			topbarPopup.set(null);
		}
	});

	$effect(() => {
		if ($topbarPopup !== 'account' && open) {
			open = false;
		}
	});

	// Reset the logout confirmation whenever the menu closes, regardless of
	// how it closed (self-toggle, click outside, Escape, another popup opening).
	$effect(() => {
		if (!open) confirmingLogout = false;
	});

	function close(): void {
		open = false;
	}

	function logout(): void {
		auth.clearAuth();
		// Full reload (not goto) so no stale in-memory state survives sign-out.
		location.href = '/login';
	}
</script>

{#if currentUser}
	<div class="account-menu-wrap">
		<button
			class="avatar-trigger"
			class:active={open}
			type="button"
			aria-label={$t(I18nTags.drawer.profile)}
			aria-haspopup="true"
			aria-expanded={open}
			onclick={() => (open = !open)}
		>
			<img class="avatar-img" src={currentUser.avatar} alt="" />
		</button>

		{#if open}
			<Popover onclose={close}>
				<div class="account-header">
					<img class="account-avatar" src={currentUser.avatar} alt="" />
					<div class="account-identity">
						<span class="account-name">{@html sanitizeHtml(currentUser.display_name || currentUser.username)}</span>
						<span class="account-handle">@{currentUser.acct}</span>
					</div>
				</div>

				<div class="account-links">
					<a class="account-link" href={`/accounts/${encodeURIComponent(currentUser.acct)}`} onclick={close}>
						{$t(I18nTags.drawer.profile)}
					</a>
					<a class="account-link" href="/settings" onclick={close}>
						{$t(I18nTags.drawer.settings)}
					</a>
				</div>

				<div class="account-footer">
					{#if confirmingLogout}
						<span class="logout-confirm-text">{$t(I18nTags.drawer.do_logout_message_confirm)}</span>
						<div class="logout-confirm-actions">
							<button type="button" class="logout-btn logout-cancel" onclick={() => (confirmingLogout = false)}>
								{$t(I18nTags.drawer.do_logout_message_no)}
							</button>
							<button type="button" class="logout-btn logout-confirm" onclick={logout}>
								{$t(I18nTags.drawer.do_logout_message_yes)}
							</button>
						</div>
					{:else}
						<button type="button" class="account-link logout-link" onclick={() => (confirmingLogout = true)}>
							{$t(I18nTags.drawer.logout)}
						</button>
					{/if}
				</div>
			</Popover>
		{/if}
	</div>
{/if}

<style>
	.account-menu-wrap {
		position: relative;
		margin-left: 8px;
	}

	.avatar-trigger {
		display: flex;
		padding: 0;
		border: none;
		background: transparent;
		border-radius: 50%;
		cursor: pointer;
	}
	.avatar-img {
		width: 32px;
		height: 32px;
		border-radius: 50%;
		object-fit: cover;
		border: 1px solid transparent;
		transition: border-color var(--motion-fast) var(--ease-out);
	}
	.avatar-trigger:hover .avatar-img,
	.avatar-trigger.active .avatar-img {
		border-color: var(--track);
	}

	.account-header {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 4px 4px 12px;
	}
	.account-avatar {
		width: 40px;
		height: 40px;
		border-radius: 50%;
		object-fit: cover;
		flex-shrink: 0;
	}
	.account-identity {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.account-name {
		font-size: var(--type-button-size);
		font-weight: 600;
		color: var(--text);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.account-handle {
		font-size: var(--type-small-size);
		color: var(--secondary-text);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.account-links {
		display: flex;
		flex-direction: column;
		border-top: 1px solid var(--border-color);
		padding: 4px 0;
	}
	.account-link {
		display: block;
		width: 100%;
		padding: 8px 4px;
		font-size: var(--type-button-size);
		font-family: inherit;
		color: var(--text);
		text-decoration: none;
		background: none;
		border: none;
		text-align: left;
		cursor: pointer;
		border-radius: 2px;
		transition: background var(--motion-fast) var(--ease-out);
	}
	.account-link:hover {
		background: var(--surface-hover);
		text-decoration: none;
	}

	.account-footer {
		border-top: 1px solid var(--border-color);
		padding-top: 4px;
	}
	.logout-link {
		color: var(--error);
	}

	.logout-confirm-text {
		display: block;
		padding: 8px 4px 4px;
		font-size: var(--type-small-size);
		color: var(--secondary-text);
	}
	.logout-confirm-actions {
		display: flex;
		justify-content: flex-end;
		gap: 8px;
		padding: 4px;
	}
	.logout-btn {
		padding: 6px 12px;
		font-size: var(--type-button-size);
		font-weight: 600;
		font-family: inherit;
		border: none;
		border-radius: 2px;
		cursor: pointer;
		transition: background var(--motion-fast) var(--ease-out);
	}
	.logout-cancel {
		background: transparent;
		color: var(--text);
	}
	.logout-cancel:hover {
		background: var(--surface-hover);
	}
	.logout-confirm {
		background: var(--error);
		color: var(--alternate-text);
	}
	.logout-confirm:hover {
		background: color-mix(in srgb, var(--error) 88%, var(--shade));
	}
</style>
