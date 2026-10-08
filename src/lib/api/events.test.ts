// Manual harness (vitest not yet wired per AGENTS.md). Exported for future runner.
import type { Entity } from 'megalodon';
import {
	isMobilizon,
	isMobilizonCached,
	detectEventStatus,
	dedupeEventStatuses,
	eventFromStatus,
	enrichEvent
} from './events';

function assert(condition: boolean, message: string): void {
	if (!condition) throw new Error(message);
}

function status(overrides: Partial<Entity.Status> = {}): Entity.Status {
	return {
		id: '1',
		uri: 'https://mobilizon.fr/events/dd5ee54f-0000-0000-0000-000000000000',
		content: '<p>Title text</p><p>26 mai 2024, 17:00:00 CEST - 19 Allée De Fontenay, Lyon</p>',
		created_at: '2024-05-20T10:00:00.000Z',
		visibility: 'public',
		reblog: null,
		account: { id: 'acc1', username: 'framasoft', display_name: 'Framasoft' },
		media_attachments: [],
		...overrides
	} as unknown as Entity.Status;
}

export async function testEventsMobilizonDetection(): Promise<void> {
	if (typeof localStorage !== 'undefined') localStorage.clear();
	const origFetch = globalThis.fetch;
	try {
		(globalThis as unknown as Record<string, unknown>).fetch = async (input: string | URL) => {
			const url = String(input);
			if (url.endsWith('/api/v2/instance')) {
				return { ok: true, json: async () => ({ software: { name: 'mobilizon' } }) } as Response;
			}
			return { ok: false, json: async () => ({}) } as Response;
		};
		const result = await isMobilizon('https://mobilizon.example');
		if (result !== true) throw new Error(`expected mobilizon true, got ${result}`);
		if (isMobilizonCached('https://mobilizon.example') !== true) throw new Error('mobilizon cache miss');

		// A Mastodon software name resolves to false (and is cached).
		(globalThis as unknown as Record<string, unknown>).fetch = async () =>
			({ ok: true, json: async () => ({ software: { name: 'mastodon' } }) }) as Response;
		if ((await isMobilizon('https://mastodon.example')) !== false) throw new Error('expected mastodon false');

		// Falling back to nodeinfo when the Mastodon API 404s.
		(globalThis as unknown as Record<string, unknown>).fetch = async (input: string | URL) => {
			const url = String(input);
			if (url.endsWith('/.well-known/nodeinfo')) {
				return {
					ok: true,
					json: async () => ({ links: [{ rel: 'http://nodeinfo.diaspora.software/ns/schema/2.0', href: `${url.replace('/.well-known/nodeinfo', '')}/nodeinfo/2.0` }] })
				} as Response;
			}
			if (url.endsWith('/nodeinfo/2.0')) {
				return { ok: true, json: async () => ({ software: { name: 'mobilizon' } }) } as Response;
			}
			return { ok: false, json: async () => ({}) } as Response;
		};
		if ((await isMobilizon('https://nodeinfo.example')) !== true) throw new Error('expected nodeinfo fallback true');
	} finally {
		globalThis.fetch = origFetch as typeof fetch;
		if (typeof localStorage !== 'undefined') localStorage.clear();
	}
}

export function testDetectEventStatus(): void {
	assert(detectEventStatus({ uri: 'https://mobilizon.fr/events/dd5ee54f-abcd' }) === 'mobilizon', 'Mobilizon uri shape');
	assert(detectEventStatus({ uri: 'https://gancio.cisti.org/federation/m/7389' }) === 'gancio', 'Gancio uri shape');
	assert(detectEventStatus({ uri: 'https://mastodon.social/users/x/statuses/1' }) === null, 'a plain status is not an event');
	assert(detectEventStatus({ uri: '' }) === null, 'empty uri is not an event');
}

