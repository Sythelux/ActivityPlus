<script lang="ts">
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import Notice from './Notice.svelte';

	/**
	 * RateLimitNotice, non-blocking discovery bail-out (issue #49).
	 *
	 * Shown on Explore surfaces when the server answered 429 (or the circuit
	 * breaker cooldown is still active). Explains that we stopped requesting
	 * and are showing cached/partial data, never a dead spinner, never an
	 * error page when we already have something to render.
	 *
	 * `empty` switches to the "nothing to show yet, try again shortly"
	 * wording when we have no cached/partial results either. A thin wrapper
	 * over Notice (inline, warning) so all notices share one look.
	 */
	let { empty = false }: { empty?: boolean } = $props();
</script>

<Notice tone="warning">
	{$t(empty ? I18nTags.explore.rate_limited_empty : I18nTags.explore.rate_limited)}
</Notice>
