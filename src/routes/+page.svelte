<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import TimelineWaterfall from '$lib/components/TimelineWaterfall.svelte';
	import CatchUpRoute from '$lib/components/CatchUpRoute.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
</script>

<svelte:head>
	<title>{$t(I18nTags.drawer.home)}, {APP_NAME}</title>
</svelte:head>

<!-- Catch up is a state of this route (`?catch-up=<n>h`, present = on), not a page of its own. -->
<CatchUpRoute scope="home">
	{#snippet live()}<TimelineWaterfall kind="home" />{/snippet}
</CatchUpRoute>
