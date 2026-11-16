<script lang="ts">
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import type { CatchUpWindow } from '$lib/catchUp/model';
	import { stepOfWindow, windowSteps, CATCH_UP_STEPS, type CatchUpStep } from '$lib/catchUp/scope';

	/**
	 * The catch-up window: exactly three steps, 1h, the configured middle, 12h.
	 *
	 * Honest caveat (read before "fixing" it): the SHAPE of this control is the
	 * 2013 per-circle volume control, a three-step pop-out. Its MEANING here is
	 * different: it chooses how far back the window reaches, not how many posts
	 * a list contributes. Anyone who remembers the original will read it as a
	 * bug; it is a borrowed shape with our meaning inside it. It models the
	 * window only, never a per-circle post volume.
	 *
	 * One component, so the list's own "In this list" card can move
	 * it without rewriting it; until that card exists it sits in the scope card
	 * for every scope. It is a radiogroup: arrow keys move and choose, Tab
	 * enters and leaves once, and the selected step is the checked radio.
	 */
	let {
		window,
		middleHours,
		onselect
	}: {
		window: CatchUpWindow;
		/** The configured middle step (`$settings.catchUpMiddleHours`). */
		middleHours: number;
		onselect: (step: CatchUpStep, window: CatchUpWindow) => void;
	} = $props();

	const steps = $derived(windowSteps(middleHours));
	const selected = $derived(stepOfWindow(window, middleHours));
	// Roving tabindex: the selected step, or the first when the URL names a window the control does not offer.
	const tabStop = $derived(selected ?? 'low');
	let group: HTMLDivElement | undefined = $state();

	function choose(index: number): void {
		onselect(CATCH_UP_STEPS[index], steps[index]);
	}

	function onkeydown(event: KeyboardEvent, index: number): void {
		let next = index;
		if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % 3;
		else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index + 2) % 3;
		else if (event.key === 'Home') next = 0;
		else if (event.key === 'End') next = 2;
		else return;
		event.preventDefault();
		choose(next);
		group?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
	}
</script>

<div class="window" role="radiogroup" aria-label={$t(I18nTags.catchUp.window_label)} bind:this={group}>
	{#each steps as step, index (CATCH_UP_STEPS[index])}
		{@const hours = parseInt(step, 10)}
		<button
			type="button"
			role="radio"
			class="step"
			aria-checked={selected === CATCH_UP_STEPS[index]}
			tabindex={tabStop === CATCH_UP_STEPS[index] ? 0 : -1}
			title={$t(I18nTags.catchUp.window_option_title, { count: hours })}
			onclick={() => choose(index)}
			onkeydown={(event) => onkeydown(event, index)}
		>
			{$t(I18nTags.settings.catch_up_hours_option, { n: hours })}
		</button>
	{/each}
</div>

<style>
	/*
	 * The app's inline-tab language (DESIGN "Inline tabs"): 13px/600, neutral
	 * inactive text, a 3px `--primary` underline on the active step, no box and
	 * no pill. Radiogroup semantics stay; only the drawing is a tab strip.
	 */
	.window {
		display: inline-flex;
		align-items: stretch;
		flex: 0 0 auto;
		gap: 20px;
	}
	.step {
		margin: 0;
		padding: 6px 2px;
		font-family: var(--font-family);
		font-size: var(--type-body-size);
		font-weight: 600;
		line-height: var(--type-body-leading);
		color: var(--secondary-text);
		background: none;
		border: none;
		border-bottom: 3px solid transparent;
		cursor: pointer;
		white-space: nowrap;
		transition: color var(--motion-fast) var(--ease-out);
	}
	.step:hover {
		color: var(--primary);
	}
	.step[aria-checked='true'] {
		color: var(--primary);
		border-bottom-color: var(--primary);
	}
	.step:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}
</style>
