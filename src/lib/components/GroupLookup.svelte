<script lang="ts">
	import { tick } from 'svelte';
	import SearchField from '$lib/components/SearchField.svelte';
	import { groupLookupOpen, closeGroupLookup } from '$lib/stores/groupLookup';

	/**
	 * The group lookup row: the row the strip's "Find a group"
	 * action opens above Suggested's content.
	 *
	 * It sits where an area filter row sits and draws through `SearchField`
	 * (the `lookup` placement), but it is not an area filter: Enter resolves a
	 * handle or re-queries the providers through `onsubmit`, it does not narrow
	 * tiles. What stays here is the surface's behaviour: focus on open, and
	 * Escape closing it and returning focus to the strip action.
	 */
	let {
		query = $bindable(''),
		onsubmit
	}: {
		/** The typed text; the page also uses it as its live tile filter. */
		query?: string;
		/** Enter or the magnifier: resolve the lookup. */
		onsubmit: () => void;
	} = $props();

	let inputEl = $state<HTMLInputElement | null>(null);

	async function close(): Promise<void> {
		query = '';
		closeGroupLookup();
		await tick();
		document.querySelector<HTMLElement>('[data-action-id="find-group"]')?.focus();
	}

	function onkeydown(event: KeyboardEvent): void {
		if (event.key !== 'Escape') return;
		event.preventDefault();
		void close();
	}

	$effect(() => {
		if ($groupLookupOpen) inputEl?.focus();
	});

	$effect(() => () => closeGroupLookup());
</script>

{#if $groupLookupOpen}
	<div class="group-lookup">
		<SearchField variant="lookup" bind:value={query} bind:inputEl {onsubmit} {onkeydown} />
	</div>
{/if}

<style>
	/* The area filter row's geometry: directly on the page frame, under the
	   header, above what it feeds, the same 420px measure. */
	.group-lookup {
		max-width: 420px;
		margin-bottom: 16px;
	}
</style>
