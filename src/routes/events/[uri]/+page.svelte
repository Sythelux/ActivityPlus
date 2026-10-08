<script lang="ts">
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { APP_NAME } from '$lib/constants';
	import { resolveStatusByUrl, getStatusContext } from '$lib/api';
	import { detectEventStatus, enrichEvent, type FediEvent } from '$lib/api/events';
	import EventDetailView from '$lib/components/EventDetailView.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * Event detail page `/events/<encoded uri>` (issue #63). The route param is
	 * the event's `uri`, not a home-server status id (a card in ANY feed links
	 * here the same way), so the home server's copy of the status is resolved
	 * via search (`resolveStatusByUrl`) on load, this is the path that also
	 * gets real comments (the status's own replies). For a Mobilizon event
	 * your server has never seen, this can come back empty; `/events/[host]/[uuid]`
	 * fetches straight from the instance instead, at the cost of comments.
	 */
	const uri = $derived(decodeURIComponent(page.params.uri ?? ''));
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let statusId = $state<string | null>(null);
	let event = $state<FediEvent | null>(null);
	let descendants = $state<Entity.Status[]>([]);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let refreshTick = $state(0);

	$effect(() => {
		if (!browser || !isAuthenticated || !uri) return;
		void refreshTick;

		let cancelled = false;
		loading = true;
		error = null;
		statusId = null;
		event = null;
		descendants = [];

		resolveStatusByUrl(uri)
			.then(async (resolved) => {
				if (cancelled) return;
				if (!resolved) {
					error = 'This event could not be found on your server.';
					return;
				}
				const target = resolved.reblog ?? resolved;
				const software = detectEventStatus(target);
				if (!software) {
					error = 'This post is not an event.';
					return;
				}
				statusId = target.id;
				event = await enrichEvent(target, software);
				const ctx = await getStatusContext(target.id).catch(() => null);
				if (!cancelled && ctx) {
					descendants = [...ctx.descendants].sort(
						(a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
					);
				}
			})
			.catch((e: unknown) => {
				if (!cancelled) error = e instanceof Error ? e.message : 'Could not load this event.';
			})
			.finally(() => {
				if (!cancelled) loading = false;
			});

		return () => {
			cancelled = true;
		};
	});
</script>

<svelte:head>
	<title>{event ? `${event.name} - ${APP_NAME}` : `${$t(I18nTags.events.title)} - ${APP_NAME}`}</title>
</svelte:head>

<main class="event-detail">
	{#if !isAuthenticated}
		<p class="status-hint">Sign in to view this event.</p>
	{:else if loading}
		<p class="status-hint">{$t(I18nTags.events.loading)}</p>
	{:else if error}
		<div class="status-hint error">
			<p>{error}</p>
			<button class="retry-btn secondary-theme-text-color" type="button" onclick={() => refreshTick++}>Retry</button>
		</div>
	{:else if event}
		<EventDetailView {event} {uri} {statusId} {descendants} onRefresh={() => refreshTick++} />
	{/if}
</main>

<style>
	.event-detail {
		max-width: 680px;
		margin: 0 auto;
		padding: 20px;
	}
	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}
	.retry-btn {
		background: none;
		border: none;
		padding: 0;
		cursor: pointer;
		font-family: var(--font-family);
		font-size: 14px;
		margin-top: 8px;
	}
</style>
