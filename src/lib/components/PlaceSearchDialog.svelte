<script lang="ts">
	import { searchPlaces, type PlaceSearchResult } from '$lib/api/places';
	import { settings } from '$lib/stores/settings';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';

	/**
	 * The composer's "📍 Place" search (issue #67 §3). Search-on-submit only
	 * (Enter / the Search button), never as-you-type; the Nominatim usage
	 * policy explicitly forbids autocomplete-style querying.
	 */
	let { open = $bindable(false), onSelect }: { open?: boolean; onSelect: (result: PlaceSearchResult) => void } = $props();

	const searchProvider = $derived($settings.mapsSearchProvider);

	let query = $state('');
	let searching = $state(false);
	let results = $state<PlaceSearchResult[]>([]);

	async function runSearch(): Promise<void> {
		if (!searchProvider || !query.trim()) return;
		searching = true;
		try {
			results = await searchPlaces(searchProvider, query);
		} catch {
			results = [];
		} finally {
			searching = false;
		}
	}

	function pick(result: PlaceSearchResult): void {
		onSelect(result);
		open = false;
		query = '';
		results = [];
	}

	function close(): void {
		open = false;
	}

	function focusOnMount(node: HTMLElement): void {
		node.focus();
	}
</script>

{#if open}
	<div class="overlay" role="presentation" onclick={close}>
		<div
			class="dialog dialog-theme-bg-color"
			role="dialog"
			aria-modal="true"
			aria-label={$t(I18nTags.places.search_placeholder)}
			tabindex="-1"
			onclick={(e) => e.stopPropagation()}
			onkeydown={(e) => {
				if (e.key === 'Escape') close();
			}}
		>
			{#if !searchProvider}
				<p class="hint">{$t(I18nTags.places.no_maps_provider)}</p>
				<a class="hint-link" href="/settings">{$t(I18nTags.places.no_maps_provider_hint)}</a>
			{:else}
				<form
					class="search-form"
					onsubmit={(e) => {
						e.preventDefault();
						void runSearch();
					}}
				>
					<input
						class="search-input"
						type="text"
						name="place_query"
						bind:value={query}
						placeholder={$t(I18nTags.places.search_placeholder)}
						aria-label={$t(I18nTags.places.search_placeholder)}
						use:focusOnMount
					/>
					<button class="search-submit" type="submit" disabled={searching || !query.trim()}>
						{$t(I18nTags.places.search_button)}
					</button>
				</form>
				<ul class="results">
					{#each results as result (`${result.osmType}:${result.osmId}`)}
						<li>
							<button type="button" class="result-row" onclick={() => pick(result)}>
								<span class="material-symbols-outlined result-icon" aria-hidden="true">place</span>
								<span class="result-text">
									<span class="result-name">{result.name}</span>
									<span class="result-address secondary-read-text-color">{result.displayName}</span>
								</span>
							</button>
						</li>
					{/each}
				</ul>
			{/if}
			<button type="button" class="close-btn" onclick={close}>Cancel</button>
		</div>
	</div>
{/if}

<style>
	.overlay {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.4);
		display: flex;
		align-items: flex-start;
		justify-content: center;
		padding-top: 10vh; /* fallback: no dvh support */
		padding-top: 10dvh;
		z-index: 200;
	}
	.dialog {
		width: 480px;
		max-width: calc(100vw - 32px);
		max-height: 70vh; /* fallback: no dvh support */
		max-height: 70dvh;
		overflow-y: auto;
		border-radius: 2px;
		padding: 16px;
		box-shadow: 0 4px 24px rgba(0, 0, 0, 0.3);
	}
	.search-form {
		display: flex;
		gap: 8px;
		margin-bottom: 12px;
	}
	.search-input {
		flex: 1;
		height: 36px;
		padding: 0 12px;
		border: 1px solid var(--track);
		border-radius: 4px;
		font-size: var(--type-button-size);
	}
	.search-submit {
		padding: 0 16px;
		border-radius: 4px;
		border: 1px solid var(--primary);
		background: var(--primary);
		color: var(--alternate-text);
		font-weight: 600;
		cursor: pointer;
	}
	.search-submit:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	.results {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.result-row {
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		padding: 8px 4px;
		border: none;
		background: none;
		text-align: left;
		cursor: pointer;
		font-family: inherit;
		border-bottom: 1px solid var(--border-color);
	}
	.result-icon {
		color: var(--area-places);
	}
	.result-text {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.result-name {
		font-weight: 600;
		font-size: var(--type-button-size);
	}
	.result-address {
		font-size: var(--type-small-size);
	}
	.hint {
		margin: 0 0 4px;
		font-size: var(--type-button-size);
	}
	.hint-link {
		color: var(--primary);
		font-size: var(--type-button-size);
	}
	.close-btn {
		margin-top: 12px;
		background: none;
		border: none;
		color: var(--secondary-text);
		cursor: pointer;
		font-family: inherit;
		font-size: var(--type-button-size);
	}
</style>