export function testDedupeEventStatuses(): void {
	const original = status({ id: 'a', reblog: null });
	const boost = status({ id: 'b', reblog: original });
	const unrelated = status({ id: 'c', uri: 'https://mastodon.social/users/x/statuses/9', reblog: null });

	// The group's boost of its own event collapses into the original.
	const deduped = dedupeEventStatuses([original, boost, unrelated]);
	assert(deduped.length === 2, `expected 2 statuses after dedupe, got ${deduped.length}`);
	assert(deduped.some((s) => s.id === 'a'), 'the non-reblog copy must survive');
	assert(!deduped.some((s) => s.id === 'b'), 'the reblog copy must be dropped');
	assert(deduped.some((s) => s.id === 'c'), 'a non-event status must pass through untouched');

	// Order doesn't matter: the reblog can appear first in the feed.
	const reversed = dedupeEventStatuses([boost, original]);
	assert(reversed.length === 1 && reversed[0].id === 'a', 'the non-reblog copy wins regardless of order');
}

export function testEventFromStatus(): void {
	const s = status({
		content: "<p>Émancip'Asso</p><p>26 mai 2024, 17:00:00 CEST - 19 Allée De Fontenay, Lyon</p>",
		media_attachments: [{ preview_url: 'https://example.com/preview.jpg', url: 'https://example.com/full.jpg' }] as unknown as Entity.Status['media_attachments']
	});
	const event = eventFromStatus(s, 'gancio');
	assert(event.enriched === false, 'a status-only event is never marked enriched');
	assert(event.name === "Émancip'Asso", `expected the first <p> as the name, got "${event.name}"`);
	assert(event.description.includes('19 Allée De Fontenay'), 'the second <p> is kept as the raw when/where line');
	assert(event.image === 'https://example.com/preview.jpg', 'the preview image is preferred');
	assert(event.startTime === null, 'a fallback event never guesses a date from localised text');
}

export async function testEnrichEventMobilizon(): Promise<void> {
	const s = status();
	const origFetch = globalThis.fetch;
	try {
		(globalThis as unknown as Record<string, unknown>).fetch = async () =>
			({
				ok: true,
				headers: { get: () => null },
				json: async () => ({
					type: 'Event',
					name: "Émancip'Asso",
					content: '<p>accompagner les associations</p>',
					startTime: '2024-05-26T17:00:00+02:00',
					endTime: '2024-05-26T19:00:00+02:00',
					timezone: 'Europe/Paris',
					location: {
						address: {
							streetAddress: '19 Allée De Fontenay',
							postalCode: '69007',
							addressLocality: 'Lyon',
							addressCountry: 'France'
						},
						latitude: 45.732404,
						longitude: 4.8357
					},
					isOnline: false,
					status: 'CONFIRMED',
					joinMode: 'free',
					participantCount: 0,
					maximumAttendeeCapacity: 1,
					remainingAttendeeCapacity: 1,
					category: 'MEETING',
					commentsEnabled: false,
					attributedTo: { name: 'Framasoft' }
				})
			}) as unknown as Response;
		const event = await enrichEvent(s, 'mobilizon');
		assert(event.enriched === true, 'a 200 Event response must be marked enriched');
		assert(event.name === "Émancip'Asso", 'name comes from the AP object');
		assert(event.startTime === '2024-05-26T17:00:00+02:00', 'startTime is passed through verbatim');
		assert(event.location?.address === '19 Allée De Fontenay, 69007, Lyon, France', `unexpected address: ${event.location?.address}`);
		assert(event.joinMode === 'free', 'joinMode is lowercased and accepted');
		assert(event.hostName === 'Framasoft', 'host name comes from attributedTo');
	} finally {
		globalThis.fetch = origFetch as typeof fetch;
	}
}

export async function testEnrichEventFallsBackOnNoCors(): Promise<void> {
	const s = status({ uri: 'https://gancio.cisti.org/federation/m/7389' });
	const origFetch = globalThis.fetch;
	try {
		(globalThis as unknown as Record<string, unknown>).fetch = async () => {
			throw new TypeError('Failed to fetch');
		};
		const event = await enrichEvent(s, 'gancio');
		assert(event.enriched === false, 'a network failure (no CORS) must fall back, never throw');
	} finally {
		globalThis.fetch = origFetch as typeof fetch;
	}
}
