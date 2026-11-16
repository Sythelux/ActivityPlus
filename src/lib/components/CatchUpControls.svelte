<script lang="ts">
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import SelectMenu from '$lib/components/SelectMenu.svelte';
	import { CATCH_UP_FACETS, type CatchUpFacet, type FacetCounts } from '$lib/catchUp/facets';
	import {
		DEFAULT_VIEW_STATE,
		GROUP_MODES,
		SORT_KEYS,
		isDefaultOrder,
		isDefaultView,
		type CatchUpViewState
	} from '$lib/catchUp/order';

	/**
	 * The facet, sort and group controls of a catch-up view.
	 *
	 * Pure presentation over `CatchUpViewState`: choosing anything only rewrites
	 * that state, which `arrange` turns into rows. Nothing here fetches. The state
	 * is component state, not the URL.
	 *
	 * Facets are inline tabs (13px/600, 3px `--primary` underline: an in-page
	 * switch, not the area the shell is in). Sort and group are each a
	 * `SelectMenu` under a visible label, the one select-shaped control; the sort
	 * direction is a flat icon button beside it. Whenever the view is not in its
	 * default state a Reset action appears.
	 */
	let { state = $bindable(), counts }: { state: CatchUpViewState; counts: FacetCounts } = $props();

	const facetLabel: Record<CatchUpFacet, string> = {
		all: I18nTags.catchUp.facet_all,
		original: I18nTags.catchUp.facet_original,
		reply: I18nTags.catchUp.facet_reply,
		boost: I18nTags.catchUp.facet_boost
	};
	const sortLabel = {
		date: I18nTags.catchUp.sort_date,
		replies: I18nTags.catchUp.sort_replies,
		likes: I18nTags.catchUp.sort_likes,
		boosts: I18nTags.catchUp.sort_boosts,
		density: I18nTags.catchUp.sort_density
	} as const;
	const groupLabel = {
		none: I18nTags.catchUp.group_none,
		authors: I18nTags.catchUp.group_authors
	} as const;

	const uid = $props.id();
	const sortId = `${uid}-sort`;
	const groupId = `${uid}-group`;
	const sortOptions = $derived(SORT_KEYS.map((key) => ({ value: key, label: $t(sortLabel[key]) })));
	const groupOptions = $derived(GROUP_MODES.map((mode) => ({ value: mode, label: $t(groupLabel[mode]) })));

	/** A new key starts descending; the direction button flips it afterwards. */
	function chooseSort(key: (typeof SORT_KEYS)[number]): void {
		if (key !== state.sort) state = { ...state, sort: key, dir: 'desc' };
	}
	function flipDirection(): void {
		state = { ...state, dir: state.dir === 'desc' ? 'asc' : 'desc' };
	}

	const orderChanged = $derived(!isDefaultOrder(state));
	const departed = $derived(!isDefaultView(state));
</script>

<div class="bar" role="group" aria-label={$t(I18nTags.catchUp.controls_label)}>
	<div class="facets" role="group" aria-label={$t(I18nTags.catchUp.facets_label)}>
		{#each CATCH_UP_FACETS as facet (facet)}
			<button
				type="button"
				class="facet"
				class:on={state.facet === facet}
				aria-pressed={state.facet === facet}
				onclick={() => (state = { ...state, facet })}
			>
				{$t(facetLabel[facet])}<em>{counts[facet]}</em>
			</button>
		{/each}
	</div>
	<div class="tools">
		<div class="tool">
			<span class="lab" id={sortId}>{$t(I18nTags.catchUp.sort_label)}</span>
			<SelectMenu
				value={state.sort}
				options={sortOptions}
				onchange={chooseSort}
				labelledby={sortId}
				align="left"
			/>
			<button
				type="button"
				class="icon-flat"
				title={$t(state.dir === 'desc' ? I18nTags.catchUp.sort_desc : I18nTags.catchUp.sort_asc)}
				aria-label={$t(state.dir === 'desc' ? I18nTags.catchUp.sort_desc : I18nTags.catchUp.sort_asc)}
				onclick={flipDirection}
			>
				<span class="material-symbols-outlined" aria-hidden="true"
					>{state.dir === 'desc' ? 'arrow_downward' : 'arrow_upward'}</span
				>
			</button>
		</div>
		<div class="tool">
			<span class="lab" id={groupId}>{$t(I18nTags.catchUp.group_label)}</span>
			<SelectMenu
				value={state.group}
				options={groupOptions}
				onchange={(group) => (state = { ...state, group })}
				labelledby={groupId}
				align="left"
			/>
		</div>
		{#if departed}
			<button
				type="button"
				class="reset"
				title={$t(I18nTags.catchUp.reset_title)}
				onclick={() => (state = { ...DEFAULT_VIEW_STATE })}
			>
				<span class="material-symbols-outlined reset-icon" aria-hidden="true">restart_alt</span>
				{$t(I18nTags.catchUp.reset)}
			</button>
		{/if}
	</div>
	<p class="sr-only" role="status">
		{orderChanged ? $t(I18nTags.catchUp.order_changed) : ''}
	</p>
</div>

<style>
	.bar {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 12px 24px;
		max-width: var(--content-max-width);
		margin: 16px auto 0;
		padding: 0 4px;
	}
	.facets {
		display: flex;
		align-items: stretch;
		gap: 20px;
	}
	button {
		font-family: var(--font-family);
		cursor: pointer;
		background: none;
	}
	/* Inline tabs: 13px/600, neutral until active, 3px `--primary` underline. */
	.facet {
		margin: 0;
		padding: 6px 2px;
		border: none;
		border-bottom: 3px solid transparent;
		font-size: var(--type-body-size);
		font-weight: 600;
		line-height: var(--type-body-leading);
		color: var(--secondary-text);
		white-space: nowrap;
		transition: color var(--motion-fast) var(--ease-out);
	}
	.facet:hover {
		color: var(--primary);
	}
	.facet.on {
		color: var(--primary);
		border-bottom-color: var(--primary);
	}
	.facet em {
		font-style: normal;
		font-weight: 400;
		margin-left: 4px;
	}
	.tools {
		margin-left: auto;
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 8px 20px;
	}
	.tool {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.lab {
		font-size: var(--type-body-size);
		line-height: var(--type-body-leading);
		color: var(--secondary-text);
	}
	.tool :global(.select-trigger) {
		min-width: 8rem;
	}
	/* Text / ghost: no chrome, ink text. */
	.reset {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 6px 8px;
		border: none;
		border-radius: 2px;
		font-size: var(--type-button-size);
		font-weight: 600;
		line-height: var(--type-button-leading);
		color: var(--text);
		transition: background var(--motion-fast) var(--ease-out);
	}
	.reset:hover {
		background: color-mix(in srgb, var(--text) 5%, transparent);
	}
	.reset-icon {
		font-size: var(--icon-inline);
	}
	.facet:focus-visible,
	.reset:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	@media (prefers-reduced-motion: reduce) {
		.facet,
		.reset {
			transition: none;
		}
	}
</style>
