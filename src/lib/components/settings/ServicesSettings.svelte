<script lang="ts">
	import { get } from 'svelte/store';
	import { searchPlaces } from '$lib/api/places';
	import { ownEntries } from '$lib/config';
	import { adminConfig } from '$lib/stores/adminConfig';
	import { settings } from '$lib/stores/settings';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { getSettingsPage } from '$lib/settings/settingsPage.svelte';
	import SettingsGroup from './SettingsGroup.svelte';
	import SettingRow from './SettingRow.svelte';
	import ProviderListEditor from './ProviderListEditor.svelte';

	/**
	 * Advanced > Services: every provider list, each in a collapsed group with
	 * a one-line summary of what is configured. Storage and behaviour per
	 * provider are unchanged from the single-page settings.
	 */
	const page = getSettingsPage();

	// What the user can edit: their own entries, minus admin duplicates.
	const ownGroups = $derived(ownEntries($settings.groupProviders, $adminConfig.groupProviders));
	const ownVideo = $derived(ownEntries($settings.videoProviders, $adminConfig.videoProviders));
	const ownIdentity = $derived(
		ownEntries($settings.identityProviders, $adminConfig.identityProviders)
	);

	function summarize(own: number, admin: number): string {
		if (own === 0 && admin === 0) return $t(I18nTags.settings.services_summary_none);
		const parts: string[] = [];
		if (own > 0) parts.push($t(I18nTags.settings.services_summary_own, { count: own }));
		if (admin > 0) parts.push($t(I18nTags.settings.services_summary_admin, { count: admin }));
		return parts.join(', ');
	}

	// Scalar map settings mirror the store locally and persist on blur/submit.
	let mapsSearchProvider = $state(get(settings).mapsSearchProvider);
	let mapsTileTemplate = $state(get(settings).mapsTileTemplate);
	let homeAreaQuery = $state(get(settings).mapsHomeArea?.name ?? '');

	function saveMapsSearchProvider(): void {
		const previous = get(settings).mapsSearchProvider;
		settings.setMapsSearchProvider(mapsSearchProvider);
		mapsSearchProvider = get(settings).mapsSearchProvider;
		if (mapsSearchProvider === previous) return;
		page.notify(() => {
			settings.setMapsSearchProvider(previous);
			mapsSearchProvider = get(settings).mapsSearchProvider;
		});
	}

	function saveMapsTileTemplate(): void {
		const previous = get(settings).mapsTileTemplate;
		settings.setMapsTileTemplate(mapsTileTemplate);
		mapsTileTemplate = get(settings).mapsTileTemplate;
		if (mapsTileTemplate === previous) return;
		page.notify(() => {
			settings.setMapsTileTemplate(previous);
			mapsTileTemplate = get(settings).mapsTileTemplate;
		});
	}

	// Home area: geocoded once on save (submit-only, per the Nominatim usage policy).
	async function saveHomeArea(): Promise<void> {
		page.clearError('services.maps_home');
		const current = get(settings);
		const query = homeAreaQuery.trim();
		if (!query) {
			if (!current.mapsHomeArea) return;
			settings.setMapsHomeArea(null);
			page.notify();
			return;
		}
		if (query === current.mapsHomeArea?.name || !current.mapsSearchProvider) return;
		const [hit] = await searchPlaces(current.mapsSearchProvider, query, 1).catch(() => []);
		if (!hit) {
			page.fail(
				'services.maps_home',
				new Error($t(I18nTags.settings.maps_home_area_not_found, { query }))
			);
			return;
		}
		const name = hit.locality ?? hit.name;
		settings.setMapsHomeArea({ name, latitude: hit.latitude, longitude: hit.longitude });
		homeAreaQuery = name;
		page.notify();
	}

	const mapsSummary = $derived(
		$settings.mapsSearchProvider
			? $t(I18nTags.settings.services_summary_maps, { host: $settings.mapsSearchProvider })
			: $t(I18nTags.settings.services_summary_none)
	);
</script>

