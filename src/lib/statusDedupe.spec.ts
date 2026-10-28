import { describe, expect, it } from 'vitest';
import type { Entity } from 'megalodon';
import { dedupeRepeatedStatuses } from './statusDedupe';

function post(id: string, reblog?: Entity.Status): Entity.Status {
	return { id, uri: reblog ? `https://a.example/boosts/${id}` : `https://a.example/statuses/${id}`, reblog: reblog ?? null } as Entity.Status;
}

describe('dedupeRepeatedStatuses', () => {
	const original = post('1');

	it('keeps the newest boost and drops an older boost of the same post', () => {
		const out = dedupeRepeatedStatuses([post('b2', original), post('x'), post('b1', original)]);
		expect(out.map((s) => s.id)).toEqual(['b2', 'x']);
	});

	it('drops the original when a newer boost of it is already shown', () => {
		const out = dedupeRepeatedStatuses([post('b1', original), post('x'), original]);
		expect(out.map((s) => s.id)).toEqual(['b1', 'x']);
	});

	it('leaves distinct posts and their order untouched', () => {
		const list = [post('3'), post('2'), post('1')];
		expect(dedupeRepeatedStatuses(list)).toEqual(list);
	});
});
