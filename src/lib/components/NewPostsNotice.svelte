<script lang="ts">
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * the old network-style "N new posts" floating notice, ported from the old Vue
	 * `NewStatusNoticeButton.vue`. Rendered by TimelineWaterfall while statuses
	 * are buffered (the user is scrolled down and the stream is live). Fixed
	 * just below the top bar, centered over the stream; clicking loads the
	 * buffered statuses and scrolls back to the top.
	 */
	let {
		count = 0,
		onclick
	}: {
		/** Number of buffered statuses waiting to be shown. */
		count?: number;
		/** Called when the notice is clicked (prepend + scroll to top). */
		onclick?: () => void;
	} = $props();

	// Ported from the old `timeLines.new_message_notice` catalog entry
	// (vue-i18n pipe pluralization: singular for 1, plural otherwise).
	const label = $derived($t(I18nTags.timeLines.new_message_notice, { count }));
</script>

<button
	class="new-posts-notice primary-theme-bg-color"
	type="button"
	onclick={onclick}
	aria-label={label}
	title={label}
>
	<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
		<path d="M8 24l2.83 2.83L22 15.66V40h4V15.66l11.17 11.17L40 24 24 8 8 24z"></path>
	</svg>
	<span>{label}</span>
</button>

<style>
	.new-posts-notice {
		position: fixed;
		top: 64px; /* just below the 52px top bar */
		left: 50%;
		transform: translateX(-50%);
		z-index: 30;
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 10px 20px;
		border: none;
		border-radius: 9999px; /* the old network pill */
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
		font-family: var(--font-family);
		font-size: 14px;
		font-weight: 600;
		line-height: 1;
		cursor: pointer;
		user-select: none;
		transition: box-shadow 0.15s, opacity 0.15s;
	}
	.new-posts-notice:hover {
		box-shadow: 0 3px 12px rgba(0, 0, 0, 0.3);
		opacity: 0.95;
	}
	.new-posts-notice svg {
		fill: currentColor;
		flex-shrink: 0;
	}
</style>