import { describe, expect, it } from 'vitest';
import { reconcileReaction, type ReactionGesture, type ReactionResponse } from './reactions';

/**
 * The two fields the helper reads, named the way the server names them, so each
 * case reads like the payload Mastodon actually returns.
 */
function favouriteResponse(favourited: boolean, favourites_count?: unknown): ReactionResponse {
	return favourites_count === undefined
		? { active: favourited }
		: { active: favourited, count: favourites_count };
}

describe('reconcileReaction', () => {
	// The bug as observed: 15 favourites, user un-favourites, Mastodon ≥ 4.4
	// answers for a federated (non-local) author with the PRE-change count.
	describe('un-favourite (gesture removes one, optimistic 15 → 14)', () => {
		it('keeps the decremented count when the response is the stale pre-change 15', () => {
			const out = reconcileReaction(
				{ active: false, count: 14 },
				'remove',
				favouriteResponse(false, 15)
			);
			expect(out).toEqual({ active: false, count: 14 });
		});

		it('adopts a response that agrees, 14', () => {
			const out = reconcileReaction(
				{ active: false, count: 14 },
				'remove',
				favouriteResponse(false, 14)
			);
			expect(out).toEqual({ active: false, count: 14 });
		});

		it('adopts a response that went further the same way, 13', () => {
			const out = reconcileReaction(
				{ active: false, count: 14 },
				'remove',
				favouriteResponse(false, 13)
			);
			expect(out).toEqual({ active: false, count: 13 });
		});

		it('keeps the gesture count when the response has no count at all', () => {
			const out = reconcileReaction({ active: false, count: 14 }, 'remove', favouriteResponse(false));
			expect(out).toEqual({ active: false, count: 14 });
		});
	});

	// Mirrored rule (the ticket asks for boost to get the same treatment: the
	// same serializer window applies to `reblogs_controller.rb`).
	describe('favourite / boost (gesture adds one, optimistic 14 → 15)', () => {
		it('keeps the incremented count when the response is the stale pre-change 14', () => {
			const out = reconcileReaction(
				{ active: true, count: 15 },
				'add',
				favouriteResponse(true, 14)
			);
			expect(out).toEqual({ active: true, count: 15 });
		});

		it('adopts a response that agrees, 15', () => {
			const out = reconcileReaction(
				{ active: true, count: 15 },
				'add',
				favouriteResponse(true, 15)
			);
			expect(out).toEqual({ active: true, count: 15 });
		});

		it('adopts a response that went further the same way, 16', () => {
			const out = reconcileReaction(
				{ active: true, count: 15 },
				'add',
				favouriteResponse(true, 16)
			);
			expect(out).toEqual({ active: true, count: 16 });
		});

		it('keeps the gesture count when the response has no count at all', () => {
			const out = reconcileReaction({ active: true, count: 15 }, 'add', favouriteResponse(true));
			expect(out).toEqual({ active: true, count: 15 });
		});
	});

	describe('never NaN', () => {
		const garbage: unknown[] = [undefined, null, NaN, Infinity, '', 'fifteen', {}, []];

		for (const gesture of ['add', 'remove'] as ReactionGesture[]) {
			it(`keeps the gesture count for a non-numeric count (${gesture})`, () => {
				for (const value of garbage) {
					const out = reconcileReaction(
						{ active: gesture === 'add', count: 14 },
						gesture,
						{ active: gesture === 'add', count: value }
					);
					expect(out.count).toBe(14);
				}
			});
		}

		it('does not leak NaN out of a NaN optimistic count', () => {
			const out = reconcileReaction({ active: false, count: Number.NaN }, 'remove', {
				active: false,
				count: 15
			});
			expect(Number.isNaN(out.count)).toBe(false);
			expect(out.count).toBe(0);
		});

		it('accepts a count serialized as a numeric string', () => {
			const out = reconcileReaction({ active: true, count: 15 }, 'add', { active: true, count: '16' });
			expect(out).toEqual({ active: true, count: 16 });
		});
	});

	describe('the sentiment flag', () => {
		it('takes the response flag when present', () => {
			const out = reconcileReaction({ active: true, count: 15 }, 'add', {
				active: false,
				count: 15
			});
			expect(out.active).toBe(false);
		});

		it('keeps the gesture flag when the response omits it', () => {
			const out = reconcileReaction({ active: false, count: 14 }, 'remove', { count: 15 });
			expect(out.active).toBe(false);
		});

		it('survives a null response', () => {
			expect(reconcileReaction({ active: false, count: 14 }, 'remove', null)).toEqual({
				active: false,
				count: 14
			});
		});
	});
});
