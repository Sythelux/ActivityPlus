<script lang="ts">
	import { browser } from '$app/environment';
	import { composerDraft } from '$lib/stores/composerDraft';
	import { composerTrigger } from '$lib/stores/composerTrigger';
	import { MAX_STARS, STAR_LABELS, buildPlaceReviewText, type ReviewedPlace } from '$lib/api/placeReviews';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * The mid-2013 Local review popup (issue #67 §3), rebuilt from
	 * `Scripts/.out/specs/local-mid2013-write-review-search/` 0010-0011:
	 * the place name as the title over a small grey address, a row of five
	 * stars with a label beside it ("Rate it" until hovered/picked, then the
	 * star's word: "Loved it" for 5 is frame-verified, 1-4 follow the
	 * same-era wording), a "Describe your experience" box, and the buttons
	 * left-aligned under it. The original posted publicly from here; on the
	 * fediverse "Next" hands the text to the real composer instead, so the
	 * audience / "To:" picker is the one every other post uses.
	 */

	let {
		open = false,
		place,
		address = null,
		onclose
	}: {
		open?: boolean;
		place: ReviewedPlace;
		/** The full address line under the title (the post itself only carries name + locality). */
		address?: string | null;
		onclose?: () => void;
	} = $props();

	let stars = $state(0);
	let hovered = $state(0);
	let body = $state('');

	const shown = $derived(hovered || stars);
	const canContinue = $derived(stars > 0);

	function closeDialog() {
		onclose?.();
	}

	/** Hand the review to the composer, which owns audience and posting. */
	function next() {
		if (!canContinue) return;
		composerDraft.set(buildPlaceReviewText(place, stars, body));
		stars = 0;
		body = '';
		closeDialog();
		composerTrigger.set('topbar-share');
	}

	function onKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.preventDefault();
			closeDialog();
		} else if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
			event.preventDefault();
			next();
		}
	}

	$effect(() => {
		if (!browser || !open) return;
		window.addEventListener('keydown', onKeydown);
		return () => window.removeEventListener('keydown', onKeydown);
	});
</script>

{#if open}
	<div
		class="dialog-overlay"
		role="button"
		tabindex="-1"
		aria-label={$t(I18nTags.common.cancel)}
		onclick={(event) => {
			if (event.target === event.currentTarget) closeDialog();
		}}
		onkeydown={(event) => {
			if (event.key === 'Escape') closeDialog();
		}}
	>
		<div class="review-dialog dialog-theme-bg-color" role="dialog" aria-modal="true" aria-labelledby="review-dialog-title" tabindex="-1">
			<h2 id="review-dialog-title" class="review-title">{place.name}</h2>
			{#if address}
				<p class="review-address secondary-read-text-color">{address}</p>
			{/if}

			<div class="rating" role="radiogroup" tabindex="-1" aria-label={$t(I18nTags.places.write_your_review)} onmouseleave={() => (hovered = 0)}>
				{#each Array.from({ length: MAX_STARS }, (_, i) => i + 1) as value (value)}
					<button
						class="star"
						class:lit={value <= shown}
						type="button"
						role="radio"
						aria-checked={stars === value}
						aria-label={`${value}/${MAX_STARS}: ${$t(STAR_LABELS[value]!)}`}
						onmouseenter={() => (hovered = value)}
						onfocus={() => (hovered = value)}
						onblur={() => (hovered = 0)}
						onclick={() => (stars = value)}
					>
						<span class="material-symbols-outlined" class:filled={value <= shown}>star</span>
					</button>
				{/each}
				<span class="rating-label" class:lit={shown > 0}>{$t(STAR_LABELS[shown]!)}</span>
			</div>

			<textarea
				class="review-text"
				name="review"
				aria-label={$t(I18nTags.places.write_your_review)}
				placeholder={$t(I18nTags.places.review_placeholder)}
				bind:value={body}
			></textarea>

			<div class="dialog-actions">
				<button class="primary-btn" type="button" disabled={!canContinue} onclick={next}>
					{$t(I18nTags.places.review_next)}
				</button>
				<button class="secondary-btn" type="button" onclick={closeDialog}>
					{$t(I18nTags.common.cancel)}
				</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.dialog-overlay {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.12);
		display: flex;
		align-items: flex-start;
		justify-content: center;
		z-index: 1000;
		padding-top: 10vh;
		padding-top: 10dvh;
	}

	.review-dialog {
		width: 470px;
		max-width: calc(100vw - 32px);
		padding: 28px 30px 24px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		box-shadow: 0 4px 16px 0 rgba(0, 0, 0, 0.24);
	}

	.review-title {
		margin: 0;
		font-size: var(--type-title-size);
		font-weight: 600;
		color: var(--text);
	}

	.review-address {
		margin: 2px 0 0;
		font-size: var(--type-small-size);
	}

	.rating {
		display: flex;
		align-items: center;
		margin: 16px 0 12px;
	}

	.star {
		display: flex;
		padding: 0 2px 0 0;
		border: none;
		background: none;
		cursor: pointer;
		color: var(--track);
	}

	.star .material-symbols-outlined {
		font-size: var(--icon-standard);
	}

	.star .filled {
		font-variation-settings: 'FILL' 1;
	}

	/* The rating colour: the old network Local's lit stars and label were orange-yellow,
	   which is the theme's --warning; red stays reserved for the wordmark. */
	.star.lit,
	.rating-label.lit {
		color: var(--warning);
	}

	.star:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 1px;
	}

	.rating-label {
		margin-left: 8px;
		font-size: var(--type-small-size);
		font-weight: 400;
		color: var(--secondary-text);
	}

	.review-text {
		width: 100%;
		height: 92px;
		resize: vertical;
		border: 1px solid var(--track);
		border-radius: 2px;
		padding: 8px 10px;
		background: transparent;
		color: var(--text);
		font-family: var(--font-family);
		font-size: var(--type-body-size);
		line-height: 1.4;
		box-sizing: border-box;
	}

	.review-text:focus {
		outline: none;
		border-color: var(--primary);
	}

	.dialog-actions {
		display: flex;
		gap: 8px;
		margin-top: 16px;
	}

	.primary-btn,
	.secondary-btn {
		padding: 8px 16px;
		border-radius: 2px;
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		font-weight: 600;
		cursor: pointer;
		transition: background-color var(--motion-fast) var(--ease-out);
	}

	.primary-btn {
		border: none;
		background: var(--primary);
		color: var(--alternate-text);
	}

	.primary-btn:hover:not(:disabled) {
		background: color-mix(in srgb, var(--primary) 75%, black);
	}

	.primary-btn:disabled {
		background: var(--disabled);
		cursor: not-allowed;
	}

	.secondary-btn {
		border: 1px solid var(--track);
		background: var(--dialog-bg);
		color: var(--text);
	}

	.secondary-btn:hover {
		background: var(--background);
	}

	.primary-btn:focus-visible,
	.secondary-btn:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}
</style>
