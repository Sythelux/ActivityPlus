<script lang="ts">
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * RateLimitNotice, non-blocking discovery bail-out (issue #49).
	 *
	 * Shown on Explore surfaces when the server answered 429 (or the circuit
	 * breaker cooldown is still active). Explains that we stopped requesting
	 * and are showing cached/partial data, never a dead spinner, never an
	 * error page when we already have something to render.
	 *
	 * `empty` switches to the "nothing to show yet, try again shortly"
	 * wording when we have no cached/partial results either.
	 */
	let { empty = false }: { empty?: boolean } = $props();
</script>

<p class="rate-limit-notice" role="status">
	{$t(empty ? I18nTags.explore.rate_limited_empty : I18nTags.explore.rate_limited)}
</p>

<style>
	.rate-limit-notice {
		margin: 0;
		padding: 10px 14px;
		border: 1px solid var(--border-color, #e5e5e5);
		border-left: 3px solid var(--warning, #e6a700);
		border-radius: 2px;
		background: color-mix(in srgb, var(--warning, #e6a700) 8%, transparent);
		color: var(--secondary-text, #666);
		font-size: 13px;
		line-height: 1.45;
	}
</style>
