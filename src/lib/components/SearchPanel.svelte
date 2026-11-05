<script lang="ts">
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { groupByKind } from '$lib/search/execute';
	import type { QueryProblem } from '$lib/search/query';
	import {
		SEARCH_KINDS,
		type PrefixName,
		type SearchKind,
		type SearchProfile,
		type SearchResult
	} from '$lib/search/types';
	import Notice from '$lib/components/Notice.svelte';
	import GroupedSearchResults from '$lib/components/GroupedSearchResults.svelte';
	import OperatorPanel from '$lib/components/OperatorPanel.svelte';
	import { SIGIL_BY_KIND } from '$lib/search/operators';
	import { DROPDOWN_FADE_MS, EASE_OUT } from '$lib/motion';

	/**
	 * The panel under the box.
	 *
	 * Two faces, one component: an empty field shows the operator sheet followed
	 * by recent searches (a tutorial read once); a typed query shows the lake on
	 * the left and the same catalogue as a rail on the right (a legend consulted
	 * mid-query). Below the narrow breakpoint the rail becomes an affordance that
	 * opens the sheet, so the lake keeps its card width instead of squeezing.
	 *
	 * The rail is never blank while results are shown: a clean query gets the
	 * catalogue SCOPED TO ITS KIND (`!person sam` is not offered `has:media`),
	 * a broken one gets the fix-up card.
	 */
	let {
		results,
		loading,
		failed,
		truncated,
		ready,
		problems = [],
		profile = null,
		kinds = [],
		query = '',
		activePrefix = null,
		notices = [],
		recent = [],
		oninsert,
		onrecall,
		onclearrecent,
		reduceMotion = false,
		rootEl = $bindable(null)
	}: {
		results: SearchResult[];
		loading: boolean;
		failed: boolean;
		/** Kinds the server had more of than the panel shows. */
		truncated: SearchKind[];
		ready: boolean;
		problems?: QueryProblem[];
		profile?: SearchProfile | null;
		kinds?: SearchKind[];
		/** The raw field value, to tell an empty field from a typed one. */
		query?: string;
		activePrefix?: PrefixName | null;
		/** Facts about this run (a filtered listing rather than a search). */
		notices?: string[];
		recent?: string[];
		oninsert: (text: string) => void;
		onrecall?: (query: string) => void;
		onclearrecent?: () => void;
		/** The user's reduced-motion setting suppresses the panel fade. */
		reduceMotion?: boolean;
		/**
		 * The panel's own element, so the caller can tell a press *inside* the
		 * results from a press on the page behind them. The panel is
		 * `position: fixed`, so it is its own surface: containment has to name
		 * it, not assume the field's wrapper covers it.
		 */
		rootEl?: HTMLElement | null;
	} = $props();

	const blocking = $derived(problems.filter((problem) => problem.severity === 'blocking'));
	const hints = $derived(problems.filter((problem) => problem.severity === 'hint'));
	const groups = $derived(groupByKind(results));
	/** Place search is submit-only; say so while the user is still typing. */
	const placePaused = $derived(kinds.includes('place'));
	/** Event search is one provider request: it waits for the same submission. */
	const eventPaused = $derived(kinds.includes('event'));
	/** Group search resolves a handle or filters every directory: also submit-only. */
	const groupPaused = $derived(kinds.includes('group'));
	const empty = $derived(query.trim().length === 0);

	/**
	 * One line per kind the server had more of. The kind's name comes
	 * from the sigil catalogue, so the panel does not keep a second label table.
	 */
	const truncationNotes = $derived(
		truncated.map((kind) => ({
			kind,
			labelTag: SIGIL_BY_KIND.get(kind)?.labelTag ?? I18nTags.search.kind_all
		}))
	);

	/** Narrow windows: the rail is behind an affordance rather than squeezing. */
	let sheetOpen = $state(false);

	/**
	 * Reasons this server cannot answer the kinds the query asked for. Deduped:
	 * one reason can cover several kinds (signed out, or a server with no post
	 * search at all), and repeating the same sentence per kind is noise.
	 *
	 * `kinds` is empty for an unscoped query, which is every plain search: the
	 * reasons then come from the kinds actually in play rather than from none.
	 */
	const kindsInPlay = $derived(kinds.length > 0 ? kinds : [...SEARCH_KINDS]);
	const capabilityNotes = $derived([
		...new Set(
			kindsInPlay
				.map((kind) => profile?.kinds[kind])
				.filter((capability) => capability && !capability.available && capability.reasonTag)
				.map((capability) => capability!.reasonTag!)
		)
	]);
	/**
	 * Nothing could be asked at all (signed out, say). "Nothing found. Try
	 * another word" is then a lie: no word would have helped.
	 */
	const nothingAskable = $derived(
		kindsInPlay.every((kind) => profile?.kinds[kind]?.available === false)
	);

