<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import { browser } from '$app/environment';
	import type { Entity } from 'megalodon';
	import { auth } from '$lib/stores/auth';
	import { getAccountsInList } from '$lib/api';
	import { loadLists } from '$lib/stores/lists';
	import { t, translateCurrent } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import ListEditor from '$lib/components/ListEditor.svelte';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';

	/**
	 * /lists, *People → Your circles*.
	 *
	 * A list is represented **once**, as a coloured disc in the band that
	 * `ListEditor` draws: one flat disc per circle, a palette hue per list, its
	 * name and a bare count inside, no member faces at rest, and the "+" disc as
	 * the only way to create one. That is the 2013 surface.
	 *
	 * The invented card list that used to sit underneath it, full-width cards,
	 * one blue badge for every circle, four avatars clipped by the rim, "N
	 * members" outside the disc, edit/delete icons per row and a second create
	 * form, is gone. Renaming and deleting live in the circle's own page
	 * (`/lists/[id]/manage`), which every disc links to.
	 */
	const isAuthenticated = $derived(Boolean($auth.accessToken));

	let lists = $state<Entity.List[]>([]);
	let membersByList = $state<Record<string, Entity.Account[]>>({});
	let loading = $state(false);
	let error = $state<string | null>(null);

	$effect(() => {
		if (!browser || !isAuthenticated) return;

		let cancelled = false;
		loading = true;
		error = null;

		(async () => {
			try {
				const fetched = await loadLists();
				if (cancelled) return;
				lists = fetched;

				// Member counts per circle, fetched in parallel. A single circle
				// failing (e.g. deleted server-side) must not blank the page.
				const results = await Promise.allSettled(fetched.map((l) => getAccountsInList(l.id)));
				if (cancelled) return;
				const next: Record<string, Entity.Account[]> = {};
				fetched.forEach((l, i) => {
					next[l.id] = results[i].status === 'fulfilled' ? results[i].value : [];
				});
				membersByList = next;
			} catch (err: unknown) {
				if (cancelled) return;
				error = err instanceof Error ? err.message : translateCurrent(I18nTags.lists.failed_to_load);
			} finally {
				if (!cancelled) loading = false;
			}
		})();

		return () => {
			cancelled = true;
		};
	});
</script>

<svelte:head>
	<title>{$t(I18nTags.lists.title)}, {APP_NAME}</title>
</svelte:head>

<div class="page-frame page-frame--lake">
	{#if !isAuthenticated}
		<EmptyState tone="signedOut" title={$t(I18nTags.lists.sign_in)} />
	{:else}
		<PageHeader description={$t(I18nTags.lists.page_sub)} />

		{#if error}
			<p class="status-hint error">{error}</p>
		{/if}

		{#if loading}
			<EmptyState tone="loading" title={$t(I18nTags.lists.loading)} />
		{:else}
			<!-- The band is the page: one disc per circle, the "+" disc creates
			     (docs/Animations.md → "Circle editor"). -->
			<ListEditor bind:lists bind:membersByList />

			{#if lists.length === 0}
				<EmptyState
					icon="group_work"
					title={$t(I18nTags.lists.empty_title)}
					description={$t(I18nTags.lists.empty_sub)}
				/>
			{/if}
		{/if}
	{/if}
</div>

<style>
	/* Lists use the wide card-lake role; the band owns all card chrome. */
	.status-hint {
		color: var(--secondary-text);
	}
	.status-hint.error {
		color: var(--error);
	}
</style>
