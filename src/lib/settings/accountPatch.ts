/**
 * Pure helpers for the server-backed settings: apply a settings
 * patch to the cached account optimistically, and compute the patch that
 * undoes it. Kept free of stores and fetch so they are covered by a spec.
 */
import type { AccountSettingsPatch, CredentialAccount } from '$lib/api';

/** The account with `patch` applied, as the server will report it. */
export function applyAccountPatch(
	account: CredentialAccount,
	patch: AccountSettingsPatch
): CredentialAccount {
	const next: CredentialAccount = { ...account };
	if (patch.locked !== undefined) next.locked = patch.locked;
	if (patch.discoverable !== undefined) next.discoverable = patch.discoverable;
	if (patch.indexable !== undefined) next.indexable = patch.indexable;
	if (patch.hideCollections !== undefined) next.hide_collections = patch.hideCollections;
	if (patch.privacy !== undefined || patch.sensitive !== undefined) {
		const source = { ...(account.source ?? {}) } as NonNullable<CredentialAccount['source']>;
		if (patch.privacy !== undefined) source.privacy = patch.privacy;
		if (patch.sensitive !== undefined) source.sensitive = patch.sensitive;
		next.source = source;
	}
	return next;
}

/** The patch that restores the fields `patch` changes to their values in `account`. */
export function invertAccountPatch(
	account: CredentialAccount,
	patch: AccountSettingsPatch
): AccountSettingsPatch {
	const undo: AccountSettingsPatch = {};
	if (patch.locked !== undefined) undo.locked = Boolean(account.locked);
	if (patch.discoverable !== undefined) undo.discoverable = Boolean(account.discoverable);
	// `indexable` defaults to true and `hide_collections` to false.
	if (patch.indexable !== undefined) undo.indexable = account.indexable !== false;
	if (patch.hideCollections !== undefined) undo.hideCollections = account.hide_collections === true;
	if (patch.privacy !== undefined) {
		undo.privacy = (account.source?.privacy ?? 'public') as AccountSettingsPatch['privacy'];
	}
	if (patch.sensitive !== undefined) undo.sensitive = Boolean(account.source?.sensitive);
	return undo;
}
