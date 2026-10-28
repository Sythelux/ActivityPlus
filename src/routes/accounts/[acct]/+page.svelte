<script lang="ts">
	import ProfileAboutPane from '$lib/components/ProfileAboutPane.svelte';

	/**
	 * The default profile tab: `/accounts/<acct>` opens on About
	 * with no redirect hop. The pane lives in a component so the `/about`
	 * route can render the exact same content.
	 */
</script>

<ProfileAboutPane />
