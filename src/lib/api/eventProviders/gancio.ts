/**
 * Gancio backend stub (issue #63 follow-up, facade pattern).
 *
 * Unlike Mobilizon, no public, CORS-open listing/detail API has been tested
 * live for Gancio yet (`docs/research/events-rendering.md` §2 only confirms
 * the single-event ActivityPub object, and that it has **no CORS header**
 * see `eventFromStatus`'s fallback path in `../events.ts`). Implementing this
 * backend for real needs that research pass first; until then it answers
 * honestly empty/`null` rather than guessing at an untested API shape.
 */
import type { EventProviderBackend, PublicEventPage } from './types';

async function listPublicEvents(): Promise<PublicEventPage> {
	return { events: [], total: 0 };
}

async function getPublicEvent(): Promise<null> {
	return null;
}

export const gancioProvider: EventProviderBackend = {
	software: 'gancio',
	listPublicEvents,
	getPublicEvent
};
