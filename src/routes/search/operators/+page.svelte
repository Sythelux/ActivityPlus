<script lang="ts">
	import { browser } from '$app/environment';
	import { APP_NAME } from '$lib/constants';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { loadSearchProfile } from '$lib/search/profile';
	import type { SearchProfile } from '$lib/search/types';
	import OperatorPanel from '$lib/components/OperatorPanel.svelte';

	/**
	 * `/search/operators`: the operator reference as a page.
	 *
	 * The waffle's Help entry lands here, so the same catalogue the box teaches
	 * is reachable without starting a search. Rendered from the catalogue the
	 * parser validates against, so the page cannot document a prefix the app
	 * does not implement.
	 */
	let profile = $state<SearchProfile | null>(null);

	$effect(() => {
		if (!browser) return;
		let cancelled = false;
		void loadSearchProfile({
			serverUri: $auth.mastodonServerUri ?? '',
			accessToken: $auth.accessToken ?? '',
			providers: {
				eventProviders: $settings.eventProviders.length > 0,
				groupProviders: $settings.groupProviders.length > 0,
				mapsProvider: Boolean($settings.mapsSearchProvider)
			}
		}).then((loaded) => {
			if (!cancelled) profile = loaded;
		});
		return () => {
			cancelled = true;
		};
	});
</script>

<svelte:head>
	<title>{$t(I18nTags.search.operators_title)}, {APP_NAME}</title>
</svelte:head>

<div class="page-frame page-frame--tight operators-page">
	<header class="page-head">
		<h1 class="page-title">{$t(I18nTags.search.operators_title)}</h1>
		<p class="page-sub secondary-read-text-color">{$t(I18nTags.search.operators_sub)}</p>
	</header>

	<OperatorPanel presentation="sheet" {profile} problems={[]} activePrefix={null} />
</div>

<style>
	/* A reading page with its own 760px measure (between the 720px reading role
	   and the 1080px grid); the frame supplies the 8px first step and the
	   centring. */
	.operators-page {
		max-width: 760px;
	}
	.page-head {
		margin-bottom: 16px;
	}
	.page-title {
		margin: 0;
		font-size: var(--type-title-size);
		font-weight: 600;
		color: var(--text);
	}
	.page-sub {
		margin: 4px 0 0;
		font-size: var(--type-small-size);
	}
</style>
