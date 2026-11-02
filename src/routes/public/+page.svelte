<script lang="ts">
	import { APP_NAME } from '$lib/constants';
	import TimelineWaterfall from '$lib/components/TimelineWaterfall.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
</script>

<svelte:head>
	<title>{$t(I18nTags.drawer.public)}, {APP_NAME}</title>
</svelte:head>

<TimelineWaterfall kind="public" description={$t(I18nTags.pageCopy.public_sub)} />