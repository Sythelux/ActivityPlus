<script lang="ts">
	import { goto } from '$app/navigation';
	import PopupButton from '$lib/components/PopupButton.svelte';
	import Popover from '$lib/components/Popover.svelte';
	import { topbarPopup } from '$lib/stores/topbarPopup';
	import { auth, OAUTH_NEXT_KEY, ScopeRejectedError } from '$lib/stores/auth';
	import { hasAdminRole } from '$lib/api/admin';
	import { hasAdminOAuthScope } from '$lib/api/oauth_scopes';
	import { settings } from '$lib/stores/settings';
	import { I18nTags } from '$lib/i18n/tags';
	import { t } from '$lib/i18n';

	/**
	 * WaffleMenu: "More from Activity+" apps grid.
	 * Uses PopupButton for the shared shell, Popover for the popup.
	 * Cross-closes with NotificationPanel via topbarPopup store.
	 *
	 * Admin tile: always visible. Greyed (not navigable) unless
	 * `currentUserAccount.role` is admin/mod. When selectable and the token
	 * lacks admin scope, click starts the second OAuth (“request more scopes”)
	 * then continues to `/admin`.
	 */
	let open = $state(false);
	let adminBusy = $state(false);
	let adminError = $state('');

	const isAdminRole = $derived(
		$auth.currentUserAccount ? hasAdminRole($auth.currentUserAccount) : false
	);
	const adminSelectable = $derived(isAdminRole && !adminBusy);
	// Places needs a Maps search provider (Settings → Providers → Maps),
	// same "off until configured" rule as Gatherings' video providers.
	const placesAvailable = $derived(Boolean($settings.mapsSearchProvider));

	// When our open state changes, update the store
	$effect(() => {
		if (open) {
			topbarPopup.set('waffle');
		} else if ($topbarPopup === 'waffle') {
			topbarPopup.set(null);
		}
	});

	// When another popup opens, close ourselves
	$effect(() => {
		if ($topbarPopup !== 'waffle' && open) {
			open = false;
		}
	});

	async function onAdminClick(e: MouseEvent): Promise<void> {
		if (!isAdminRole || adminBusy) {
			e.preventDefault();
			return;
		}
		// Already have admin scope on the token → straight to the panel.
		if (hasAdminOAuthScope($auth.tokenScope)) return;

		e.preventDefault();
		adminBusy = true;
		adminError = '';
		try {
			const authorizeUrl = await auth.registerApplication('admin');
			if (!authorizeUrl) throw new Error($t(I18nTags.oauth.no_auth_url));
			if (typeof sessionStorage !== 'undefined') {
				sessionStorage.setItem(OAUTH_NEXT_KEY, '/admin');
			}
			open = false;
			window.location.href = authorizeUrl;
		} catch (err) {
			if (err instanceof ScopeRejectedError) {
				open = false;
				await goto(`/admin?scopes_declined=${encodeURIComponent(err.scopes.join(', '))}`);
			} else {
				adminError = err instanceof Error ? err.message : String(err);
			}
			adminBusy = false;
		}
	}
</script>

