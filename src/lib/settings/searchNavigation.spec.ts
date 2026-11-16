import { describe, expect, it } from 'vitest';
import { endsSettingsSearch } from './searchNavigation';

const at = (path: string) => ({ url: new URL(path, 'http://localhost') });

describe('endsSettingsSearch', () => {
	it('ends the search when the category changes and no ?q= follows', () => {
		expect(endsSettingsSearch(at('/settings/account'), at('/settings/posting'))).toBe(true);
	});

	it('keeps it for the same category or a move that carries its own query', () => {
		expect(endsSettingsSearch(at('/settings/account'), at('/settings/account?x=1'))).toBe(false);
		expect(endsSettingsSearch(at('/settings/account'), at('/settings/posting?q=lock'))).toBe(false);
	});

	it('does not throw when either end, or its url, is missing (leaving Settings)', () => {
		expect(endsSettingsSearch(null, at('/'))).toBe(false);
		expect(endsSettingsSearch(at('/settings'), null)).toBe(false);
		expect(endsSettingsSearch(undefined, undefined)).toBe(false);
		expect(endsSettingsSearch({ url: null }, at('/'))).toBe(false);
		expect(endsSettingsSearch(at('/settings'), { url: undefined })).toBe(false);
	});
});

describe('the Settings layout', () => {
	it('asks the null-safe helper instead of reading .url.pathname itself', async () => {
		const { readFileSync } = await import('node:fs');
		const layout = readFileSync(new URL('../../routes/settings/+layout.svelte', import.meta.url), 'utf8');
		expect(layout).toContain('endsSettingsSearch(from, to)');
		expect(layout).not.toMatch(/from\.url\.pathname/);
	});
});
