<script lang="ts">
	import TimelineWaterfall from '$lib/components/TimelineWaterfall.svelte';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
</script>

<svelte:head>
	<title>{$t(I18nTags.drawer.public)}, Cuckoo.Plus</title>
</svelte:head>

<TimelineWaterfall kind="public" />