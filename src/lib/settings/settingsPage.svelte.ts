/**
 * Shared state for the Settings shell and its category panes.
 *
 * The `/settings` layout creates one instance and puts it in context; every
 * category component reads the server account, the live search filter, the
 * autosave toast and the per-row errors from it. That way the search results
 * view (which renders several categories at once) and the single-category
 * routes share one account fetch and one toast.
 */
import { getContext, setContext } from 'svelte';
import type { Entity } from 'megalodon';
import {
	getCredentialAccount,
	getFeaturedTags,
	getPushSubscription,
	updateAccountSettings,
	type AccountSettingsPatch,
	type CredentialAccount
} from '$lib/api';
import { auth } from '$lib/stores/auth';
import { translateCurrent } from '$lib/i18n';
import { I18nTags } from '$lib/i18n/tags';
import { applyAccountPatch, invertAccountPatch } from './accountPatch';

export interface SettingsToast {
	message: string;
	/** Present when the change can be reverted from the toast. */
	undo?: () => void;
}

const TOAST_MS = 3000;
const UNDO_TOAST_MS = 6000;

export class SettingsPageState {
	account = $state<CredentialAccount | null>(null);
	loading = $state(false);
	loadError = $state<string | null>(null);
	featuredTags = $state<Entity.FeaturedTag[]>([]);
	pushSub = $state<Entity.PushSubscription | null>(null);
	/** Inline error per row id, shown next to the control that failed. */
	errors = $state<Record<string, string>>({});
	toast = $state<SettingsToast | null>(null);

	#visibleRows: () => Set<string> | null;
	#toastTimer: ReturnType<typeof setTimeout> | undefined;

	/** `visibleRows` returns the matching row ids, or `null` when not searching. */
	constructor(visibleRows: () => Set<string> | null) {
		this.#visibleRows = visibleRows;
	}

	get searching(): boolean {
		return this.#visibleRows() !== null;
	}

	isRowVisible(id: string): boolean {
		const visible = this.#visibleRows();
		return visible === null || visible.has(id);
	}

	anyRowVisible(ids: readonly string[]): boolean {
		return ids.some((id) => this.isRowVisible(id));
	}

	/** Load the account, featured tags and push subscription. Returns a cancel function. */
	load(): () => void {
		let cancelled = false;
		this.loading = true;
		this.loadError = null;
		getCredentialAccount()
			.then((acc) => {
				if (cancelled) return;
				this.account = acc;
				auth.setCurrentUserAccount(acc);
			})
			.catch((err: unknown) => {
				if (cancelled) return;
				this.loadError =
					err instanceof Error ? err.message : translateCurrent(I18nTags.settings.save_failed);
			})
			.finally(() => {
				if (!cancelled) this.loading = false;
			});
		getFeaturedTags()
			.then((tags) => {
				if (!cancelled) this.featuredTags = tags;
			})
			.catch(() => {});
		getPushSubscription()
			.then((sub) => {
				if (!cancelled) this.pushSub = sub;
			})
			.catch(() => {});
		return () => {
			cancelled = true;
		};
	}

	/** Confirm an autosave; pass `undo` to offer reverting it from the toast. */
	notify(undo?: () => void, message = translateCurrent(I18nTags.settings.updated)): void {
		this.toast = { message, undo };
		clearTimeout(this.#toastTimer);
		this.#toastTimer = setTimeout(() => (this.toast = null), undo ? UNDO_TOAST_MS : TOAST_MS);
	}

	/** Run the toast's undo action once. */
	undo(): void {
		const action = this.toast?.undo;
		this.dismissToast();
		action?.();
	}

	dismissToast(): void {
		clearTimeout(this.#toastTimer);
		this.toast = null;
	}

	/** Mark a row as failed; the message renders under that row. */
	fail(rowId: string, err: unknown): void {
		const message =
			err instanceof Error && err.message
				? err.message
				: translateCurrent(I18nTags.settings.save_failed);
		this.errors = { ...this.errors, [rowId]: message };
		this.dismissToast();
	}

	clearError(rowId: string): void {
		if (!(rowId in this.errors)) return;
		const { [rowId]: _removed, ...rest } = this.errors;
		this.errors = rest;
	}

	/**
	 * Save a server-backed account setting: apply it optimistically, PATCH the
	 * server, and revert plus show the error under `rowId` if that fails.
	 */
	async saveAccount(rowId: string, patch: AccountSettingsPatch, undoable = true): Promise<void> {
		const before = this.account;
		if (!before) return;
		const undoPatch = invertAccountPatch(before, patch);
		this.clearError(rowId);
		this.account = applyAccountPatch(before, patch);
		try {
			const updated = await updateAccountSettings(patch);
			// Keep the untyped fields the PATCH response omits.
			this.account = { ...this.account, ...updated } as CredentialAccount;
			auth.setCurrentUserAccount(updated);
			if (undoable) {
				this.notify(() => void this.saveAccount(rowId, undoPatch, false));
			} else {
				this.notify(undefined, translateCurrent(I18nTags.settings.undone));
			}
		} catch (err: unknown) {
			this.account = before;
			this.fail(rowId, err);
		}
	}

	destroy(): void {
		clearTimeout(this.#toastTimer);
	}
}

const KEY = Symbol('settings-page');

export function setSettingsPage(state: SettingsPageState): void {
	setContext(KEY, state);
}

export function getSettingsPage(): SettingsPageState {
	const state = getContext<SettingsPageState | undefined>(KEY);
	if (!state) throw new Error('getSettingsPage() called outside the /settings layout');
	return state;
}
