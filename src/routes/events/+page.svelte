<script lang="ts">
	import { browser } from '$app/environment';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { isMobilizon, isMobilizonCached } from '$lib/api/events';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * Events shell, grey-not-hide counterpart to the Topbar Events link.
	 * The Topbar only links here when the home server is a Mobilizon instance
	 * (see `$lib/api/events`); the full Mobilizon GraphQL browse/create flow is
	 * a follow-up, so this page currently shows an honest empty or unsupported
	 * state.
	 */
	let mobilizon = $state<boolean | null>(null);

	$effect(() => {
		if (!browser) return;
		const uri = $auth.mastodonServerUri;
		if (!uri) {
			mobilizon = false;
			return;
		}
		const cached = isMobilizonCached(uri);
		if (cached !== null) {
			mobilizon = cached;
			return;
		}
		let cancelled = false;
		isMobilizon(uri)
			.then((value) => {
				if (!cancelled) mobilizon = value;
			})
			.catch(() => {
				if (!cancelled) mobilizon = false;
			});
		return () => {
			cancelled = true;
		};
	});
</script>

<svelte:head>
	<title>{$t(I18nTags.events.title)}, {APP_NAME}</title>
</svelte:head>

<main class="events-page">
	<header class="page-header">
		<h1 class="page-title">{$t(I18nTags.events.title)}</h1>
		<p class="page-sub secondary-read-text-color">{$t(I18nTags.events.page_sub)}</p>
	</header>

	{#if mobilizon === null}
		<p class="status-hint">{$t(I18nTags.events.loading)}</p>
	{:else if mobilizon}
		<div class="empty-state">
			<span class="material-icons empty-icon">calendar_month</span>
			<p class="empty-text primary-read-text-color">{$t(I18nTags.events.empty_title)}</p>
			<p class="empty-sub secondary-read-text-color">{$t(I18nTags.events.empty_sub)}</p>
		</div>
	{:else}
		<div class="empty-state">
			<span class="material-icons empty-icon">calendar_month</span>
			<p class="empty-text primary-read-text-color">{$t(I18nTags.events.unsupported_title)}</p>
			<p class="empty-sub secondary-read-text-color">{$t(I18nTags.events.unsupported_sub)}</p>
		</div>
	{/if}
</main>

<style>
	.events-page {
		max-width: 1080px;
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
	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 48px 24px;
		text-align: center;
	}
	.empty-icon {
		font-size: 64px;
		color: var(--disabled);
		margin-bottom: 16px;
	}
	.empty-text {
		font-size: 16px;
		font-weight: 600;
		margin: 0;
	}
	.empty-sub {
		font-size: 14px;
		margin: 8px 0 0;
	}
	.status-hint {
		color: var(--secondary-text);
	}
</style>
