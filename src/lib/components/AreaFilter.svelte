<script lang="ts">
	import SearchField from '$lib/components/SearchField.svelte';
	import { areaFilterOpen, closeAreaFilter, openAreaFilter } from '$lib/stores/areaFilter';
	import type { AreaFilterArea } from '$lib/areaFilter';

	/**
	 * The area filter row.
	 *
	 * One strip magnifier, one surface. A page whose data can be narrowed renders
	 * this row under its header and filters what is already on screen from the
	 * bound `query`, no request per keystroke, and no filter box of its own
	 * beside this one.
	 *
	 * The row draws through `SearchField`'s `filter` placement, so the geometry,
	 * the clear-then-close button and the copy are the control's, identical in
	 * every area. What stays here is only the surface's behaviour: when it is
	 * open, how it focuses, and how it closes (Escape, or its own button once the
	 * query is empty).
	 *
	 * It closes on unmount, so switching tabs inside an area starts from a clean
	 * page rather than filtering a list you did not type into, the same
	 * reasoning that makes the Settings search end when you pick a category.
	 */
	let {
		area,
		query = $bindable('')
	}: {
		/** Which area this row is; the strip's magnifier opens exactly one. */
		area: AreaFilterArea;
		/** The live query. The page reads it to narrow its own data. */
		query?: string;
	} = $props();

	const open = $derived($areaFilterOpen === area);
	let inputEl = $state<HTMLInputElement | null>(null);

	function close(): void {
		query = '';
		closeAreaFilter();
	}

	/** Escape empties the field first, then closes the row: one step back each time. */
	function onkeydown(event: KeyboardEvent): void {
		if (event.key !== 'Escape') return;
		event.preventDefault();
		if (query) {
			query = '';
			inputEl?.focus();
			return;
		}
		close();
	}

	/** `/` opens the row from anywhere on the page, like a search field would. */
	function onwindowkeydown(event: KeyboardEvent): void {
		if (event.key !== '/' || open) return;
		const target = event.target as HTMLElement | null;
		const tag = target?.tagName;
		const typing =
			tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(target?.isContentEditable);
		if (typing) return;
		event.preventDefault();
		openAreaFilter(area);
	}

	// The magnifier opened the row: put the caret in it, so the next keystroke
	// lands in the field instead of nowhere.
	$effect(() => {
		if (!open) return;
		inputEl?.focus();
	});

	$effect(() => () => closeAreaFilter());
</script>

<svelte:window onkeydown={onwindowkeydown} />

{#if open}
	<div class="area-filter">
		<SearchField variant="filter" bind:value={query} bind:inputEl onclose={close} {onkeydown} />
	</div>
{/if}

<style>
	/* The row sits directly on the page frame, under the header and above what it
	   filters, the Settings cross-category row's geometry, so the app has one
	   filter row rather than one per area. The measure is the Settings row's. */
	.area-filter {
		max-width: 420px;
		margin-bottom: 16px;
	}
</style>
