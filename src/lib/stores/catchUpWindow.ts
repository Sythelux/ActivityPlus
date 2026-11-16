import { get } from 'svelte/store';
import { auth } from '$lib/stores/auth';
import type { CatchUpScope } from '$lib/catchUp/model';
import {
	initialWindow,
	parseRememberedSteps,
	type CatchUpStep,
	type RememberedSteps
} from '$lib/catchUp/scope';
import type { CatchUpWindow } from '$lib/catchUp/model';

/**
 * The window step remembered per scope: which of 1h / middle / 12h
 * you last chose on Following, Local, Public and each list.
 *
 * One localStorage entry per server + account (same owner shape as
 * `stores/notificationRead.ts` and the middle step), holding a JSON map
 * `scope -> step`. A step ('low' | 'mid' | 'high'), not hours, is stored so a
 * remembered "middle" follows a later change of the Settings value. Read on
 * demand: nothing renders from it reactively, the choice only seeds the window
 * when the action is turned on.
 */
export const CATCH_UP_WINDOW_KEY = 'activityCatchUpWindow';

/** The storage key for one owner; the unscoped key while signed out. */
export function catchUpWindowKey(server: string | null | undefined, accountId: string | null | undefined): string {
	const host = (server ?? '').replace(/\/+$/, '');
	return host && accountId ? `${CATCH_UP_WINDOW_KEY}:${host}:${accountId}` : CATCH_UP_WINDOW_KEY;
}

function currentKey(): string {
	const { mastodonServerUri, currentUserAccount } = get(auth);
	return catchUpWindowKey(mastodonServerUri, currentUserAccount?.id);
}

function read(): RememberedSteps {
	try {
		return parseRememberedSteps(localStorage.getItem(currentKey()));
	} catch {
		return {};
	}
}

/** The window a scope opens with: its remembered step, else the middle. */
export function rememberedWindow(scope: CatchUpScope, middleHours: number): CatchUpWindow {
	return initialWindow(read(), scope, middleHours);
}

/** Remember the step chosen for one scope; other scopes are untouched. */
export function rememberStep(scope: CatchUpScope, step: CatchUpStep): void {
	try {
		localStorage.setItem(currentKey(), JSON.stringify({ ...read(), [scope]: step }));
	} catch {
		// Storage blocked: the choice lasts for this visit only.
	}
}
