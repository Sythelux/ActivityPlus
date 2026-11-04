<script lang="ts">
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import {
		OPERATOR_GROUP_TAGS,
		operatorValues,
		operatorsForKinds,
		sigilsForKinds,
		type OperatorDef
	} from '$lib/search/operators';
	import { blockingProblems, type QueryProblem } from '$lib/search/query';
	import type { PrefixName, SearchProfile } from '$lib/search/types';
	import type { SearchKind } from '$lib/search/types';

	/**
	 * The operator reference: one component, two presentations.
	 *
	 * `sheet` is the anchored catalogue shown while the field is empty (a
	 * tutorial you read once); `rail` is the same catalogue beside the results
	 * (a live legend you consult mid-query). The component is identical so the
	 * two can never disagree about what exists or why something is greyed.
	 *
	 * Grey-not-hide governs both: an operator this server cannot honour stays
	 * visible and disabled, with the REASON as real text in its own row (linked
	 * by `aria-describedby`), never only in a tooltip.
	 */
	let {
		presentation = 'rail',
		profile = null,
		problems = [],
		activePrefix = null,
		kinds = [],
		oninsert
	}: {
		presentation?: 'sheet' | 'rail';
		/** What this server can answer; `null` while detection is pending. */
		profile?: SearchProfile | null;
		/** The parser's complaints, so a broken query gets a fix-up card. */
		problems?: QueryProblem[];
		/** The prefix the caret sits inside, for the value list. */
		activePrefix?: PrefixName | null;
		/**
		 * The kinds the query narrowed to. A clean query shows the
		 * catalogue scoped to its kind; empty means every kind, so the empty-field
		 * sheet still teaches the whole language.
		 */
		kinds?: SearchKind[];
		/**
		 * Insert text at the caret (the box owns the field). Omitted on the
		 * reference page, where the same catalogue is read rather than clicked.
		 */
		oninsert?: (text: string) => void;
	} = $props();

	const groups = $derived(operatorsForKinds(kinds));
	const sigils = $derived(sigilsForKinds(kinds));
	const blocking = $derived(blockingProblems(problems));
	const hints = $derived(problems.filter((problem) => problem.severity === 'hint'));
	const values = $derived(activePrefix ? operatorValues(activePrefix) : []);

	/**
	 * Why the server cannot use this operator (or null when it can).
	 *
	 * The answer follows `forwardedPrefixes`, which is what the parser actually
	 * sends, so the rail can never offer an operator the query will silently
	 * lose (or grey one it would forward, like `from:` on GoToSocial).
	 */
	function operatorReason(operator: OperatorDef): string | null {
		if (!profile) return null;
		const post = profile.kinds.post;
		if (operator.needsFullText && !post.available) {
			return post.reasonTag ?? I18nTags.search.unsupported_generic;
		}
		if (!profile.forwardedPrefixes.includes(operator.name)) {
			return I18nTags.search.reason_prefix_not_parsed;
		}
		return null;
	}

	/** Why this sigil's backend cannot answer (or null when it can). */
	function sigilReason(kind: SearchKind): string | null {
		if (!profile) return null;
		const capability = profile.kinds[kind];
		if (!capability) return null;
		if (!capability.available) return capability.reasonTag ?? I18nTags.search.unsupported_generic;
		return null;
	}

	function sigilNote(kind: SearchKind): string | null {
		return profile?.kinds[kind]?.noteTag ?? null;
	}

	/** Translate a note tag (the store-backed `$t` is available in the instance scope). */
	function noteText(tag: string): string {
		return $t(tag);
	}
</script>

