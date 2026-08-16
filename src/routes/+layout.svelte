<script lang="ts">
	import favicon from '$lib/assets/favicon.svg';
	import '$lib/styles/theme.css';

	let { children } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<link rel="stylesheet" href="/fonts/open-sans.css" />
	<link rel="stylesheet" href="/fonts/material-icons.css" />
</svelte:head>

{@render children()}