<PopupButton icon="apps" label="More from Activity+" bind:open>
	<Popover onclose={() => (open = false)}>
		<div class="waffle-header">More from Activity+</div>
		<div class="waffle-grid">
			<!-- People: 2013's "Find people" lives in Explore › People (issue #70). -->
			<a href="/explore/suggestions" class="waffle-item">
				<span class="material-symbols-outlined waffle-icon waffle-blue">group</span>
				<span class="waffle-label">People</span>
			</a>
			<span class="waffle-item disabled" title={$t(I18nTags.nav.coming_soon)} aria-disabled="true">
				<span class="material-symbols-outlined waffle-icon waffle-blue-light">photo</span>
				<span class="waffle-label">Photos</span>
			</span>
			<a href="/explore/hot" class="waffle-item">
				<span class="material-symbols-outlined waffle-icon waffle-orange">local_fire_department</span>
				<span class="waffle-label">What's Hot</span>
			</a>
			<a href="/gatherings" class="waffle-item">
				<span class="material-symbols-outlined waffle-icon waffle-green">videocam</span>
				<span class="waffle-label">{$t(I18nTags.gatherings.title)}</span>
			</a>
			{#if placesAvailable}
				<a href="/places" class="waffle-item">
					<span class="material-symbols-outlined waffle-icon waffle-red">place</span>
					<span class="waffle-label">{$t(I18nTags.places.title)}</span>
				</a>
			{:else}
				<span
					class="waffle-item disabled"
					title={$t(I18nTags.places.no_maps_provider_hint)}
					aria-disabled="true"
				>
					<span class="material-symbols-outlined waffle-icon waffle-red">place</span>
					<span class="waffle-label">{$t(I18nTags.places.title)}</span>
				</span>
			{/if}
			<span class="waffle-item disabled" title={$t(I18nTags.nav.coming_soon)} aria-disabled="true">
				<span class="material-symbols-outlined waffle-icon waffle-grey">article</span>
				<span class="waffle-label">Pages</span>
			</span>
			<a href="/settings" class="waffle-item">
				<span class="material-symbols-outlined waffle-icon waffle-grey">settings</span>
				<span class="waffle-label">Settings</span>
			</a>
			<a href="/lists" class="waffle-item">
				<span class="material-symbols-outlined waffle-icon waffle-red">circles</span>
				<span class="waffle-label">Lists</span>
			</a>
			<a href="/groups" class="waffle-item">
				<span class="material-symbols-outlined waffle-icon waffle-blue">group</span>
				<span class="waffle-label">{$t(I18nTags.groups.title)}</span>
			</a>
			<a href="/notifications" class="waffle-item">
				<span class="material-symbols-outlined waffle-icon waffle-amber">notifications</span>
				<span class="waffle-label">Notifications</span>
			</a>
			<a
				href="/admin"
				class="waffle-item"
				class:waffle-disabled={!adminSelectable}
				aria-disabled={!adminSelectable}
				title={isAdminRole
					? adminBusy
						? 'Requesting admin access…'
						: 'Admin'
					: 'Admin, your account is not an admin on this server'}
				onclick={(e) => void onAdminClick(e)}
			>
				<span class="material-symbols-outlined waffle-icon waffle-admin">admin_panel_settings</span>
				<span class="waffle-label">Admin</span>
			</a>
		</div>
		{#if adminError}
			<p class="waffle-error" role="alert">{adminError}</p>
		{/if}
		<div class="waffle-footer">
			<span class="waffle-help disabled" title={$t(I18nTags.nav.coming_soon)} aria-disabled="true">Help</span>
		</div>
	</Popover>
</PopupButton>

<style>
	.waffle-header {
		font-size: 11px;
		font-weight: 600;
		letter-spacing: 0.02em;
		color: #424753;
		padding: 0 0 8px;
	}
	.waffle-grid {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 4px;
	}
	.waffle-item {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		padding: 8px;
		border-radius: 2px;
		text-decoration: none;
		color: #1b1c1c;
		transition: background 0.16s;
	}
	.waffle-item:hover {
		background: #f5f3f3;
		text-decoration: none;
	}
	/* Grey not hide: keep the element hoverable so its title tooltip is
	   reachable, but signal non-actionability and block the hover highlight. */
	.waffle-item.disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
	.waffle-item.disabled:hover {
		background: transparent;
	}
	.waffle-icon {
		font-size: 24px;
	}
	.waffle-label {
		font-size: 11px;
	}
	.waffle-blue { color: #1a73e8; }
	.waffle-blue-light { color: #4285f4; }
	.waffle-orange { color: #ea4335; }
	.waffle-green { color: #34a853; }
	.waffle-grey { color: #5f6368; }
	.waffle-red { color: #db4437; }
	.waffle-amber { color: #f9ab00; }
	.waffle-admin { color: #5f6368; }
	.waffle-item.waffle-disabled {
		opacity: 0.4;
		pointer-events: none;
		cursor: default;
	}
	.waffle-error {
		margin: 8px 0 0;
		font-size: 11px;
		color: #d93025;
	}
	.waffle-footer {
		border-top: 1px solid #e3e2e2;
		padding-top: 8px;
		margin-top: 8px;
		text-align: center;
	}
	.waffle-help {
		font-size: 11px;
		color: #1a73e8;
	}
	/* Grey not hide: hoverable so the title tooltip is reachable. */
	.waffle-help.disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
</style>
