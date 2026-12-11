<script lang="ts">
	import { page } from '$app/state';
	import WrappedReport from '$lib/components/WrappedReport.svelte';

	const year = $derived(Number(page.params.year));
</script>

{#key year}
	<WrappedReport year={Number.isInteger(year) && year > 0 ? year : null} />
{/key}
