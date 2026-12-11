<script lang="ts">
	import { onMount } from 'svelte';
	import { auth } from '$lib/stores/auth';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { generate, DEFAULT_RETRY_SECONDS, type WrappedState } from '$lib/api/wrapped';
	import { getSeasonYear, getWrappedState } from '$lib/wrapped/season';
	import { dismissWrapped, followSeason, wrappedDismissed } from '$lib/stores/wrappedTile';

	/**
	 * "Your Wrapped has arrived": the home timeline's one invitation to the
	 * server's yearly report. Three faces by state: build it, building (polling
	 * at the interval the server asked for), view it. Out of season, on a server
	 * without the feature, or for an account the server says is ineligible the
	 * tile is not rendered at all: nothing greyed, nothing empty.
	 *
	 * The corner close is the flat icon button (`.icon-flat`); it hides the tile
	 * for this season and account.
	 */
	let year = $state<number | null>(null);
	let face = $state<WrappedState | null>(null);
	let retry = $state(DEFAULT_RETRY_SECONDS);

	const visible = $derived(
		year !== null && !$wrappedDismissed && (face === 'eligible' || face === 'generating' || face === 'available')
	);

	async function refresh(): Promise<void> {
		if (year === null) return;
		const next = await getWrappedState(year);
		// A failed poll keeps the current face; the next tick asks again.
		if (!next) return;
		face = next.state;
		if (next.retry) retry = next.retry;
	}

	async function build(): Promise<void> {
		if (year === null || face !== 'eligible') return;
		const result = await generate(year, year);
		if (!result.accepted) return;
		retry = result.retry ?? DEFAULT_RETRY_SECONDS;
		face = 'generating';
	}

	onMount(() => {
		let alive = true;
		if (!$auth.accessToken) return;
		void (async () => {
			const y = await getSeasonYear();
			if (!alive || y === null) return;
			followSeason(y);
			const s = await getWrappedState(y);
			if (!alive || !s) return;
			year = y;
			face = s.state;
			if (s.retry) retry = s.retry;
		})();
		return () => {
			alive = false;
		};
	});

	// While building, ask again at the server's pace.
	$effect(() => {
		if (face !== 'generating') return;
		const timer = setInterval(() => void refresh(), Math.max(1, retry) * 1000);
		return () => clearInterval(timer);
	});
</script>

{#if visible && year !== null}
	<section class="tile masonry-item card-surface" aria-labelledby="wrapped-title">
		<button
			type="button"
			class="icon-flat close"
			aria-label={$t(I18nTags.wrapped.tile_dismiss, { year })}
			title={$t(I18nTags.wrapped.tile_dismiss, { year })}
			onclick={dismissWrapped}
		>
			<span class="material-symbols-outlined" aria-hidden="true">close</span>
		</button>
		<h2 id="wrapped-title">{$t(I18nTags.wrapped.tile_title, { year })}</h2>
		{#if face === 'eligible'}
			<p>{$t(I18nTags.wrapped.tile_body_build)}</p>
			<button type="button" class="primary-action primary-theme-bg-color action" onclick={build}>
				{$t(I18nTags.wrapped.tile_build)}
			</button>
		{:else if face === 'generating'}
			<p aria-live="polite">{$t(I18nTags.wrapped.tile_body_building)}</p>
			<button type="button" class="primary-action primary-theme-bg-color action" disabled aria-busy="true">
				{$t(I18nTags.wrapped.tile_building)}
			</button>
		{:else}
			<p>{$t(I18nTags.wrapped.tile_body_view)}</p>
			<a class="link" href="/wrapped">{$t(I18nTags.wrapped.tile_view)}</a>
		{/if}
	</section>
{/if}

<style>
	.tile {
		position: relative;
		padding: 16px;
		border-top: 3px solid var(--area-profile);
	}
	.close {
		position: absolute;
		top: 8px;
		right: 8px;
	}
	h2 {
		margin: 0 40px 4px 0;
		font-size: var(--type-section-size);
		font-weight: 700;
		line-height: var(--type-section-leading);
		color: var(--text);
	}
	p {
		margin: 0;
		font-size: var(--type-body-size);
		line-height: var(--type-body-leading);
		color: var(--text);
	}
	.action {
		margin-top: 12px;
	}
	.link {
		display: inline-block;
		margin-top: 8px;
		font-size: var(--type-body-size);
		line-height: var(--type-body-leading);
		color: var(--primary);
		text-decoration: none;
	}
	.link:hover {
		text-decoration: underline;
	}
	.link:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}
</style>
