<script lang="ts">
	import { auth } from '$lib/stores/auth';

	const isAuthenticated = $derived(Boolean($auth.accessToken));
</script>

<svelte:head>
	<title>Home, Cuckoo.Plus</title>
</svelte:head>

<h1>Welcome to Cuckoo.Plus</h1>

{#if isAuthenticated}
	<p>You are signed in to {$auth.mastodonServerUri}.</p>
{:else}
	<p>Sign in with your Fediverse server to get started.</p>
	<a href="/login">Sign in</a>
{/if}