/**
 * Event-provider facade. Mirrors the adapter pattern
 * already in `$lib/api/detect.ts` (Mastodon-family differences behind
 * `getAdminSNS()`): one `EventProviderBackend` per event-server software,
 * dispatched through `getEventProviderBackend()` in `./index`, so callers
 * (Settings, the "Groups' events" tab, the `/events/[host]/[uuid]` route)
 * never branch on software themselves.
 *
 * Only `mobilizon.ts` is implemented. Mobilizon exposes a public, unauthenticated,
 * CORS-open GraphQL API (`POST /api`, verified live against `mobilize.berlin`
 * 2026-10-08: `event(uuid)` and `events(page, limit)` both work with no auth
 * and `Access-Control-Allow-Origin: *`), a much better foundation than
 * scanning the home timeline: it lists an instance's public events directly,
 * no following required. `gancio.ts` is a stub: no public listing API has
 * been tested for Gancio yet (see that file's docstring).
 */
import type { FediEvent, EventSoftware } from '../events';

/** One row of an instance's public event listing: enough for a tile, not a full detail page. */
export interface PublicEventSummary {
	uuid: string;
	uri: string;
	software: EventSoftware;
	title: string;
	beginsOn: string | null;
	endsOn: string | null;
	image: string | null;
}

export interface PublicEventPage {
	events: PublicEventSummary[];
	total: number;
}

export interface EventProviderBackend {
	readonly software: EventSoftware;

	/** List `domain`'s public upcoming events, paginated. Never throws: a failure is an empty page. */
	listPublicEvents(
		domain: string,
		page: number,
		limit: number,
		signal?: AbortSignal
	): Promise<PublicEventPage>;

	/**
	 * Search `domain`'s public events by term, when the software has a search
	 * query. Absent means the caller filters the listing instead, and says so
	 * (a bounded filter is not the same thing as a search). A provider that
	 * answers with an error, or with a payload this backend cannot read,
	 * rejects: a failed provider must not read as "nothing found".
	 * `signal` cancels a superseded search at the gate.
	 */
	searchPublicEvents?(
		domain: string,
		term: string,
		page: number,
		limit: number,
		signal?: AbortSignal
	): Promise<PublicEventPage>;

	/** Fetch one public event by its instance-local id (Mobilizon: the `uuid`). `null` when not found/not supported. */
	getPublicEvent(domain: string, id: string): Promise<FediEvent | null>;
}
