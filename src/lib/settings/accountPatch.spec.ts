import { describe, expect, it } from 'vitest';
import type { CredentialAccount, AccountSettingsPatch } from '$lib/api';
import { applyAccountPatch, invertAccountPatch } from './accountPatch';

/**
 * The optimistic apply / undo pair behind every server-backed Settings row.
 * The important property is the round trip: applying the
 * inverted patch must return the same account, or the toast's Undo sends the
 * wrong value to the server.
 */
function account(overrides: Partial<CredentialAccount> = {}): CredentialAccount {
	return {
		id: '1',
		username: 'syd',
		acct: 'syd',
		display_name: 'Syd',
		locked: false,
		discoverable: true,
		indexable: true,
		hide_collections: false,
		source: { privacy: 'public', sensitive: false },
		...overrides
	} as CredentialAccount;
}

const FIELDS: AccountSettingsPatch[] = [
	{ locked: true },
	{ discoverable: false },
	{ indexable: false },
	{ hideCollections: true },
	{ privacy: 'private' },
	{ sensitive: true }
];

describe('applyAccountPatch', () => {
	it('does not mutate the account it is given', () => {
		const before = account();
		const snapshot = structuredClone(before);
		applyAccountPatch(before, { locked: true, privacy: 'unlisted', sensitive: true });
		expect(before).toEqual(snapshot);
	});

	it('maps camelCase patches onto the account fields', () => {
		const next = applyAccountPatch(account(), {
			locked: true,
			discoverable: false,
			indexable: false,
			hideCollections: true
		});
		expect(next.locked).toBe(true);
		expect(next.discoverable).toBe(false);
		expect(next.indexable).toBe(false);
		expect(next.hide_collections).toBe(true);
	});

	it('writes privacy and sensitive into source, keeping the other source fields', () => {
		const before = account();
		before.source = { ...before.source, note: 'kept' } as CredentialAccount['source'];
		const next = applyAccountPatch(before, { privacy: 'private', sensitive: true });
		expect(next.source?.privacy).toBe('private');
		expect(next.source?.sensitive).toBe(true);
		expect((next.source as Record<string, unknown>)?.note).toBe('kept');
	});

	it('leaves fields the patch does not mention alone', () => {
		const before = account({ locked: true, discoverable: false });
		const next = applyAccountPatch(before, { indexable: false });
		expect(next.locked).toBe(true);
		expect(next.discoverable).toBe(false);
	});
});

describe('invertAccountPatch', () => {
	it.each(FIELDS)('round-trips %o', (patch) => {
		const before = account();
		const undone = applyAccountPatch(applyAccountPatch(before, patch), invertAccountPatch(before, patch));
		expect(undone.locked).toBe(before.locked);
		expect(undone.discoverable).toBe(before.discoverable);
		expect(undone.indexable).toBe(before.indexable);
		expect(undone.hide_collections).toBe(before.hide_collections);
		expect(undone.source?.privacy).toBe(before.source?.privacy);
		expect(undone.source?.sensitive).toBe(before.source?.sensitive);
	});

	it('round-trips an account whose toggles are set the other way', () => {
		const before = account({
			locked: true,
			discoverable: false,
			indexable: false,
			hide_collections: true,
			source: { privacy: 'direct', sensitive: true } as CredentialAccount['source']
		});
		for (const patch of FIELDS) {
			const undone = applyAccountPatch(
				applyAccountPatch(before, patch),
				invertAccountPatch(before, patch)
			);
			expect(undone.locked).toBe(before.locked);
			expect(undone.discoverable).toBe(before.discoverable);
			expect(undone.indexable).toBe(before.indexable);
			expect(undone.hide_collections).toBe(before.hide_collections);
			expect(undone.source?.privacy).toBe(before.source?.privacy);
			expect(undone.source?.sensitive).toBe(before.source?.sensitive);
		}
	});

	it('only inverts the fields the patch touched', () => {
		const undo = invertAccountPatch(account(), { locked: true });
		expect(Object.keys(undo)).toEqual(['locked']);
	});

	it('assumes the documented server defaults when the account omits them', () => {
		const sparse = account({ indexable: undefined, hide_collections: undefined });
		const undo = invertAccountPatch(sparse, { indexable: false, hideCollections: true });
		expect(undo.indexable).toBe(true);
		expect(undo.hideCollections).toBe(false);
	});

	it('falls back to public when the account carries no source privacy', () => {
		const noSource = account({ source: undefined });
		const undo = invertAccountPatch(noSource, { privacy: 'private' });
		expect(undo.privacy).toBe('public');
	});
});
