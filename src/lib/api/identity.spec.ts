/**
 * Keyoxide link parsing spec, uses the vitest-compatible shim until a runner lands.
 */
import { describe, it, expect } from '$lib/i18n/test-helpers';
import type { Entity } from 'megalodon';
import { keyoxideIdFromValue, keyoxideProfileUrl } from './identity';

const fp = '3637202523E7C1309AB79E99EF2DC5827B445F4B';

describe('keyoxideIdFromValue', () => {
	it('reads fingerprints, ASP ids and WKD emails from links and text', () => {
		expect(keyoxideIdFromValue(`<a href="https://keyoxide.org/${fp}" rel="me">keyoxide.org/…</a>`)).toBe(fp);
		expect(keyoxideIdFromValue('https://keyoxide.org/aspe:keyoxide.org:ABC123')).toBe('aspe:keyoxide.org:ABC123');
		expect(keyoxideIdFromValue('https://keyoxide.org/wkd/me%40example.org')).toBe('me@example.org');
		expect(keyoxideIdFromValue('https://example.org/' + fp)).toBe(null);
		expect(keyoxideIdFromValue('@me:matrix.org')).toBe(null);
	});
});

describe('keyoxideProfileUrl', () => {
	const fields = [{ name: 'Keyoxide', value: `https://keyoxide.org/${fp}`, verified_at: null }] as Entity.Field[];
	it('re-points the id to the configured instance, off without one', () => {
		expect(keyoxideProfileUrl([], fields)).toBe(null);
		expect(keyoxideProfileUrl(['kx.example.net'], fields)).toBe(`https://kx.example.net/${fp}`);
	});
});
