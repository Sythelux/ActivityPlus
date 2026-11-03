/**
 * Mobilizon's search answer.
 *
 * The search path shipped broken because it parsed the LISTING's field:
 * `searchEvents(term)` answers under `searchEvents`, `events(page)` answers
 * under `events`, and the search parser read `data.events`, threw, and the bare
 * `catch` above it turned the throw into "no events found". Every Mobilizon
 * search silently returned nothing.
 *
 * These feed a realistic GraphQL payload through the real `graphql()` transport
 * (a stubbed `fetch`), so the query text and the response parser are asserted
 * against each other. `search.spec.ts` injects a backend instead, which is why
 * it could not see this.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mobilizonProvider } from './mobilizon';

/** The backend's own search, narrowed once so the tests read as plain calls. */
const searchPublicEvents = mobilizonProvider.searchPublicEvents;
if (!searchPublicEvents) throw new Error('the Mobilizon backend must implement searchPublicEvents');

/** One event element exactly as Mobilizon's schema answers it. */
function element(uuid: string, title: string, picture: string | null = null) {
	return {
		uuid,
		title,
		beginsOn: '2026-11-12T18:00:00Z',
		endsOn: null,
		url: `https://events.example/events/${uuid}`,
		picture: picture ? { url: picture } : null
	};
}

function stubFetch(body: unknown): ReturnType<typeof vi.fn> {
	const fetchMock = vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), {
		status: 200,
		headers: { 'Content-Type': 'application/json' }
	})));
	vi.stubGlobal('fetch', fetchMock);
	return fetchMock;
}

/** The GraphQL request body the provider sent. */
function requestBody(fetchMock: ReturnType<typeof vi.fn>): { query: string; variables: Record<string, unknown> } {
	const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
	return JSON.parse(String(init?.body));
}

afterEach(() => vi.unstubAllGlobals());

describe('mobilizon searchPublicEvents', () => {
	it('maps a searchEvents answer into event tiles', async () => {
		const fetchMock = stubFetch({
			data: {
				searchEvents: {
					total: 2,
					elements: [
						element('u1', 'Climate march', 'https://events.example/media/u1.jpg'),
						element('u2', 'Climate film night')
					]
				}
			}
		});

		const page = await searchPublicEvents('events.example', 'climate', 1, 12);

		// The query must select the field the parser reads.
		expect(requestBody(fetchMock).query).toContain('searchEvents(term: $term');
		expect(page.total).toBe(2);
		expect(page.events.map((event) => event.title)).toEqual(['Climate march', 'Climate film night']);
		expect(page.events[0]).toEqual({
			uuid: 'u1',
			uri: 'https://events.example/events/u1',
			software: 'mobilizon',
			title: 'Climate march',
			beginsOn: '2026-11-12T18:00:00Z',
			endsOn: null,
			image: 'https://events.example/media/u1.jpg'
		});
		expect(page.events[1]!.image).toBeNull();
	});

	it('rejects an answer that carries no searchEvents list instead of reporting no results', async () => {
		// The listing's shape: exactly what the broken parser used to read.
		stubFetch({ data: { events: { total: 1, elements: [element('u1', 'Climate march')] } } });

		await expect(
			searchPublicEvents('events.example', 'climate', 1, 12)
		).rejects.toThrow(/searchEvents/);
	});

	it('rejects a GraphQL error instead of reporting no results', async () => {
		stubFetch({ errors: [{ message: 'Internal server error' }] });

		await expect(
			searchPublicEvents('events.example', 'climate', 1, 12)
		).rejects.toThrow(/Internal server error/);
	});

	it('rejects a refused request instead of reporting no results', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(() => Promise.resolve(new Response('nope', { status: 500 })))
		);

		await expect(
			searchPublicEvents('events.example', 'climate', 1, 12)
		).rejects.toThrow(/500/);
	});
});
