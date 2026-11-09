<script lang="ts">
	import type { Entity } from 'megalodon';
	import { get } from 'svelte/store';
	import { browser } from '$app/environment';
	import { updatePushAlerts } from '$lib/api';
	import { NotificationTypes } from '$lib/constants';
	import { requestNotificationPermission } from '$lib/notifications';
	import {
		settings,
		isNotificationInAppEnabled,
		isNotificationDesktopEnabled
	} from '$lib/stores/settings';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { NOTIFICATION_GROUPS, notificationRowId } from '$lib/search/settingsSearch';
	import { getSettingsPage } from '$lib/settings/settingsPage.svelte';
	import SettingsGroup from './SettingsGroup.svelte';
	import SettingRow from './SettingRow.svelte';
	import Switch from './Switch.svelte';

	/**
	 * Notifications: the Desktop alerts master switch, then one flat table of
	 * the 9 types under 4 subheadings with "Show in Notifications" and
	 * "Desktop alert" columns. The Desktop column greys with a visible reason
	 * while alerts are off, blocked by the browser, or unsupported.
	 */
	const page = getSettingsPage();

	type Permission = NotificationPermission | 'unsupported';
	function readPermission(): Permission {
		if (!browser || !('Notification' in window)) return 'unsupported';
		return window.Notification.permission;
	}
	let permission = $state<Permission>(readPermission());

	const desktopOn = $derived($settings.desktopNotifications);
	const blocked = $derived(permission === 'denied');
	const unsupported = $derived(permission === 'unsupported');
	const desktopColumnOff = $derived(!desktopOn || blocked || unsupported);
	const desktopReason = $derived(
		unsupported
			? $t(I18nTags.settings.desktop_unsupported_reason)
			: blocked
				? $t(I18nTags.notifications.blocked_hint)
				: $t(I18nTags.settings.desktop_off_reason)
	);
	const pushSub = $derived(page.pushSub);
	const hasUnsupportedPush = $derived(
		pushSub !== null && NOTIFICATION_GROUPS.some((g) => g.items.some((item) => !item.push))
	);

	async function setDesktop(next: boolean): Promise<void> {
		if (!next) {
			settings.setDesktopNotifications(false);
			page.notify(() => settings.setDesktopNotifications(true));
			return;
		}
		const granted = await requestNotificationPermission();
		permission = readPermission();
		if (granted) {
			settings.setDesktopNotifications(true);
			page.notify(() => settings.setDesktopNotifications(false));
		}
	}

	function setInApp(type: string, next: boolean): void {
		settings.setNotificationInApp(type, next);
		page.notify(() => settings.setNotificationInApp(type, !next));
	}

	/** Mirror the per-type desktop policy to the server push subscription, if any. */
	async function syncPushAlerts(): Promise<void> {
		if (!page.pushSub) return;
		const state = get(settings);
		const alerts: Entity.Alerts = {
			mention: isNotificationDesktopEnabled(state, NotificationTypes.MENTION),
			favourite: isNotificationDesktopEnabled(state, NotificationTypes.FAVOURITE),
			reblog: isNotificationDesktopEnabled(state, NotificationTypes.REBLOG),
			follow: isNotificationDesktopEnabled(state, NotificationTypes.FOLLOW),
			poll: isNotificationDesktopEnabled(state, NotificationTypes.POLL)
		};
		try {
			const updated = await updatePushAlerts(alerts);
			if (updated) page.pushSub = updated;
		} catch {
			// Best-effort: the local policy still applies while the app is open.
		}
	}

	function setDesktopType(type: string, next: boolean): void {
		settings.setNotificationDesktop(type, next);
		void syncPushAlerts();
		page.notify(() => {
			settings.setNotificationDesktop(type, !next);
			void syncPushAlerts();
		});
	}
</script>

