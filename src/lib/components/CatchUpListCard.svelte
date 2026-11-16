<script lang="ts">
	import { page } from '$app/state';
	import { withBack } from '$lib/backLink';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import CatchUpWindowControl from '$lib/components/CatchUpWindowControl.svelte';
	import { facePile } from '$lib/catchUp/tiles';
	import type { CatchUpPerson, CatchUpWindow } from '$lib/catchUp/model';
	import type { CatchUpStep } from '$lib/catchUp/scope';

	/**
	 * The list's own card, "In this list": a lake tile in the
	 * same grid as the posts. It owns the people row (every person in the window
	 * once, badged with their post count, most posts first), the list's gear
	 * and the window control. The page's scope card keeps only the counts and
	 * Done.
	 *
	 * There is no bell: no Mastodon-family server exposes a per-list
	 * notification setting, so the control could never
	 * become available, and STYLE_GUIDE cuts such a control rather than greying it.
	 */
	let {
		label,
		listId,
		people,
		postCount,
		window,
		middleHours,
		onselect,
		capacity = 8
	}: {
		label: string;
		listId: string;
		people: CatchUpPerson[];
		postCount: number;
		window: CatchUpWindow;
		middleHours: number;
		onselect: (step: CatchUpStep, window: CatchUpWindow) => void;
		/** Faces that fit before the overflow tile takes a slot. */
		capacity?: number;
	} = $props();

	let expanded = $state(false);
	const pile = $derived(facePile(people, capacity, expanded));

	function initials(name: string): string {
		return name.trim().slice(0, 2).toUpperCase();
	}
</script>

<section class="tile card-surface" aria-labelledby="list-card-title">
	<div class="head">
		<span class="material-symbols-outlined lead" aria-hidden="true">group</span>
		<h2 id="list-card-title">{$t(I18nTags.catchUp.list_title)}</h2>
		<a class="icon-flat" href={withBack(`/lists/${encodeURIComponent(listId)}/manage`, page.url.pathname + page.url.search)} title={$t(I18nTags.catchUp.gear_label)} aria-label={$t(I18nTags.catchUp.gear_label)}>
			<span class="material-symbols-outlined" aria-hidden="true">settings</span>
		</a>
	</div>
	<p class="sub">
		{$t(I18nTags.catchUp.list_summary, {
			name: label,
			people: $t(I18nTags.catchUp.people, { count: people.length }),
			posts: $t(I18nTags.catchUp.posts, { count: postCount })
		})}
	</p>

	{#if people.length > 0}
		<ul class="people" aria-label={$t(I18nTags.catchUp.people_label)}>
			{#each pile.shown as person (person.id)}
				<li class="face">
					<a
						href={`/accounts/${encodeURIComponent(person.acct ?? person.id)}`}
						aria-label={$t(I18nTags.catchUp.face_label, { name: person.name, count: person.count })}
					>
						<span class="av" aria-hidden="true">
							{#if person.avatar}<img src={person.avatar} alt="" />{:else}{initials(person.name)}{/if}
							<span class="badge">{person.count}</span>
						</span>
						<span class="name" aria-hidden="true">{person.name}</span>
					</a>
				</li>
			{/each}
			{#if pile.hidden > 0}
				<li class="face more">
					<button
						type="button"
						aria-expanded="false"
						aria-label={$t(I18nTags.catchUp.people_more, { count: pile.hidden })}
						onclick={() => (expanded = true)}
					>
						<span class="av" aria-hidden="true">{$t(I18nTags.catchUp.people_more, { count: pile.hidden })}</span>
					</button>
				</li>
			{/if}
		</ul>
		{#if expanded && people.length > capacity}
			<button type="button" class="fewer" aria-expanded="true" onclick={() => (expanded = false)}>
				{$t(I18nTags.catchUp.people_less)}
			</button>
		{/if}
	{/if}

	<div class="win">
		<span class="win-label">{$t(I18nTags.catchUp.window_prompt)}</span>
		<CatchUpWindowControl {window} {middleHours} {onselect} />
	</div>
</section>

<style>
	.tile {
		position: relative;
		padding: 16px;
	}
	.head {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	h2 {
		flex: 1;
		min-width: 0;
		margin: 0;
		font-size: var(--type-section-size);
		font-weight: 700;
		line-height: var(--type-section-leading);
	}
	.lead {
		font-size: var(--icon-inline);
		color: var(--secondary-text);
	}
	.face a:focus-visible,
	.face button:focus-visible,
	.fewer:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}
	.sub {
		margin: 2px 0 0;
		color: var(--secondary-text);
		font-size: var(--type-small-size);
		line-height: var(--type-small-leading);
	}
	.people {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 4px;
		margin: 10px 0 0;
		padding: 10px 0 0;
		list-style: none;
		border-top: 1px solid var(--border-color);
	}
	.face {
		width: 44px;
		text-align: center;
	}
	.face a,
	.face button {
		display: block;
		width: 100%;
		padding: 0;
		border: 0;
		background: none;
		font-family: inherit;
		color: inherit;
		text-decoration: none;
		cursor: pointer;
	}
	.av {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		margin: 0 auto;
		border-radius: 50%;
		background: var(--background);
		color: var(--secondary-text);
		font-size: var(--type-small-size);
		font-weight: 400;
	}
	.av img {
		width: 100%;
		height: 100%;
		border-radius: 50%;
		object-fit: cover;
	}
	.badge {
		position: absolute;
		top: -5px;
		right: -8px;
		min-width: 17px;
		height: 17px;
		padding: 0 4px;
		border-radius: 2px;
		background: var(--card-bg);
		border: 1px solid var(--border-color);
		color: var(--text);
		font-size: var(--type-meta-size);
		font-weight: 400;
		line-height: var(--type-meta-leading);
		text-align: center;
		box-sizing: border-box;
	}
	.name {
		display: block;
		margin-top: 3px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--secondary-text);
		font-size: var(--type-small-size);
		line-height: var(--type-small-leading);
	}
	.more .av {
		border: 1px dashed var(--border-color);
	}
	.fewer {
		margin-top: 6px;
		padding: 0;
		border: 0;
		background: none;
		font-family: inherit;
		font-size: var(--type-small-size);
		line-height: var(--type-small-leading);
		color: var(--primary);
		cursor: pointer;
	}
	.win {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 6px;
		margin-top: 12px;
	}
	.win-label {
		color: var(--secondary-text);
		font-size: var(--type-small-size);
	}
</style>