<section class="operator-panel {presentation}" aria-label={$t(presentation === 'sheet' ? I18nTags.search.sheet_title : I18nTags.search.rail_title)}>
	{#if presentation === 'rail' && blocking.length > 0}
		<div class="fixup">
			<h4 class="section-title">{$t(I18nTags.search.rail_fix)}</h4>
			<ul>
				{#each blocking as problem, index (index)}
					<li>{$t(problem.hintTag)}</li>
				{/each}
			</ul>
		</div>
	{:else}
		<h4 class="section-title">{$t(presentation === 'sheet' ? I18nTags.search.sheet_title : I18nTags.search.rail_title)}</h4>

		{#if activePrefix && values.length > 0}
			<div class="values">
				<h5 class="section-title">{$t(I18nTags.search.values_title)}</h5>
				<div class="chips">
					{#each values as value (value)}
						{#if oninsert}
							<button class="chip" type="button" onclick={() => oninsert?.(value)}>{value}</button>
						{:else}
							<span class="chip static">{value}</span>
						{/if}
					{/each}
				</div>
			</div>
		{/if}

		{#each groups as group (group.group)}
			<div class="group">
				<h5 class="section-title">{$t(OPERATOR_GROUP_TAGS[group.group])}</h5>
				<ul class="entries">
					{#each group.operators as operator (operator.name)}
						{@const reason = operatorReason(operator)}
						<li class="entry">
							{#if oninsert}
								<button
									class="entry-button"
									type="button"
									disabled={reason !== null}
									aria-describedby={reason ? `op-reason-${operator.name}` : undefined}
									onclick={() => oninsert?.(`${operator.name}:`)}
								>
									<span class="entry-name">{operator.name}:</span>
									<span class="entry-desc">{$t(operator.descriptionTag)}</span>
									<span class="entry-example">{operator.example}</span>
								</button>
							{:else}
								<span class="entry-button static">
									<span class="entry-name">{operator.name}:</span>
									<span class="entry-desc">{$t(operator.descriptionTag)}</span>
									<span class="entry-example">{operator.example}</span>
								</span>
							{/if}
							{#if reason}
								<p class="reason" id={`op-reason-${operator.name}`}>
									{$t(reason, { prefix: `${operator.name}:` })}
								</p>
							{/if}
						</li>
					{/each}
				</ul>
			</div>
		{/each}

		{#if sigils.length > 0}
			<div class="group">
				<h5 class="section-title">{$t(I18nTags.search.kind_group)}</h5>
				<ul class="entries">
					{#each sigils as sigil (sigil.kind)}
						{@const reason = sigilReason(sigil.kind)}
						{@const note = sigilNote(sigil.kind)}
						<li class="entry">
							{#if oninsert}
								<button
									class="entry-button"
									type="button"
									disabled={reason !== null}
									aria-describedby={reason ? `sigil-reason-${sigil.kind}` : undefined}
									onclick={() => oninsert?.(sigil.sigil)}
								>
									<span class="entry-name">{sigil.sigil}</span>
									<span class="entry-desc">{$t(sigil.descriptionTag)}</span>
								</button>
							{:else}
								<span class="entry-button static">
									<span class="entry-name">{sigil.sigil}</span>
									<span class="entry-desc">{$t(sigil.descriptionTag)}</span>
								</span>
						{/if}
						{#if reason}
							<p class="reason" id={`sigil-reason-${sigil.kind}`}>{$t(reason)}</p>
						{:else if note}
							<p class="reason note">{noteText(note)}</p>
						{/if}
					</li>
				{/each}
			</ul>
		</div>
		{/if}

		{#if hints.length > 0}
			<div class="hints">
				{#each hints as problem, index (index)}
					<p class="reason">{$t(problem.hintTag)}</p>
				{/each}
			</div>
		{/if}
	{/if}
</section>

<style>
	.operator-panel {
		display: flex;
		flex-direction: column;
		gap: 14px;
		font-size: var(--type-body-size);
		color: var(--text);
	}
	.operator-panel.rail {
		width: 240px;
		flex-shrink: 0;
	}
	.section-title {
		margin: 0 0 6px;
		font-size: var(--type-section-size);
		font-weight: 700;
		color: var(--secondary-text);
	}
	.group + .group {
		margin-top: 12px;
	}
	.entries {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.entry {
		display: flex;
		flex-direction: column;
	}
	.entry-button {
		display: flex;
		flex-direction: column;
		gap: 1px;
		width: 100%;
		padding: 6px 8px;
		border: none;
		border-radius: 2px;
		background: none;
		font-family: var(--font-family);
		font-size: var(--type-button-size);
		text-align: left;
		color: var(--text);
		cursor: pointer;
	}
	.entry-button:hover:not(:disabled) {
		background: color-mix(in srgb, var(--text) 6%, transparent);
	}
	.entry-button:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 1px;
	}
	.entry-button:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
	/* The reference page reads the same rows without a field to insert into. */
	.entry-button.static,
	.chip.static {
		cursor: default;
	}
	.entry-name {
		font-weight: 400;
		font-variant-numeric: tabular-nums;
	}
	.entry-desc {
		color: var(--secondary-text);
	}
	.entry-example {
		font-family: var(--font-mono, monospace);
		font-size: var(--type-small-size);
		color: var(--primary);
	}
	.reason {
		margin: 2px 0 6px;
		padding-left: 8px;
		font-size: var(--type-small-size);
		color: var(--secondary-text);
	}
	.reason.note {
		color: var(--primary);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.chip {
		padding: 2px 8px;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		background: var(--dialog-bg);
		font-family: var(--font-family);
		font-size: var(--type-small-size);
		cursor: pointer;
		color: var(--text);
	}
	.chip:hover {
		border-color: var(--primary);
		color: var(--primary);
	}
	.fixup ul {
		margin: 0;
		padding-left: 18px;
	}
	.fixup li + li {
		margin-top: 4px;
	}
	.hints {
		border-top: 1px solid var(--border-color);
		padding-top: 8px;
	}
</style>
