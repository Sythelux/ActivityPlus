<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import CatchUpView from '$lib/components/CatchUpView.svelte';
	import { auth } from '$lib/stores/auth';
	import { CATCH_UP_PARAM, parseCatchUp, type CatchUpScope } from '$lib/catchUp/model';
	import { rememberStep } from '$lib/stores/catchUpWindow';
	import type { CatchUpStep } from '$lib/catchUp/scope';

	/**
	 * What a stream route renders: the live stream, or, with `?catch-up=` on,
	 * the bounded view of that same stream.
	 *
	 * Catch up is a state of the route, not a page. The two are never mounted
	 * together (the live stream opens its own subscription on mount), and the
	 * view is keyed by scope so leaving one list's catch-up and entering
	 * another's starts clean: no rows, no window, no outcome carry over.
	 */
	let { scope, live, label }: { scope: CatchUpScope; live: Snippet; label?: string } = $props();

	const catchUp = $derived(parseCatchUp(page.url.searchParams.get(CATCH_UP_PARAM)));

	function go(mutate: (url: URL) => void): void {
		const url = new URL(page.url);
		mutate(url);
		void goto(`${url.pathname}${url.search}`, { replaceState: true, keepFocus: true, noScroll: true });
	}

	/** Done: back to the live stream. Replaces the entry so back does not return to a finished view. */
	function done(): void {
		go((url) => url.searchParams.delete(CATCH_UP_PARAM));
	}

	/** A new step re-queries (the window prop changes) and is remembered for this scope only. */
	function select(step: CatchUpStep, window: string): void {
		rememberStep(scope, step);
		go((url) => url.searchParams.set(CATCH_UP_PARAM, window));
	}
</script>

{#if catchUp && $auth.accessToken}
	{#key scope}
		<CatchUpView {scope} window={catchUp} {label} onDone={done} onSelect={select} />
	{/key}
{:else}
	{@render live()}
{/if}
