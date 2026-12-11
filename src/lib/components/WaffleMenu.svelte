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
	import { isComingSoon } from '$lib/constants';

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
			<!-- People: 2013's "Find people" lives in Explore › People. -->
			<a href="/explore/suggestions" class="waffle-item">
				<span class="material-symbols-outlined waffle-icon waffle-people">group</span>
				<span class="waffle-label">People</span>
			</a>
			<span class="waffle-item disabled" title={$t(I18nTags.nav.coming_soon)} aria-disabled="true">
				<span class="material-symbols-outlined waffle-icon waffle-neutral">photo</span>
				<span class="waffle-label">Photos</span>
			</span>
			<a href="/explore/hot" class="waffle-item">
				<span class="material-symbols-outlined waffle-icon waffle-whats-hot">local_fire_department</span>
				<span class="waffle-label">What's Hot</span>
			</a>
			{#if isComingSoon('/gatherings')}
				<span class="waffle-item disabled" title={$t(I18nTags.nav.coming_soon)} aria-disabled="true">
					<span class="material-symbols-outlined waffle-icon waffle-gatherings">videocam</span>
					<span class="waffle-label">{$t(I18nTags.gatherings.title)}</span>
				</span>
			{:else}
				<a href="/gatherings" class="waffle-item">
					<span class="material-symbols-outlined waffle-icon waffle-gatherings">videocam</span>
					<span class="waffle-label">{$t(I18nTags.gatherings.title)}</span>
				</a>
			{/if}
			{#if isComingSoon('/places')}
				<span class="waffle-item disabled" title={$t(I18nTags.nav.coming_soon)} aria-disabled="true">
					<span class="material-symbols-outlined waffle-icon waffle-places">place</span>
					<span class="waffle-label">{$t(I18nTags.places.title)}</span>
				</span>
			{:else if placesAvailable}
				<a href="/places" class="waffle-item">
					<span class="material-symbols-outlined waffle-icon waffle-places">place</span>
					<span class="waffle-label">{$t(I18nTags.places.title)}</span>
				</a>
			{:else}
				<span
					class="waffle-item disabled"
					title={$t(I18nTags.places.no_maps_provider_hint)}
					aria-disabled="true"
				>
					<span class="material-symbols-outlined waffle-icon waffle-places">place</span>
					<span class="waffle-label">{$t(I18nTags.places.title)}</span>
				</span>
			{/if}
			<span class="waffle-item disabled" title={$t(I18nTags.nav.coming_soon)} aria-disabled="true">
				<span class="material-symbols-outlined waffle-icon waffle-neutral">article</span>
				<span class="waffle-label">Pages</span>
			</span>
			<a href="/settings" class="waffle-item">
				<span class="material-symbols-outlined waffle-icon waffle-settings">settings</span>
				<span class="waffle-label">Settings</span>
			</a>
			<a href="/lists" class="waffle-item">
				<span class="material-symbols-outlined waffle-icon waffle-places">circles</span>
				<span class="waffle-label">Lists</span>
			</a>
			{#if isComingSoon('/groups')}
				<span class="waffle-item disabled" title={$t(I18nTags.nav.coming_soon)} aria-disabled="true">
					<span class="material-symbols-outlined waffle-icon waffle-groups">group</span>
					<span class="waffle-label">{$t(I18nTags.groups.title)}</span>
				</span>
			{:else}
				<a href="/groups" class="waffle-item">
					<span class="material-symbols-outlined waffle-icon waffle-groups">group</span>
					<span class="waffle-label">{$t(I18nTags.groups.title)}</span>
				</a>
			{/if}
			<a href="/notifications" class="waffle-item">
				<span class="material-symbols-outlined waffle-icon waffle-notifications">notifications</span>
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
				<span class="material-symbols-outlined waffle-icon waffle-settings">admin_panel_settings</span>
				<span class="waffle-label">Admin</span>
			</a>
		</div>
		{#if adminError}
			<p class="waffle-error" role="alert">{adminError}</p>
		{/if}
		<div class="waffle-footer">
			<a class="waffle-help" href="/search/operators">{$t(I18nTags.search.help)}</a>
		</div>
	</Popover>
</PopupButton>

<style>
	.waffle-header {
		font-size: var(--type-meta-size);
		font-weight: 400;
		color: var(--secondary-text);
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
		color: var(--text);
		transition: background var(--motion-fast) var(--ease-out);
	}
	.waffle-item:hover {
		background: var(--surface-hover);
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
		font-size: var(--icon-standard);
	}
	.waffle-label {
		font-size: var(--type-meta-size);
	}
	/* One hue family per area: the Waffle item and that area's
	   local primary action read the same token. */
	.waffle-people { color: var(--area-people); }
	.waffle-groups { color: var(--area-groups); }
	.waffle-notifications { color: var(--area-notifications); }
	.waffle-whats-hot { color: var(--area-whats-hot); }
	.waffle-gatherings { color: var(--area-gatherings); }
	.waffle-places { color: var(--area-places); }
	.waffle-settings { color: var(--area-settings); }
	.waffle-neutral { color: var(--secondary-text); }
	.waffle-item.waffle-disabled {
		opacity: 0.4;
		pointer-events: none;
		cursor: default;
	}
	.waffle-error {
		margin: 8px 0 0;
		font-size: var(--type-meta-size);
		color: var(--error);
	}
	.waffle-footer {
		border-top: 1px solid var(--border-color);
		padding-top: 8px;
		margin-top: 8px;
		text-align: center;
	}
	.waffle-help {
		font-size: var(--type-meta-size);
		color: var(--primary);
	}
</style>
