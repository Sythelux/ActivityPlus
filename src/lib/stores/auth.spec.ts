/**
 * The OAuth redirect URI.
 *
 * The defect was a join, not a typo: `origin + '/' + '/login'`. So the contract
 * has two halves, the helper builds one clean URI, and neither half of the
 * dance builds its own by hand, and both are pinned here. The second half
 * reads `auth.ts` as text, the technique the rest of the source-reading specs
 * use, because a helper that only one call site adopts leaves the mismatch
 * that breaks the exchange.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { redirectUri } from './auth';

/** Every place the store builds the URI itself, via slash interpolation. */
const HAND_BUILT = /location\.origin\s*\}?\s*\/\$\{|location\.origin \+ ['"]\//;

describe('redirectUri', () => {
	it('joins the origin and the path with exactly one slash', () => {
		expect(redirectUri('http://localhost:5173')).toBe('http://localhost:5173/login');
	});

	it('leaves no doubled slash after the origin', () => {
		expect(redirectUri('http://localhost:5173')).not.toContain('//login');
		expect(redirectUri('http://localhost:5173').replace(/^https?:\/\//, '')).not.toContain('//');
	});

	it('drops a trailing slash on the origin, so a dev server that adds one cannot reintroduce it', () => {
		expect(redirectUri('http://localhost:5173/')).toBe('http://localhost:5173/login');
		expect(redirectUri('https://social.example/')).toBe('https://social.example/login');
	});

	it('keeps a port and a https origin intact', () => {
		expect(redirectUri('https://social.example:8443')).toBe('https://social.example:8443/login');
	});
});

describe('the auth store', () => {
	const source = readFileSync(new URL('./auth.ts', import.meta.url), 'utf8');

	it('builds the redirect URI in one place, not at each call site', () => {
		expect(source).not.toMatch(HAND_BUILT);
	});

	it('feeds the same helper to registration and to the code exchange', () => {
		const uses = [...source.matchAll(/redirectUri\(location\.origin\)/g)];
		expect(uses).toHaveLength(2);
	});
});
