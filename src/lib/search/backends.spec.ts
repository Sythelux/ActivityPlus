/**
 * The backend seam the executor is handed.
 *
 * `execute.spec.ts` asserts the dispatch with fake backends; this asserts that
 * the REAL backends hand the request rules on: a superseded run's signal
 * reaches every provider that can honour it, and a resolved handle that
 * is not a Group actor is reported as such rather than shown as a group.
 * The providers themselves are mocked, so nothing here touches the network.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Entity } from 'megalodon';

const mocks = vi.hoisted(() => ({
	searchFediverse: vi.fn(),
	searchPlaces: vi.fn(),
	searchProviderEvents: vi.fn(),
	discoverGroups: vi.fn(),
	resolveGroupAcct: vi.fn(),
	probeGroupCandidates: vi.fn(),
	accountToGroupSuggestion: vi.fn((account: Entity.Account) => ({
		acct: account.acct,
		name: account.username,
		avatar: ''
	}))
}));

vi.mock('$lib/api/search', () => ({ searchFediverse: mocks.searchFediverse }));
vi.mock('$lib/api/places', () => ({ searchPlaces: mocks.searchPlaces }));
vi.mock('$lib/api/eventProviders', () => ({ searchProviderEvents: mocks.searchProviderEvents }));
vi.mock('$lib/api/groups', () => ({
	discoverGroups: mocks.discoverGroups,
	resolveGroupAcct: mocks.resolveGroupAcct,
	probeGroupCandidates: mocks.probeGroupCandidates,
	accountToGroupSuggestion: mocks.accountToGroupSuggestion
}));

import { serverBackends } from './backends';

function account(overrides: Partial<Entity.Account> = {}): Entity.Account {
	return {
		id: 'a1',
		username: 'gamedev',
		acct: 'gamedev@pawb.social',
		display_name: 'Game Dev',
		avatar: '',
		header: '',
		followers_count: 3,
		statuses_count: 4,
		...overrides
	} as Entity.Account;
}

beforeEach(() => {
	vi.clearAllMocks();
	mocks.searchFediverse.mockResolvedValue({ accounts: [], statuses: [], hashtags: [] });
	mocks.searchPlaces.mockResolvedValue([]);
	mocks.searchProviderEvents.mockResolvedValue([]);
});

describe('serverBackends cancellation', () => {
	it('hands the run signal to the fediverse search', async () => {
		const controller = new AbortController();
		const backends = serverBackends({ signal: controller.signal });

		await backends.fediverse('cats', ['person', 'post', 'tag'], 6);

		expect(mocks.searchFediverse).toHaveBeenCalledWith(
			'cats',
			expect.objectContaining({ signal: controller.signal })
		);
	});

	it('hands the run signal to the event providers', async () => {
		const controller = new AbortController();
		const backends = serverBackends({
			eventProviders: ['events.example'],
			signal: controller.signal
		});

		await backends.events?.('climate', 6);

		expect(mocks.searchProviderEvents).toHaveBeenCalledWith(
			['events.example'],
			'climate',
			expect.objectContaining({ signal: controller.signal })
		);
	});

	it('hands the run signal to the maps provider', async () => {
		const controller = new AbortController();
		const backends = serverBackends({
			mapsProvider: 'nominatim.example',
			signal: controller.signal
		});

		await backends.places?.('Berlin', 6);

		expect(mocks.searchPlaces).toHaveBeenCalledWith(
			'nominatim.example',
			'Berlin',
			6,
			controller.signal
		);
	});
});

describe('the group backend', () => {
	const handle = 'gamedev@pawb.social';

	function groupBackends() {
		const notices: string[] = [];
		const backends = serverBackends({
			groupProviders: ['pawb.social'],
			onNotice: (tag) => notices.push(tag)
		});
		return { backends, notices };
	}

	it('accepts an account the server already flags as a group without asking twice', async () => {
		mocks.resolveGroupAcct.mockResolvedValue(account({ group: true }));
		const { backends, notices } = groupBackends();

		const hits = await backends.groups?.(handle, 6);

		expect(hits).toHaveLength(1);
		expect(hits?.[0]?.account?.group).toBe(true);
		expect(mocks.probeGroupCandidates).not.toHaveBeenCalled();
		expect(notices).toEqual([]);
	});

	it('reports a person as a person when the actor says it is not a group', async () => {
		// Mastodon leaves `group` null: the flag cannot tell a person from a group.
		mocks.resolveGroupAcct.mockResolvedValue(account({ group: null as unknown as boolean }));
		mocks.probeGroupCandidates.mockResolvedValue({
			found: [],
			confirmedNotGroup: [handle],
			inconclusive: 0
		});
		const { backends, notices } = groupBackends();

		const hits = await backends.groups?.(handle, 6);

		expect(hits).toEqual([]);
		expect(notices).toEqual(['search_note_not_a_group']);
	});

	it('shows the Group actor the WebFinger lookup found', async () => {
		mocks.resolveGroupAcct.mockResolvedValue(account({ group: null as unknown as boolean }));
		const actor = account({ id: 'g1', acct: handle, username: 'gamedev', group: true });
		mocks.probeGroupCandidates.mockResolvedValue({
			found: [actor],
			confirmedNotGroup: [],
			inconclusive: 0
		});
		const { backends } = groupBackends();

		const hits = await backends.groups?.(handle, 6);

		expect(hits).toHaveLength(1);
		expect(hits?.[0]?.account).toBe(actor);
	});

	it('says it could not tell when no actor document was readable', async () => {
		mocks.resolveGroupAcct.mockResolvedValue(account({ group: null as unknown as boolean }));
		mocks.probeGroupCandidates.mockResolvedValue({
			found: [],
			confirmedNotGroup: [],
			inconclusive: 1
		});
		const { backends, notices } = groupBackends();

		const hits = await backends.groups?.(handle, 6);

		expect(hits).toEqual([]);
		expect(notices).toEqual(['search_note_group_unresolved']);
	});
});
