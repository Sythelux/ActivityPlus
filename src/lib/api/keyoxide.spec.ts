import { describe, expect, it } from 'vitest';
import { contactClaims, normalizeKeyoxideProfile, type RawKeyoxideProfile } from './keyoxide';

const ACCOUNT = 'https://fosstodon.org/@yarmo';

function profile(overrides: Partial<RawKeyoxideProfile> = {}, backlinkStatus = 200): RawKeyoxideProfile {
	return {
		identifier: 'aspe:keyoxide.org:TOICV3',
		primaryPersonaIndex: 0,
		personas: [
			{
				name: 'Yarmo',
				email: 'yarmo@example.org',
				description: 'Keyoxide developer',
				isRevoked: false,
				claims: [
					{
						uri: 'https://fosstodon.org/@yarmo/',
						status: backlinkStatus,
						matches: [{ about: { id: 'activitypub', name: 'ActivityPub' }, profile: { display: '@yarmo@fosstodon.org', uri: ACCOUNT } }]
					},
					{
						uri: 'https://codeberg.org/yarmo',
						status: 200,
						matches: [{ about: { id: 'forgejo', name: 'Forgejo' }, profile: { display: 'yarmo@codeberg.org' } }]
					},
					{
						uri: 'matrix:u/yarmo:matrix.org',
						status: 201,
						matches: [{ about: { id: 'matrix', name: 'Matrix' }, profile: { display: '@yarmo:matrix.org' } }]
					},
					{
						uri: 'https://example.com',
						status: 301,
						matches: [{ about: { id: 'dns', name: 'DNS' }, profile: { display: 'example.com' } }]
					}
				]
			}
		],
		...overrides
	};
}

describe('normalizeKeyoxideProfile', () => {
	it('keeps the persona when a verified claim points back at this account', () => {
		const id = normalizeKeyoxideProfile(profile(), ACCOUNT, true);
		expect(id?.name).toBe('Yarmo');
		expect(id?.email).toBe('yarmo@example.org');
		expect(id?.description).toBe('Keyoxide developer');
	});

	it('drops the profile when the backlink is not verified', () => {
		expect(normalizeKeyoxideProfile(profile({}, 301), ACCOUNT, true)).toBeNull();
	});

	it('drops the profile when no claim points at this account', () => {
		expect(normalizeKeyoxideProfile(profile(), 'https://mastodon.social/@someone-else', true)).toBeNull();
	});

	it('shows unchecked claims on the fast first pass without requiring the backlink', () => {
		const id = normalizeKeyoxideProfile(profile({}, 100), ACCOUNT, false);
		expect(id).not.toBeNull();
		expect(id!.claims.every((c) => c.serviceId !== 'activitypub')).toBe(true);
	});

	it('treats only 2xx as verified and leaves out the viewed account itself', () => {
		const id = normalizeKeyoxideProfile(profile(), ACCOUNT, true)!;
		expect(id.claims.map((c) => [c.serviceId, c.verified])).toEqual([
			['forgejo', true],
			['matrix', true],
			['dns', false]
		]);
	});

	it('skips a revoked primary persona and falls back to a live one', () => {
		const raw = profile();
		raw.personas = [{ ...raw.personas![0], isRevoked: true, name: 'Old' }, { ...raw.personas![0], name: 'New' }];
		expect(normalizeKeyoxideProfile(raw, ACCOUNT, true)?.name).toBe('New');
	});

	it('returns null when every persona is revoked', () => {
		const raw = profile();
		raw.personas = [{ ...raw.personas![0], isRevoked: true }];
		expect(normalizeKeyoxideProfile(raw, ACCOUNT, true)).toBeNull();
	});

	it('labels an unchecked claim with several candidate services by its host, not the first guess', () => {
		const raw = profile({}, 100);
		raw.personas![0].claims!.push({
			uri: 'https://codeberg.org/yarmo',
			status: 100,
			matches: [
				{ about: { id: 'forem', name: 'Forem' }, profile: { display: 'yarmo@codeberg.org' } },
				{ about: { id: 'forgejo', name: 'Forgejo' }, profile: { display: 'yarmo@codeberg.org' } }
			]
		});
		const claim = normalizeKeyoxideProfile(raw, ACCOUNT, false)!.claims.at(-1)!;
		expect([claim.serviceName, claim.display, claim.verified]).toEqual(['codeberg.org', 'https://codeberg.org/yarmo', false]);
	});
});

describe('contactClaims', () => {
	it('keeps Matrix and XMPP addresses only', () => {
		const id = normalizeKeyoxideProfile(profile(), ACCOUNT, true)!;
		expect(contactClaims(id).map((c) => c.display)).toEqual(['@yarmo:matrix.org']);
	});
});
