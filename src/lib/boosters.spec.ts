/**
 * One facepile per post.
 *
 * The stream keeps one card per post when several people boost it; this keeps the
 * people. The rules that matter and that a rendering test could not state:
 * the pile is keyed by the post's `uri` (never the boost wrapper's own uri, and
 * never a server-local id), a later page or stream update adds to the same pile
 * instead of replacing it, one person is one face even across servers, and the
 * one `reblogged_by` request per post is not repeated for a remount or a
 * scroll-back.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Entity } from 'megalodon';

const { rebloggedBy } = vi.hoisted(() => ({ rebloggedBy: vi.fn() }));
vi.mock('$lib/api', () => ({ getStatusRebloggedBy: rebloggedBy }));

import {
	BOOSTER_FACES,
	boosterKey,
	boostersAsked,
	boostersFor,
	clearBoosterPiles,
	collectBoosters,
	fillBoosters
} from './boosters';

function person(id: string, url = `https://a.example/@${id}`): Entity.Account {
	return {
		id,
		url,
		acct: `${id}@a.example`,
		username: id,
		display_name: id,
		avatar: ''
	} as Entity.Account;
}

function post(id: string): Entity.Status {
	return {
		id,
		uri: `https://a.example/statuses/${id}`,
		reblog: null,
		account: person(`author${id}`)
	} as unknown as Entity.Status;
}

/** A boost of `original` by `booster`; every wrapper gets its own uri, as a server does. */
function boost(id: string, original: Entity.Status, booster = person(`booster${id}`)): Entity.Status {
	return {
		id,
		uri: `https://a.example/users/${booster.username}/statuses/${id}/activity`,
		reblog: original,
		account: booster
	} as unknown as Entity.Status;
}

describe('booster piles', () => {
	beforeEach(() => {
		clearBoosterPiles();
		rebloggedBy.mockReset();
	});

	it('collects every booster of one post in one pile', () => {
		const original = post('p1');
		collectBoosters([boost('b3', original), boost('b2', original), boost('b1', original)]);

		expect(boostersFor(original.uri).map((a) => a.id)).toEqual(['boosterb3', 'boosterb2', 'boosterb1']);
	});

	it('keys by the post, not by the boost wrapper that carried the booster', () => {
		const original = post('p1');
		const wrapped = boost('b1', original);

		collectBoosters([wrapped]);

		expect(boostersFor(original.uri)).toHaveLength(1);
		// The wrapper's own uri is a different ActivityPub object; a pile there
		// would be one pile per booster, which is what the dedupe collapsed.
		expect(boostersFor(wrapped.uri)).toEqual([]);
		expect(boosterKey(wrapped)).toBe(original.uri);
	});

	it('adds a later page to the same pile instead of starting over', () => {
		const original = post('p1');
		collectBoosters([boost('b2', original), boost('b1', original)]);
		collectBoosters([boost('b5', original), boost('b4', original)]);

		expect(boostersFor(original.uri)).toHaveLength(4);
	});

	it('is idempotent, so a re-run over the same page adds no faces', () => {
		const original = post('p1');
		const page = [boost('b2', original), boost('b1', original)];
		collectBoosters(page);
		collectBoosters(page);
		collectBoosters(page);

		expect(boostersFor(original.uri)).toHaveLength(2);
	});

	it('counts one person once, even when two servers name them differently', () => {
		const original = post('p1');
		// Same human, same account url, two server-local ids.
		const fromHome = { ...person('11', 'https://a.example/@syd'), acct: 'syd@a.example' };
		const fromRemote = { ...person('900', 'https://a.example/@syd'), acct: 'syd' };

		collectBoosters([boost('b1', original, fromHome), boost('b2', original, fromRemote)]);

		expect(boostersFor(original.uri)).toHaveLength(1);
	});

	it('ignores a post nobody shared', () => {
		const original = post('p1');
		collectBoosters([original]);

		expect(boostersFor(original.uri)).toEqual([]);
		expect(boostersAsked(original.uri)).toBe(false);
	});

	it('keeps more faces than it shows, so the card can say +N', () => {
		const original = post('p1');
		collectBoosters(
			Array.from({ length: BOOSTER_FACES + 3 }, (_, i) => boost(`b${i}`, original))
		);

		expect(BOOSTER_FACES).toBe(5);
		expect(boostersFor(original.uri)).toHaveLength(8);
	});

	describe('the one request per post', () => {
		it('merges the server list into the pile the feed already gave', async () => {
			const original = post('p1');
			collectBoosters([boost('b1', original)]);
			rebloggedBy.mockResolvedValue([person('x'), person('y')]);

			await fillBoosters(boost('b2', original));

			expect(rebloggedBy).toHaveBeenCalledWith('p1');
			expect(boostersFor(original.uri).map((a) => a.id)).toEqual(['boosterb1', 'x', 'y']);
		});

		it('asks once, so a remount or a scroll-back cannot refetch', async () => {
			const original = post('p1');
			rebloggedBy.mockResolvedValue([person('x')]);

			await fillBoosters(boost('b1', original));
			await fillBoosters(boost('b2', original));
			await fillBoosters(original);

			expect(rebloggedBy).toHaveBeenCalledTimes(1);
			expect(boostersAsked(original.uri)).toBe(true);
		});

		it('does not ask again after an empty answer (empty is not a count)', async () => {
			const original = post('p1');
			rebloggedBy.mockResolvedValue([]);

			await fillBoosters(boost('b1', original));
			await fillBoosters(boost('b2', original));

			expect(rebloggedBy).toHaveBeenCalledTimes(1);
			expect(boostersFor(original.uri)).toEqual([]);
		});

		it('asks about the original status id, never the boost wrapper id', async () => {
			const original = post('p1');
			rebloggedBy.mockResolvedValue([]);

			await fillBoosters(boost('wrapper-9', original));

			expect(rebloggedBy).toHaveBeenCalledWith('p1');
		});
	});

	it('drops the session cache on logout or an account switch', () => {
		const original = post('p1');
		collectBoosters([boost('b1', original)]);
		clearBoosterPiles();

		expect(boostersFor(original.uri)).toEqual([]);
	});
});
