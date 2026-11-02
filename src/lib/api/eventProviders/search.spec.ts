/**
 * Event-provider search choice (issue #82).
 *
 * A provider with a search query is searched through it; one without has its
 * listing filtered and says so. Both paths are asserted through injected
 * backends, so nothing here touches the network.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearEventSearchCache, searchProviderEvents } from './index';
import type { EventProviderBackend, PublicEventPage, PublicEventSummary } from './types';

function summary(title: string): PublicEventSummary {
	return {
		uuid: title,
		uri: `https://events.example/events/${title}`,
		software: 'mobilizon',
		title,
		beginsOn: '2026-11-12T18:00:00Z',
		endsOn: null,
		image: null
	};
}

function page(titles: string[]): PublicEventPage {
	return { events: titles.map(summary), total: titles.length };
}

function backend(overrides: Partial<EventProviderBackend> = {}): EventProviderBackend {
	return {
		software: 'mobilizon',
		listPublicEvents: () => Promise.resolve(page(['Climate march', 'Book club'])),
		getPublicEvent: () => Promise.resolve(null),
		...overrides
	};
}

const softwareFor = () => Promise.resolve('mobilizon' as const);

describe('searchProviderEvents', () => {
	beforeEach(() => clearEventSearchCache());

	it('searches through a provider that has a search query', async () => {
		const searchPublicEvents = vi.fn(() => Promise.resolve(page(['Climate march'])));
		const listPublicEvents = vi.fn(() => Promise.resolve(page([])));

		const [result] = await searchProviderEvents(['events.example'], 'climate', {
			backendFor: () => backend({ searchPublicEvents, listPublicEvents }),
			softwareFor
		});

		expect(searchPublicEvents).toHaveBeenCalledWith('events.example', 'climate', 1, 12);
		expect(listPublicEvents).not.toHaveBeenCalled();
		expect(result!.filteredListing).toBe(false);
		expect(result!.events.map((event) => event.title)).toEqual(['Climate march']);
	});

	it('filters the listing of a provider without a search query and says so', async () => {
		const [result] = await searchProviderEvents(['events.example'], 'climate', {
			backendFor: () => backend(),
			softwareFor
		});

		expect(result!.filteredListing).toBe(true);
		expect(result!.events.map((event) => event.title)).toEqual(['Climate march']);
	});

	it('caches one term for a minute instead of re-asking per keystroke', async () => {
		const listPublicEvents = vi.fn(() => Promise.resolve(page(['Climate march'])));
		const options = { backendFor: () => backend({ listPublicEvents }), softwareFor };

		await searchProviderEvents(['events.example'], 'climate', options);
		await searchProviderEvents(['events.example'], 'climate', options);

		expect(listPublicEvents).toHaveBeenCalledTimes(1);
	});

	it('reports an unsupported event server instead of a silent empty list', async () => {
		const [result] = await searchProviderEvents(['nope.example'], 'climate', {
			backendFor: () => backend(),
			softwareFor: () => Promise.resolve(null)
		});

		expect(result!.error).toContain('Not a supported event server');
	});

	it('browses the listing when there is no term', async () => {
		const [result] = await searchProviderEvents(['events.example'], '', {
			backendFor: () => backend(),
			softwareFor
		});

		expect(result!.events).toHaveLength(2);
	});
});
