/**
 * Mobilizon backend for the event-provider facade.
 *
 * Mobilizon's GraphQL API (`POST https://<domain>/api`) is public and
 * unauthenticated for public events, and CORS-open (`Access-Control-Allow-Origin: *`,
 * verified live against `mobilize.berlin` 2026-10-08, same as the ActivityPub
 * object fetch `enrichEvent` already uses in `../events.ts`). Field names and
 * shapes below were confirmed against that instance's live schema
 * (`__type` introspection) and a real event, not guessed from Mobilizon's docs.
 */
import { gateFetch, noteBudgetHeaders } from '../http';
import type { FediEvent, EventStatusKind, EventJoinMode } from '../events';
import type { EventProviderBackend, PublicEventPage, PublicEventSummary } from './types';

interface GraphQLResponse<T> {
	data?: T;
	errors?: Array<{ message: string }>;
}

async function graphql<T>(
	domain: string,
	query: string,
	variables?: Record<string, unknown>,
	signal?: AbortSignal
): Promise<T> {
	const res = await gateFetch(`https://${domain}/api`, {
		method: 'POST',
		priority: 'view',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		body: JSON.stringify({ query, variables }),
		signal
	});
	noteBudgetHeaders(res, domain);
	if (!res.ok) throw new Error(`Mobilizon API ${domain} responded ${res.status}`);
	const json = (await res.json()) as GraphQLResponse<T>;
	if (json.errors?.length) throw new Error(json.errors[0]!.message);
	if (!json.data) throw new Error('Mobilizon API returned no data');
	return json.data;
}

/** One row of a Mobilizon event list; both queries answer with the same shape. */
interface EventElement {
	uuid: string;
	title: string;
	beginsOn: string | null;
	endsOn: string | null;
	url: string;
	picture: { url?: string | null } | null;
}

/** The `events(page, limit)` answer: a single `events` field. */
interface ListEventsResult {
	events: {
		total: number;
		elements: EventElement[];
	};
}

/**
 * The `searchEvents(term, page, limit)` answer. Deliberately NOT
 * `ListEventsResult`: that query answers under `searchEvents`, so reading
 * `data.events` here parsed `undefined` and threw.
 */
interface SearchEventsResult {
	searchEvents: {
		total: number;
		elements: EventElement[];
	};
}

const LIST_QUERY = `
	query ListPublicEvents($page: Int, $limit: Int) {
		events(page: $page, limit: $limit) {
			total
			elements { uuid title beginsOn endsOn url picture { url } }
		}
	}
`;

function mapSummary(e: EventElement): PublicEventSummary {
	return {
		uuid: e.uuid,
		uri: e.url,
		software: 'mobilizon' as const,
		title: e.title,
		beginsOn: e.beginsOn,
		endsOn: e.endsOn,
		image: e.picture?.url ?? null
	};
}

async function listPublicEvents(
	domain: string,
	page: number,
	limit: number,
	signal?: AbortSignal
): Promise<PublicEventPage> {
	try {
		const data = await graphql<ListEventsResult>(domain, LIST_QUERY, { page, limit }, signal);
		return { events: data.events.elements.map(mapSummary), total: data.events.total };
	} catch {
		return { events: [], total: 0 };
	}
}

const SEARCH_QUERY = `
	query SearchPublicEvents($term: String!, $page: Int, $limit: Int) {
		searchEvents(term: $term, page: $page, limit: $limit) {
			total
			elements { uuid title beginsOn endsOn url picture { url } }
		}
	}
`;

/**
 * Search `domain`'s public events.
 *
 * Unlike the listing, this does NOT swallow a failure: the previous version
 * caught the parse error its own field mismatch produced and answered "no
 * events", which is how a broken query shipped as a working search. A
 * GraphQL error or a payload without `searchEvents` is a provider failure and
 * is thrown as one, so the caller reports a failed event search rather than an
 * empty one.
 */
async function searchPublicEvents(
	domain: string,
	term: string,
	page: number,
	limit: number,
	signal?: AbortSignal
): Promise<PublicEventPage> {
	const data = await graphql<SearchEventsResult>(domain, SEARCH_QUERY, { term, page, limit }, signal);
	if (!data.searchEvents?.elements) {
		throw new Error(`Mobilizon ${domain} answered a search without a searchEvents list`);
	}
	return { events: data.searchEvents.elements.map(mapSummary), total: data.searchEvents.total };
}