{#if !page.searching}
	<p class="lead">{$t(I18nTags.settings.services_lead)}</p>
{/if}

<SettingsGroup
	groupId="services.groups"
	collapsible
	summary={summarize(ownGroups.length, $adminConfig.groupProviders.length)}
>
	<SettingRow id="services.groups" label={$t(I18nTags.settings.group_providers)} hint={$t(I18nTags.settings.group_providers_sub)} stacked>
		<ProviderListEditor
			items={ownGroups}
			adminItems={$adminConfig.groupProviders}
			placeholder={$t(I18nTags.settings.group_provider_placeholder)}
			emptyText={$t(I18nTags.settings.no_group_providers)}
			onadd={(value) => settings.addGroupProvider(value)}
			onremove={(value) => settings.removeGroupProvider(value)}
		/>
	</SettingRow>
</SettingsGroup>

<SettingsGroup
	groupId="services.video"
	collapsible
	summary={summarize(ownVideo.length, $adminConfig.videoProviders.length)}
>
	<SettingRow id="services.video" label={$t(I18nTags.settings.video_providers)} hint={$t(I18nTags.settings.video_providers_sub)} stacked>
		<ProviderListEditor
			items={ownVideo}
			adminItems={$adminConfig.videoProviders}
			placeholder={$t(I18nTags.settings.video_provider_placeholder)}
			emptyText={$t(I18nTags.settings.no_video_providers)}
			onadd={(value) => settings.addVideoProvider(value)}
			onremove={(value) => settings.removeVideoProvider(value)}
		/>
	</SettingRow>
</SettingsGroup>

<SettingsGroup
	groupId="services.streams"
	collapsible
	summary={summarize($settings.streamLinks.length, 0)}
>
	<SettingRow id="services.streams" label={$t(I18nTags.settings.stream_links)} hint={$t(I18nTags.settings.stream_links_sub)} stacked>
		<ProviderListEditor
			items={$settings.streamLinks}
			placeholder={$t(I18nTags.settings.stream_link_placeholder)}
			emptyText={$t(I18nTags.settings.no_stream_links)}
			onadd={(value) => settings.addStreamLink(value)}
			onremove={(value) => settings.removeStreamLink(value)}
		/>
	</SettingRow>
</SettingsGroup>

<SettingsGroup
	groupId="services.events"
	collapsible
	summary={summarize($settings.eventProviders.length, 0)}
>
	<SettingRow id="services.events" label={$t(I18nTags.settings.event_providers)} hint={$t(I18nTags.settings.event_providers_sub)} stacked>
		<ProviderListEditor
			items={$settings.eventProviders}
			placeholder={$t(I18nTags.settings.event_provider_placeholder)}
			emptyText={$t(I18nTags.settings.no_event_providers)}
			onadd={(value) => settings.addEventProvider(value)}
			onremove={(value) => settings.removeEventProvider(value)}
		/>
	</SettingRow>
</SettingsGroup>

<SettingsGroup groupId="services.maps" collapsible summary={mapsSummary}>
	<SettingRow
		id="services.maps_search"
		label={$t(I18nTags.settings.maps_search_provider)}
		hint={$t(I18nTags.settings.maps_search_provider_sub)}
		stacked
	>
		{#snippet control({ labelId, describedBy })}
			<form
				onsubmit={(e) => {
					e.preventDefault();
					saveMapsSearchProvider();
				}}
			>
				<input
					class="text-input"
					type="text"
					name="maps_search_provider"
					bind:value={mapsSearchProvider}
					onblur={saveMapsSearchProvider}
					placeholder={$t(I18nTags.settings.maps_search_provider_placeholder)}
					aria-labelledby={labelId}
					aria-describedby={describedBy || undefined}
				/>
			</form>
		{/snippet}
	</SettingRow>
	<SettingRow
		id="services.maps_tiles"
		label={$t(I18nTags.settings.maps_tile_template)}
		hint={$t(I18nTags.settings.maps_tile_template_sub)}
		stacked
	>
		{#snippet control({ labelId, describedBy })}
			<form
				onsubmit={(e) => {
					e.preventDefault();
					saveMapsTileTemplate();
				}}
			>
				<input
					class="text-input"
					type="text"
					name="maps_tile_template"
					bind:value={mapsTileTemplate}
					onblur={saveMapsTileTemplate}
					placeholder={$t(I18nTags.settings.maps_tile_template_placeholder)}
					aria-labelledby={labelId}
					aria-describedby={describedBy || undefined}
				/>
			</form>
		{/snippet}
	</SettingRow>
	<SettingRow
		id="services.maps_home"
		label={$t(I18nTags.settings.maps_home_area)}
		hint={$t(I18nTags.settings.maps_home_area_sub)}
		disabled={!$settings.mapsSearchProvider}
		reason={$t(I18nTags.settings.maps_home_area_reason)}
		stacked
	>
		{#snippet control({ labelId, describedBy })}
			<form
				onsubmit={(e) => {
					e.preventDefault();
					void saveHomeArea();
				}}
			>
				<input
					class="text-input"
					type="text"
					name="maps_home_area"
					bind:value={homeAreaQuery}
					onblur={() => void saveHomeArea()}
					disabled={!$settings.mapsSearchProvider}
					placeholder={$t(I18nTags.settings.maps_home_area_placeholder)}
					aria-labelledby={labelId}
					aria-describedby={describedBy || undefined}
				/>
			</form>
		{/snippet}
	</SettingRow>
</SettingsGroup>

<SettingsGroup
	groupId="services.identity"
	collapsible
	summary={summarize(ownIdentity.length, $adminConfig.identityProviders.length)}
>
	<SettingRow id="services.identity" label={$t(I18nTags.settings.identity_providers)} hint={$t(I18nTags.settings.identity_providers_sub)} stacked>
		<ProviderListEditor
			items={ownIdentity}
			adminItems={$adminConfig.identityProviders}
			placeholder={$t(I18nTags.settings.identity_provider_placeholder)}
			emptyText={$t(I18nTags.settings.no_identity_providers)}
			onadd={(value) => settings.addIdentityProvider(value)}
			onremove={(value) => settings.removeIdentityProvider(value)}
		/>
	</SettingRow>
</SettingsGroup>


<style>
	.lead {
		margin: 0 0 8px;
		font-size: var(--type-body-size);
		line-height: var(--type-body-leading);
		color: var(--secondary-text);
	}
	.text-input {
		width: 100%;
		box-sizing: border-box;
		border: 1px solid var(--border-color);
		border-radius: 2px;
		padding: 6px 8px;
		font-family: inherit;
		font-size: var(--type-button-size);
		color: var(--text);
		background: var(--card-bg);
	}
	.text-input:focus {
		outline: none;
		border-color: var(--secondary);
	}
	.text-input:disabled {
		cursor: default;
	}
</style>
