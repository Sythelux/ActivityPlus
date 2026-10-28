<script lang="ts">
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { APP_NAME } from '$lib/constants';
	import { resolveStatusByUrl, getStatusContext } from '$lib/api';
	import { getEventProviderBackend } from '$lib/api/eventProviders';
	import type { FediEvent } from '$lib/api/events';
	import EventDetailView from '$lib/components/EventDetailView.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * Short event-detail route `/events/<host>/<uuid>` (issue #63 follow-up),
	 * e.g. `/events/mobilize.berlin/6b31bce0-f054-4789-a8e7-661b65fa9d5a`,
	 * much friendlier to type/share than `/events/<percent-encoded uri>`.
	 *
	 * **Mobilizon-only for now**: it goes straight through the event-provider
	 * facade's `mobilizon` backend (public GraphQL `event(uuid)`, no auth, CORS
	 * open; see `$lib/api/eventProviders/mobilizon.ts`), which works even when
	 * your own server has never seen this event (unlike `/events/[uri]`, which
	 * needs your server to already have, or be able to resolve, a local copy).
	 * The tradeoff: no `organizerActor`-side comments unless your server
	 * happens to also resolve the status, attempted best-effort, never
	 * blocking the event itself from showing.
	 */
	const host = $derived(page.params.host ?? '');
	const uuid = $derived(page.params.uuid ?? '');
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let event = $state<FediEvent | null>(null);
	let statusId = $state<string | null>(null);
	let descendants = $state<Entity.Status[]>([]);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let refreshTick = $state(0);

	$effect(() => {
		if (!browser || !isAuthenticated || !host || !uuid) return;
		void refreshTick;

		let cancelled = false;
		loading = true;
		error = null;
		event = null;
		statusId = null;
		descendants = [];

		getEventProviderBackend('mobilizon')
			.getPublicEvent(host, uuid)
			.then(async (fetched) => {
				if (cancelled) return;
				if (!fetched) {
					error = 'This event could not be found. Only Mobilizon instances are supported on this short link.';
					return;
				}
				event = fetched;
				// Best-effort: your server may already have (or be able to resolve) a
				// local copy, which is what unlocks comments. Never blocks the event
				// itself from showing when it doesn't.
				const resolved = await resolveStatusByUrl(fetched.uri).catch(() => null);
				if (cancelled || !resolved) return;
				const target = resolved.reblog ?? resolved;
				statusId = target.id;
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
		<EventDetailView {event} uri={event.uri} {statusId} {descendants} onRefresh={() => refreshTick++} />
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
