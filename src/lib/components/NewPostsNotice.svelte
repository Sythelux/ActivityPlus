<script lang="ts">
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import Notice from './Notice.svelte';

	/**
	 * 2013-style "N new posts" floating notice, ported from the old Vue
	 * `NewStatusNoticeButton.vue`. Rendered by TimelineWaterfall while statuses
	 * are buffered (the user is scrolled down and the stream is live). Fixed
	 * just below the top bar, centered over the stream; clicking loads the
	 * buffered statuses and scrolls back to the top. A thin wrapper over
	 * Notice (floating, primary) so all notices share one look.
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

<Notice tone="primary" placement="floating" {onclick} {label}>
	{#snippet icon()}
		<svg width="18" height="18" viewBox="0 0 48 48">
			<path d="M8 24l2.83 2.83L22 15.66V40h4V15.66l11.17 11.17L40 24 24 8 8 24z"></path>
		</svg>
	{/snippet}
	{label}
</Notice>
