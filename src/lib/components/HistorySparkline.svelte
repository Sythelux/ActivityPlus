<script lang="ts">
	import type { Entity } from 'megalodon';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * HistorySparkline: 7-day usage sparkline for a trending tag
	 * (`Entity.History[]`, `day`/`uses`/`accounts`). Mastodon returns the
	 * history newest-first, so it is sorted ascending here before drawing.
	 * Fewer than 2 points (GTS returns `history: []`) renders a quiet dash,
	 * degrade gracefully, never error.
	 */
	let { history = [] }: { history?: Entity.History[] } = $props();

	const points = $derived(
		[...(history ?? [])]
			.filter((h) => Number.isFinite(h.uses))
			.sort((a, b) => String(a.day).localeCompare(String(b.day)))
			.map((h) => h.uses)
	);

	/** Total uses across the window (0 when unknown). */
	const total = $derived(points.reduce((sum, uses) => sum + uses, 0));

	/** Up / down / flat vs the previous day, the 2013 Trending arrows. */
	const trend = $derived.by(() => {
		if (points.length < 2) return 'flat' as const;
		const last = points[points.length - 1];
		const prev = points[points.length - 2];
		if (last > prev) return 'up' as const;
		if (last < prev) return 'down' as const;
		return 'flat' as const;
	});

	const spark = $derived.by(() => {
		if (points.length < 2) return '';
		const width = 64;
		const height = 20;
		const max = Math.max(...points, 1);
		const step = width / (points.length - 1);
		return points
			.map((uses, i) => `${(i * step).toFixed(1)},${(height - (uses / max) * height).toFixed(1)}`)
			.join(' ');
	});
</script>

{#if points.length >= 2}
	<svg class="spark" viewBox="0 0 64 20" width="64" height="20" aria-hidden="true" focusable="false">
		<polyline class="line trend-{trend}" points={spark} fill="none" />
	</svg>
	<span class="arrow trend-{trend}" aria-hidden="true">
		{#if trend === 'up'}▲{:else if trend === 'down'}▼{:else}▪{/if}
	</span>
{:else}
	<span class="no-history secondary-read-text-color" title={$t(I18nTags.explore.tags_history_empty)}>-</span>
{/if}

<style>
	.spark {
		flex-shrink: 0;
		display: block;
	}
	.line {
		stroke-width: 1.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.arrow {
		font-size: var(--icon-inline);
		line-height: 1;
		flex-shrink: 0;
	}
	.trend-up {
		color: var(--success, #0f9d58);
	}
	.line.trend-up {
		stroke: var(--success, #0f9d58);
	}
	.trend-down {
		color: var(--error, #d93025);
	}
	.line.trend-down {
		stroke: var(--error, #d93025);
	}
	.trend-flat {
		color: var(--secondary-text, #424753);
	}
	.line.trend-flat {
		stroke: var(--track, #c2c6d5);
	}
	.no-history {
		font-size: var(--type-small-size);
	}
</style>
