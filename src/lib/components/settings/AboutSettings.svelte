<script lang="ts">
	import { version } from '../../../../package.json';
	import { APP_NAME } from '$lib/constants';
	import { auth } from '$lib/stores/auth';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import SettingsGroup from './SettingsGroup.svelte';
	import SettingRow from './SettingRow.svelte';

	/** About: app name, version, licence and the server you are connected to. */
	// Develop images append their commit; releases show the version alone.
	const buildCommit = __BUILD_COMMIT__;
	const serverHost = $derived.by(() => {
		try {
			return new URL($auth.mastodonServerUri || '').host;
		} catch {
			return $auth.mastodonServerUri || '';
		}
	});
</script>

<SettingsGroup groupId="about.app">
	<SettingRow
		id="about.version"
		label={$t(I18nTags.settings.about_version_label)}
		hint={$t(I18nTags.settings.about_tagline, { app: APP_NAME })}
	>
		{#snippet control()}
			<span class="value"
				>{APP_NAME} {version}{#if buildCommit}<span class="commit"> ({buildCommit})</span>{/if}</span
			>
		{/snippet}
	</SettingRow>
	<dl class="facts">
		<dt>{$t(I18nTags.settings.about_server)}</dt>
		<dd>{serverHost}</dd>
		<dt>{$t(I18nTags.settings.about_license_label)}</dt>
		<dd>{$t(I18nTags.settings.about_license)}</dd>
	</dl>
	<div class="made">
		<h4 class="made-title">{$t(I18nTags.settings.about_made_title)}</h4>
		<p class="made-body">{$t(I18nTags.settings.about_made_body)}</p>
	</div>
</SettingsGroup>

<style>
	.value {
		font-size: var(--type-button-size);
		font-weight: 600;
		color: var(--text);
	}
	.commit {
		font-weight: 400;
		color: var(--secondary-text);
	}
	.facts {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: 6px 16px;
		margin: 8px 0 0;
		padding-top: 10px;
		border-top: 1px solid color-mix(in srgb, var(--border-color) 60%, transparent);
		font-size: var(--type-body-size);
		line-height: var(--type-body-leading);
	}
	dt {
		color: var(--secondary-text);
	}
	dd {
		margin: 0;
		color: var(--text);
		overflow-wrap: anywhere;
	}
	/* How this was made: a heading and one paragraph, the same scale as the
	   facts above, so the note reads as part of the Application block. */
	.made {
		margin-top: 8px;
		padding-top: 10px;
		border-top: 1px solid color-mix(in srgb, var(--border-color) 60%, transparent);
	}
	.made-title {
		margin: 0;
		font-size: var(--type-button-size);
		line-height: var(--type-button-leading);
		font-weight: 600;
		color: var(--text);
	}
	.made-body {
		margin: 2px 0 0;
		font-size: var(--type-body-size);
		line-height: var(--type-body-leading);
		color: var(--secondary-text);
	}
</style>
