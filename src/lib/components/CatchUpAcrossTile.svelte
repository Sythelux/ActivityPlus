<script lang="ts">
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import type { CatchUpWindow } from '$lib/catchUp/model';

	/**
	 * "Across all your lists": how much is waiting outside this
	 * list, and a door to Following's catch-up. The spec draws the door and
	 * stops; a real cross-list view is a separate effort.
	 *
	 * The corner close is the flat icon button (`.icon-flat`: 32px, 2px corner,
	 * no resting chrome); the full circle is reserved for the waffle, the bell
	 * and the profile photo. It dismisses the tile for good, per account.
	 */
	let {
		list,
		count,
		approximate,
		window,
		ondismiss
	}: {
		list: string;
		count: number;
		approximate: boolean;
		window: CatchUpWindow;
		ondismiss: () => void;
	} = $props();

	const posts = $derived($t(I18nTags.catchUp.posts, { count }));
	const body = $derived(
		$t(approximate ? I18nTags.catchUp.across_body_more : I18nTags.catchUp.across_body, { posts, list })
	);
</script>

<section class="tile card-surface" aria-labelledby="across-title">
	<button
		type="button"
		class="icon-flat close"
		aria-label={$t(I18nTags.catchUp.across_dismiss)}
		title={$t(I18nTags.catchUp.across_dismiss)}
		onclick={ondismiss}
	>
		<span class="material-symbols-outlined" aria-hidden="true">close</span>
	</button>
	<h2 id="across-title">{$t(I18nTags.catchUp.across_title)}</h2>
	<p>{body}</p>
	<a class="link" href={`/?catch-up=${window}`}>{$t(I18nTags.catchUp.across_link)}</a>
</section>

<style>
	.tile {
		position: relative;
		padding: 16px;
	}
	.close {
		position: absolute;
		top: 8px;
		right: 8px;
	}
	.link:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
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
</style>