interface GetEventResult {
	event: {
		uuid: string;
		title: string;
		description: string | null;
		beginsOn: string | null;
		endsOn: string | null;
		status: string | null;
		joinOptions: string | null;
		externalParticipationUrl: string | null;
		onlineAddress: string | null;
		category: string | null;
		url: string;
		picture: { url?: string | null } | null;
		options: {
			isOnline: boolean | null;
			maximumAttendeeCapacity: number | null;
			remainingAttendeeCapacity: number | null;
			timezone: string | null;
			commentModeration: string | null;
		} | null;
		physicalAddress: {
			description: string | null;
			street: string | null;
			locality: string | null;
			postalCode: string | null;
			country: string | null;
			geom: string | null;
		} | null;
		organizerActor: { name: string | null; preferredUsername: string | null } | null;
		attributedTo: { name: string | null; preferredUsername: string | null } | null;
		participantStats: { going: number | null } | null;
	} | null;
}

const GET_EVENT_QUERY = `
	query GetPublicEvent($uuid: UUID!) {
		event(uuid: $uuid) {
			uuid title description beginsOn endsOn status joinOptions
			externalParticipationUrl onlineAddress category url
			picture { url }
			options { isOnline maximumAttendeeCapacity remainingAttendeeCapacity timezone commentModeration }
			physicalAddress { description street locality postalCode country geom }
			organizerActor { name preferredUsername }
			attributedTo { name preferredUsername }
			participantStats { going }
		}
	}
`;

const JOIN_OPTIONS_MAP: Record<string, EventJoinMode> = {
	FREE: 'free',
	RESTRICTED: 'restricted',
	INVITE: 'invite',
	EXTERNAL: 'external'
};

/** `"longitude;latitude"`, confirmed live, not the `lat;lon` order the ActivityPub `Event.location` uses. */
function parseGeom(geom: string | null): { latitude: number; longitude: number } | null {
	if (!geom) return null;
	const [lonStr, latStr] = geom.split(';');
	const longitude = Number(lonStr);
	const latitude = Number(latStr);
	return Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : null;
}

/** `url` is already fully-qualified from the GraphQL response; no `domain` param needed. */
function mapGetEventResult(data: GetEventResult): FediEvent | null {
	const e = data.event;
	if (!e) return null;
	const geo = parseGeom(e.physicalAddress?.geom ?? null);
	const address = e.physicalAddress;
	return {
		uri: e.url,
		software: 'mobilizon',
		enriched: true,
		name: e.title,
		description: e.description ?? '',
		image: e.picture?.url ?? null,
		startTime: e.beginsOn,
		endTime: e.endsOn,
		timezone: e.options?.timezone ?? null,
		location: address
			? {
					name: null,
					address:
						address.description ??
						([address.street, address.postalCode, address.locality, address.country].filter(Boolean).join(', ') || null),
					latitude: geo?.latitude ?? null,
					longitude: geo?.longitude ?? null
				}
			: null,
		isOnline: Boolean(e.options?.isOnline),
		status: (e.status as EventStatusKind | null) ?? null,
		joinMode: e.joinOptions ? (JOIN_OPTIONS_MAP[e.joinOptions] ?? null) : null,
		externalParticipationUrl: e.externalParticipationUrl ?? null,
		participantCount: e.participantStats?.going ?? null,
		maximumAttendeeCapacity: e.options?.maximumAttendeeCapacity ?? null,
		remainingAttendeeCapacity: e.options?.remainingAttendeeCapacity ?? null,
		category: e.category ?? null,
		// Mobilizon has no plain "comments enabled" boolean; CLOSED moderation reads as disabled, everything else as open.
		commentsEnabled: e.options?.commentModeration !== 'CLOSED',
		hostName: e.attributedTo?.name ?? e.organizerActor?.name ?? null
	};
}

async function getPublicEvent(domain: string, uuid: string): Promise<FediEvent | null> {
	try {
		const data = await graphql<GetEventResult>(domain, GET_EVENT_QUERY, { uuid });
		return mapGetEventResult(data);
	} catch {
		return null;
	}
}

export const mobilizonProvider: EventProviderBackend = {
	software: 'mobilizon',
	listPublicEvents,
	searchPublicEvents,
	getPublicEvent
};
