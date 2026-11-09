/**
 * Tag counts, repaired where the payload enters.
 *
 * Mastodon serialises `Tag.history[].uses`/`accounts` as strings while
 * megalodon's `Entity.Tag` declares numbers, so `getTrendingTags` and
 * `getTagDetail` must hand every caller real numbers. This spec pins that to
 * the boundary: it drives the two functions with a wire-shaped tag and asserts
 * the arithmetic works downstream, so moving the coercion back into a page
 * (the bug) fails here instead of quietly printing "0 uses" again.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { tagHistoryTotal } from '$lib/tagUsage';
import { getTagDetail, getTrendingTags } from './discovery';

const { client, appCall } = vi.hoisted(() => {
	const client = {
		getInstanceTrends: vi.fn(),
		getTag: vi.fn()
	};
	return {
		client,
		appCall: vi.fn((fn: (stub: typeof client) => Promise<unknown>) => fn(client))
	};
});

vi.mock('./index', () => ({
	appCall,
	getPublicTimeline: vi.fn(),
	getLocalTimeline: vi.fn(),
	getFollowing: vi.fn()
}));

/** #uspol as the server sends it: seven days, counts as strings, 143 uses. */
const WIRE_HISTORY = [
	{ day: '1762819200', uses: '9', accounts: '8' },
	{ day: '1762732800', uses: '4', accounts: '3' },
	{ day: '1762646400', uses: '7', accounts: '6' },
	{ day: '1762560000', uses: '5', accounts: '4' },
	{ day: '1762473600', uses: '22', accounts: '18' },
	{ day: '1762387200', uses: '84', accounts: '61' },
	{ day: '1762300800', uses: '12', accounts: '10' }
];

const wireTag = (history: unknown[] = WIRE_HISTORY) => ({
	name: 'uspol',
	url: 'https://example.social/tags/uspol',
	history
});

beforeEach(() => {
	client.getInstanceTrends.mockReset();
	client.getTag.mockReset();
	appCall.mockClear();
});

describe('getTrendingTags', () => {
	it('coerces string history counts before returning', async () => {
		client.getInstanceTrends.mockResolvedValue({ data: [wireTag()] });

		const [tag] = await getTrendingTags(20);

		expect(tag.history.map((day) => day.uses)).toEqual([9, 4, 7, 5, 22, 84, 12]);
		expect(tagHistoryTotal(tag)).toBe(143);
	});

	it('keeps an empty history empty, so "no usage" stays distinguishable', async () => {
		client.getInstanceTrends.mockResolvedValue({ data: [wireTag([])] });

		const [tag] = await getTrendingTags(20);

		expect(tag.history).toEqual([]);
		expect(tagHistoryTotal(tag)).toBeNull();
	});

	it('returns an empty list rather than throwing when the server has none', async () => {
		client.getInstanceTrends.mockResolvedValue({ data: null });
		await expect(getTrendingTags(20)).resolves.toEqual([]);
	});
});

describe('getTagDetail', () => {
	it('coerces the detail header’s counts too', async () => {
		client.getTag.mockResolvedValue({ data: wireTag() });

		const tag = await getTagDetail('#uspol');

		expect(client.getTag).toHaveBeenCalledWith('uspol');
		expect(tag && tagHistoryTotal(tag)).toBe(143);
	});

	it('passes a null detail through as null', async () => {
		client.getTag.mockResolvedValue({ data: null });
		await expect(getTagDetail('quiet')).resolves.toBeNull();
	});
});