</script>

<div
	class="search-panel"
	class:no-motion={reduceMotion}
	bind:this={rootEl}
	style:--panel-fade="{DROPDOWN_FADE_MS}ms"
	style:--panel-ease={EASE_OUT}
	role="region"
	aria-label={$t(I18nTags.search.panel_label)}
	aria-busy={loading}
>
	{#if empty}
		<div class="sheet">
			<OperatorPanel presentation="sheet" {profile} {problems} {activePrefix} {kinds} {oninsert} />
			{#if recent.length > 0}
				<section class="recent" aria-label={$t(I18nTags.search.recent_title)}>
					<div class="recent-head">
						<h4 class="section-title">{$t(I18nTags.search.recent_title)}</h4>
						<button class="recent-clear" type="button" onclick={() => onclearrecent?.()}>
							{$t(I18nTags.search.recent_clear)}
						</button>
					</div>
					<ul class="recent-list">
						{#each recent as entry (entry)}
							<li>
								<button class="recent-entry" type="button" onclick={() => onrecall?.(entry)}>
									<span class="material-symbols-outlined" aria-hidden="true">history</span>
									{entry}
								</button>
							</li>
						{/each}
					</ul>
				</section>
			{/if}
		</div>
	{:else}
		<div class="panel-grid">
			<div class="panel-results">
				<button class="rail-toggle" type="button" onclick={() => (sheetOpen = !sheetOpen)}>
					<span class="material-symbols-outlined" aria-hidden="true">tune</span>
					{$t(I18nTags.search.rail_open)}
				</button>

				{#if placePaused}
					<p class="hint">{$t(I18nTags.search.sigil_place_desc)}</p>
				{/if}
				{#if eventPaused}
					<p class="hint">{$t(I18nTags.search.note_event_enter)}</p>
				{/if}
				{#if groupPaused}
					<p class="hint">{$t(I18nTags.search.note_group_enter)}</p>
				{/if}
				{#if blocking.length > 0}
					<Notice tone="warning">
						<ul class="fixups">
							{#each blocking as problem, index (index)}
								<li>{$t(problem.hintTag)}</li>
							{/each}
						</ul>
					</Notice>
				{:else if !ready}
					<p class="hint">{$t(I18nTags.search.hint_empty)}</p>
				{:else if failed && results.length === 0}
					<Notice tone="error">{$t(I18nTags.search.failed)}</Notice>
				{:else if loading && results.length === 0}
					<p class="hint">{$t(I18nTags.search.searching)}</p>
				{:else if groups.length === 0}
					{#if !nothingAskable}
						<p class="hint">{$t(I18nTags.search.no_results)}</p>
					{/if}
					{#each capabilityNotes as noteTag (noteTag)}
						<p class="hint">{$t(noteTag)}</p>
					{/each}
				{:else}
					<GroupedSearchResults {results} />
					{#each truncationNotes as note (note.kind)}
						<p class="hint">
							{$t(I18nTags.search.truncated_kind, { kind: $t(note.labelTag) })}
						</p>
					{/each}
					{#each hints as problem, index (index)}
						<p class="hint">{$t(problem.hintTag)}</p>
					{/each}
					{#each notices as noticeTag (noticeTag)}
						<p class="hint">{$t(noticeTag)}</p>
					{/each}
				{/if}

				{#if sheetOpen}
					<div class="rail-sheet">
						<OperatorPanel presentation="sheet" {profile} {problems} {activePrefix} {kinds} {oninsert} />
					</div>
				{/if}
			</div>

			<aside class="panel-rail">
				<OperatorPanel
					presentation="rail"
					{profile}
					{problems}
					{activePrefix}
					{kinds}
					{oninsert}
				/>
			</aside>
		</div>
	{/if}
</div>

<style>
	.search-panel {
		position: fixed;
		top: 64px;
		left: 50%;
		transform: translateX(-50%);
		width: min(1100px, calc(100vw - 32px));
		max-height: calc(100vh - 96px);
		overflow-y: auto;
		z-index: 45;
		background: var(--card-bg);
		border: 1px solid var(--border-color);
		border-top: none;
		border-radius: 0 0 2px 2px;
		box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
		/* Both values are motion tokens (DROPDOWN_FADE_MS / EASE_OUT), not
		   numbers typed into a component. */
		animation: search-panel-fade var(--panel-fade) var(--panel-ease);
	}
	@keyframes search-panel-fade {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}
	.panel-grid {
		display: flex;
		gap: 24px;
		padding: 16px 20px 20px;
		align-items: flex-start;
	}
	.panel-results {
		flex: 1 1 auto;
		min-width: 0;
	}
	.panel-rail {
		padding-left: 20px;
		border-left: 1px solid var(--border-color);
	}
	.sheet {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		gap: 24px;
		padding: 16px 20px 20px;
	}
	.recent-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
	}
	.recent-clear {
		border: none;
		background: none;
		color: var(--primary);
		font-family: var(--font-family);
		font-size: var(--type-small-size);
		cursor: pointer;
		padding: 0;
	}
	.recent-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.recent-entry {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		padding: 6px 8px;
		border: none;
		border-radius: 2px;
		background: none;
		font-family: var(--font-family);
		font-size: var(--type-body-size);
		color: var(--text);
		text-align: left;
		cursor: pointer;
	}
	.recent-entry:hover {
		background: color-mix(in srgb, var(--text) 6%, transparent);
	}
	.recent-entry .material-symbols-outlined {
		font-size: var(--icon-nav);
		color: var(--secondary-text);
	}
	.section-title {
		margin: 0 0 6px;
		font-size: var(--type-section-size);
		font-weight: 700;
		color: var(--secondary-text);
	}
	.rail-toggle {
		display: none;
		align-items: center;
		gap: 6px;
		margin-bottom: 8px;
		padding: 4px 8px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		background: var(--dialog-bg);
		font-family: var(--font-family);
		font-size: var(--type-small-size);
		color: var(--text);
		cursor: pointer;
	}
	.rail-toggle .material-symbols-outlined {
		font-size: var(--icon-inline);
	}
	.rail-sheet {
		margin-top: 12px;
		padding-top: 12px;
		border-top: 1px solid var(--border-color);
	}
	.hint {
		margin: 0;
		padding: 8px 0;
		font-size: var(--type-body-size);
		color: var(--secondary-text);
	}
	.fixups {
		margin: 0;
		padding-left: 18px;
	}

	/* Narrow: the rail would squeeze the lake below its 356px card band, so it
	   becomes an affordance over the sheet instead. */
	@media (max-width: 900px) {
		.panel-rail {
			display: none;
		}
		.rail-toggle {
			display: inline-flex;
		}
		.sheet {
			grid-template-columns: 1fr;
		}
	}

	/* Reduced motion: no panel animation, whether the OS or the app setting says
	   so (STYLE_GUIDE motion rules). */
	.search-panel.no-motion {
		animation: none;
	}
	@media (prefers-reduced-motion: reduce) {
		.search-panel {
			animation: none;
		}
	}
</style>
