// Manual harness (vitest not yet wired): type-checks under `pnpm check` and is
// picked up by Vitest when the runner lands. See src/lib/i18n/test-helpers.ts.
import { describe, it, expect } from './i18n/test-helpers';
import {
	parseAdminConfig,
	effectiveGroupProviders,
	effectiveVideoProviders,
	effectiveIdentityProviders,
	ownEntries
} from './config';

describe('parseAdminConfig', () => {
	it('returns an empty config for garbage input', () => {
		expect(parseAdminConfig(null).groupProviders.length).toBe(0);
		expect(parseAdminConfig(undefined).videoProviders.length).toBe(0);
		expect(parseAdminConfig('nope').identityProviders.length).toBe(0);
	});

	it('normalizes group handles and drops invalid video providers', () => {
		const cfg = parseAdminConfig({
			groupProviders: [' @example.org ', '@ART@gallery.example '],
			videoProviders: ['https://Meet.example.org/sub', 'nope'],
			identityProviders: ['https://Keyoxide.example.org/path', '']
		});
		expect(cfg.groupProviders[0]).toBe('example.org');
		expect(cfg.groupProviders[1]).toBe('art@gallery.example');
		// `nope` has no dot → parseVideoProvider drops it.
		expect(cfg.videoProviders.length).toBe(1);
		expect(cfg.videoProviders[0]).toBe('meet.example.org');
		expect(cfg.identityProviders[0]).toBe('keyoxide.example.org');
	});
});

describe('cascade helpers', () => {
	it('group providers: admin first, then the user’s own additions', () => {
		const out = effectiveGroupProviders(['b.example.org', 'a.example.org'], ['a.example.org', 'adm.example.org']);
		expect(JSON.stringify(out)).toBe(JSON.stringify(['a.example.org', 'adm.example.org', 'b.example.org']));
	});

	it('video/identity providers: user first, admin as fallback', () => {
		const out = effectiveVideoProviders(['b.example.org', 'x.example.org'], ['a.example.org', 'b.example.org']);
		expect(JSON.stringify(out)).toBe(JSON.stringify(['b.example.org', 'x.example.org', 'a.example.org']));
		expect(JSON.stringify(effectiveIdentityProviders([], ['kx.example.org']))).toBe(
			JSON.stringify(['kx.example.org'])
		);
	});

	it('ownEntries drops entries the admin already set (read-only in the UI)', () => {
		expect(JSON.stringify(ownEntries(['a.example.org', 'b.example.org'], ['a.example.org']))).toBe(
			JSON.stringify(['b.example.org'])
		);
	});
});