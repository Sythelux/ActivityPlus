import { describe, expect, it } from 'vitest';
import { actorsInWindow, railFor, railMembers, type RailRow } from './rail';

const members = new Set(['ann', 'bob']);
const r = (over: Partial<RailRow>): RailRow => ({
	kind: 'original',
	actorId: 'ann',
	replyToActorId: null,
	...over
});

describe('railFor', () => {
	it('gives a reply to a list member the reply rail', () => {
		expect(railFor(r({ kind: 'reply', actorId: 'ann', replyToActorId: 'bob' }), members)).toBe('reply');
	});
	it('gives a boost the boost rail', () => {
		expect(railFor(r({ kind: 'boost' }), members)).toBe('boost');
	});
	it('is a reply first when a row is both', () => {
		expect(railFor(r({ kind: 'boost', actorId: 'ann', replyToActorId: 'bob' }), members)).toBe('reply');
	});
	it('gives a plain post no rail', () => {
		expect(railFor(r({}), members)).toBeNull();
	});
	it('gives a reply that leaves the list no rail', () => {
		expect(railFor(r({ kind: 'reply', replyToActorId: 'stranger' }), members)).toBeNull();
	});
	it('falls back to the boost rail when a boost replies outside the list', () => {
		expect(railFor(r({ kind: 'boost', replyToActorId: 'stranger' }), members)).toBe('boost');
	});
	it('ignores a reply to yourself', () => {
		expect(railFor(r({ kind: 'reply', actorId: 'ann', replyToActorId: 'ann' }), members)).toBeNull();
	});
});

describe('actorsInWindow', () => {
	it('collects distinct actors', () => {
		expect([...actorsInWindow([{ actorId: 'a' }, { actorId: 'b' }, { actorId: 'a' }])].sort()).toEqual(['a', 'b']);
	});
});

describe('railMembers', () => {
	it('adds the viewer to the scope people', () => {
		const set = railMembers(['a', 'b'], 'me');
		expect([...set].sort()).toEqual(['a', 'b', 'me']);
	});
	it('works without a viewer', () => {
		expect([...railMembers(['a'], null)]).toEqual(['a']);
	});
	it('marks a reply to the viewer from a list member', () => {
		const row = { kind: 'reply' as const, actorId: 'a', replyToActorId: 'me' };
		expect(railFor(row, railMembers(['a'], 'me'))).toBe('reply');
	});
});
