<script lang="ts">
	/**
	 * The single page description line.
	 *
	 * A route shows no visible title when the route, the active Menubar tab or
	 * the Waffle already names it, so a page opens with one sentence-case
	 * description instead of a title stack. Anything that is not page-level
	 * commentary (a filter, a toolbar) belongs to the page markup below this
	 * header, not inside it.
	 */
	let { description }: { description: string } = $props();
</script>

<header class="page-header">
	<p class="page-sub secondary-read-text-color">{description}</p>
</header>

<style>
	.page-header {
		margin-bottom: 16px;
		/* Reading measure: a description never runs the width of the card lake. */
		max-width: var(--measure-reading);
	}
	.page-sub {
		margin: 0;
		font-size: var(--type-small-size);
	}
</style>