<SettingsGroup groupId="notifications.desktop">
	<SettingRow
		id="notifications.desktop"
		label={$t(I18nTags.settings.desktop_alerts_toggle)}
		hint={$t(I18nTags.settings.desktop_notifications_hint)}
		disabled={blocked || unsupported}
		reason={desktopReason}
	>
		{#snippet control({ labelId, describedBy })}
			<Switch
				checked={desktopOn && !blocked && !unsupported}
				disabled={blocked || unsupported}
				labelledby={labelId}
				describedby={describedBy}
				onchange={(next) => void setDesktop(next)}
			/>
		{/snippet}
	</SettingRow>
</SettingsGroup>

<SettingsGroup groupId="notifications.types">
	{#if desktopColumnOff}
		<p class="column-reason" id="notif-desktop-reason">
			<span class="material-symbols-outlined" aria-hidden="true">info</span>
			{desktopReason}
		</p>
	{/if}
	<table class="notif-table">
		<thead>
			<tr>
				<th scope="col" class="type-col">{$t(I18nTags.settings.notif_type_col)}</th>
				<th scope="col" class="check-col">{$t(I18nTags.settings.notif_in_app)}</th>
				<th scope="col" class="check-col" class:greyed={desktopColumnOff}
					>{$t(I18nTags.settings.notif_desktop)}</th
				>
			</tr>
		</thead>
		{#each NOTIFICATION_GROUPS as group (group.id)}
			{#if page.anyRowVisible(group.items.map((item) => notificationRowId(item.type)))}
				<tbody>
					<tr class="subhead">
						<th scope="colgroup" colspan="3">{$t(group.titleTag)}</th>
					</tr>
					{#each group.items as item (item.type)}
						{#if page.isRowVisible(notificationRowId(item.type))}
							{@const noPush = pushSub !== null && !item.push}
							<tr data-setting-row={notificationRowId(item.type)}>
								<th scope="row" class="type-label">
									{$t(item.tag)}{#if noPush}<span class="marker" aria-hidden="true">*</span>{/if}
								</th>
								<td class="check">
									<input
										type="checkbox"
										name="notif_in_app"
										checked={isNotificationInAppEnabled($settings, item.type)}
										onchange={(e) => setInApp(item.type, e.currentTarget.checked)}
										aria-label={`${$t(item.tag)}: ${$t(I18nTags.settings.notif_in_app)}`}
									/>
								</td>
								<td class="check" class:greyed={desktopColumnOff}>
									<input
										type="checkbox"
										name="notif_desktop"
										checked={isNotificationDesktopEnabled($settings, item.type)}
										disabled={desktopColumnOff}
										onchange={(e) => setDesktopType(item.type, e.currentTarget.checked)}
										aria-label={`${$t(item.tag)}: ${$t(I18nTags.settings.notif_desktop)}`}
										aria-describedby={[
											desktopColumnOff ? 'notif-desktop-reason' : '',
											noPush ? 'notif-push-note' : ''
										]
											.filter(Boolean)
											.join(' ') || undefined}
									/>
								</td>
							</tr>
						{/if}
					{/each}
				</tbody>
			{/if}
		{/each}
	</table>
	{#if hasUnsupportedPush}
		<p class="footnote" id="notif-push-note">{$t(I18nTags.settings.notif_push_note)}</p>
	{/if}
</SettingsGroup>

<style>
	.column-reason {
		display: flex;
		align-items: center;
		gap: 4px;
		margin: 4px 0 8px;
		font-size: var(--type-body-size);
		line-height: var(--type-body-leading);
		color: var(--text);
	}
	.column-reason .material-symbols-outlined {
		font-size: var(--icon-nav);
		color: var(--secondary-text);
	}
	.notif-table {
		width: 100%;
		border-collapse: collapse;
		margin-top: 4px;
	}
	thead th {
		padding: 0 0 6px;
		font-size: var(--type-small-size);
		line-height: var(--type-small-leading);
		font-weight: 400;
		color: var(--secondary-text);
		border-bottom: 1px solid color-mix(in srgb, var(--border-color) 60%, transparent);
	}
	.type-col {
		text-align: left;
	}
	.check-col {
		width: 96px;
		text-align: center;
	}
	.subhead th {
		padding: 12px 0 4px;
		text-align: left;
		font-size: var(--type-section-size);
		line-height: var(--type-section-leading);
		font-weight: 700;
		color: var(--text);
	}
	.type-label {
		padding: 6px 0;
		text-align: left;
		font-size: var(--type-body-size);
		line-height: var(--type-body-leading);
		font-weight: 400;
		color: var(--text);
	}
	.marker {
		margin-left: 2px;
		color: var(--secondary-text);
	}
	.check {
		text-align: center;
	}
	.check input {
		accent-color: var(--secondary);
	}
	.greyed {
		opacity: 0.45;
	}
	.footnote {
		margin: 8px 0 0;
		font-size: var(--type-body-size);
		line-height: var(--type-body-leading);
		color: var(--secondary-text);
	}
	@media (max-width: 600px) {
		.check-col {
			width: 72px;
		}
	}
</style>
