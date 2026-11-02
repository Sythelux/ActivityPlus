<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * The one Events card grid: Upcoming and Past put
	 * `EventCard` in it, Groups' events puts `EventSummaryCard` in it. Three
	 * declarations of `repeat(auto-fill, minmax(280px, 1fr))` had drifted:
	 * Groups' events used a 200px minimum and a 12px gap, so at the 1080px
	 * Events measure it showed four narrow custom tiles where the approved
	 * mock (`.tmp/route-width-comparison.html`) shows three event columns.
	 *
	 * The measure stays on `.events-page` (1080px, `theme.css`); this wrapper
	 * only owns the column band and gutter, so every tab reflows at the same
	 * widths: 3 columns at 1080, 2 once three 280px cards no longer fit, 1 on
	 * a narrow viewport. Do not cap a single card to "fix" a ragged last row.
	 * That is the expected shape of the measure.
	 */
	let { children }: { children: Snippet } = $props();
</script>

<div class="events-grid">
	{@render children()}
</div>

<style>
	.events-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
		gap: 16px;
	}
</style>
