/**
 * Events (Mobilizon/Gancio) helpers.
 *
 * Mobilizon is not a Mastodon-API server, so it is deliberately kept OUT of
 * `detect.ts`, the `SNSType` union and megalodon's `generator()`: that path
 * throws `Unknown SNS` for anything outside its known list. Instead the
 * instance's software is probed directly and cached per origin, like
 * `detectedSNS` in `detect.ts`.
 *
 * Mobilizon may 404 the Mastodon `/api/v2/instance`, so the probe falls back to
 * the `.well-known/nodeinfo` document (the same signal megalodon's detector
 * uses, minus the missing `mobilizon` case).
 *
 * Issue #63 (event rendering for every user, not only Mobilizon home servers):
 * Mastodon converts an incoming ActivityPub `Event` into a plain status, so
 * events already arrive for any user. `detectEventStatus` recognises one from
 * its `uri` shape alone (tested live against `@framasoft@mobilizon.fr` and
 * `@gancio@gancio.cisti.org`, see `docs/research/events-rendering.md` §2):
 * no per-card network probe, matching the "nothing per card on mount" budget
 * rule in `STYLE_GUIDE.md`. `enrichEvent` then fetches the original `Event`
 * object: Mobilizon answers with `Access-Control-Allow-Origin: *`, Gancio does
 * not, so Gancio (and any unreachable origin) falls back to a reduced event
 * built from the status text alone (`eventFromStatus`).
 */
import type { Entity } from 'megalodon';
import { gateFetch, noteBudgetHeaders } from './http';

const CACHE_PREFIX = 'mobilizonSoftware:';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface CacheEntry {
	mobilizon: boolean;
	ts: number;
}

function originOf(serverUri: string): string {
	return serverUri.replace(/\/+$/, '');
}

function readCache(serverUri: string): boolean | null {
	if (typeof localStorage === 'undefined') return null;
	const key = CACHE_PREFIX + originOf(serverUri);
	try {
		const raw = localStorage.getItem(key);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as CacheEntry;
		if (Date.now() - parsed.ts > CACHE_TTL_MS) {
			localStorage.removeItem(key);
			return null;
		}
		return parsed.mobilizon;
	} catch {
		return null;
	}
}

function writeCache(serverUri: string, mobilizon: boolean): void {
	if (typeof localStorage === 'undefined') return;
	try {
		localStorage.setItem(
			CACHE_PREFIX + originOf(serverUri),
			JSON.stringify({ mobilizon, ts: Date.now() } satisfies CacheEntry)
		);
	} catch {
		// ignore quota
	}
}

/** Cached detection result for a server, or `null` when unknown/expired. */
export function isMobilizonCached(serverUri: string): boolean | null {
	return readCache(serverUri);
}

async function probeInstanceApi(base: string): Promise<boolean | null> {
	try {
		const res = await gateFetch(`${base}/api/v2/instance`, {
			priority: 'background',
			headers: { Accept: 'application/json' }
		});
		noteBudgetHeaders(res);
		if (!res.ok) return null;
		const data = (await res.json()) as { software?: { name?: string } };
		const name = data.software?.name?.toLowerCase();
		if (name) return name === 'mobilizon';
	} catch {
		// fall through to nodeinfo
	}
	return null;
}

async function probeNodeinfo(base: string): Promise<boolean | null> {
	try {
		const wellKnown = await gateFetch(`${base}/.well-known/nodeinfo`, {
			priority: 'background',
			headers: { Accept: 'application/json' }
		});
		noteBudgetHeaders(wellKnown);
		if (!wellKnown.ok) return null;
		const wk = (await wellKnown.json()) as { links?: Array<{ href?: string }> };
		const href = wk.links?.find((link) => link.href)?.href;
		if (!href) return null;
		const doc = await gateFetch(href, {
			priority: 'background',
			headers: { Accept: 'application/json' }
		});
		if (!doc.ok) return null;
		const data = (await doc.json()) as { software?: { name?: string } };
		const name = data.software?.name?.toLowerCase();
		if (name) return name === 'mobilizon';
	} catch {
		// give up, an unreachable instance is not Mobilizon as far as we know
	}
	return null;
}

/**
 * Whether `serverUri` runs Mobilizon. Tries `/api/v2/instance` first, then the
 * `.well-known/nodeinfo` document. The result is cached per origin for 24h.
 */
export async function isMobilizon(serverUri: string): Promise<boolean> {
	const base = originOf(serverUri);
	if (!base) return false;
	const cached = readCache(base);
	if (cached !== null) return cached;

	const fromApi = await probeInstanceApi(base);
	if (fromApi !== null) {
		writeCache(base, fromApi);
		return fromApi;
	}
	const result = (await probeNodeinfo(base)) ?? false;
	writeCache(base, result);
	return result;
}

/**
 * Whether the Events feature should be offered. Issue #63: events now render
 * for every user (detected from the status, not the home server's software),
 * so the Topbar link is always shown; this probe is kept only for the
 * `/events` shell to know whether the home server itself is Mobilizon (real
 * RSVP/create needs that, or a linked account per #64).
 */
export async function eventsAvailable(serverUri: string): Promise<boolean> {
	return isMobilizon(serverUri);
}

// --- Event-status detection (issue #63) ---

export type EventSoftware = 'mobilizon' | 'gancio';

const MOBILIZON_URI_RE = /^https?:\/\/[^/]+\/events\/[^/?#]+\/?$/i;
const GANCIO_URI_RE = /^https?:\/\/[^/]+\/federation\/m\/[^/?#]+\/?$/i;

/**
 * Detect an event status from its `uri` shape alone: free, synchronous, no
 * network, safe to call on every status in a timeline. Operates on whichever
 * status carries the `uri` (the caller passes the reblog target, same as
 * `StatusCard`'s `status.reblog ?? status`).
 */
export function detectEventStatus(status: Pick<Entity.Status, 'uri'>): EventSoftware | null {
	const uri = status.uri;
	if (!uri) return null;
	if (MOBILIZON_URI_RE.test(uri)) return 'mobilizon';
	if (GANCIO_URI_RE.test(uri)) return 'gancio';
	return null;
}

/**
 * Dedupe event statuses by `uri`: a group boosts its own event, so a group
 * feed carries it twice (the original status and the group's reblog of it).
 * Keeps the first-seen non-reblog copy over a reblog of the same event, and
 * otherwise the first occurrence (list order). Non-event statuses pass
 * through untouched and keep their relative order.
 */
export function dedupeEventStatuses(statuses: readonly Entity.Status[]): Entity.Status[] {
	const seenAt = new Map<string, number>();
	const out: Entity.Status[] = [];
	for (const status of statuses) {
		const target = status.reblog ?? status;
		const software = detectEventStatus(target);
		if (!software || !target.uri) {
			out.push(status);
			continue;
		}
		const existingIndex = seenAt.get(target.uri);
		if (existingIndex === undefined) {
			seenAt.set(target.uri, out.length);
			out.push(status);
			continue;
		}
		// A non-reblog copy is the more informative one to keep (it is the
		// account that actually posted the event, not the group's repost of it).
		if (status.reblog && !out[existingIndex].reblog) continue;
		if (!status.reblog && out[existingIndex].reblog) {
			out[existingIndex] = status;
		}
		// else: keep whichever was already kept.
	}
	return out;
}

export interface DetectedEvent {
	status: Entity.Status;
	software: EventSoftware;
}

/** Dedupe a status list, then keep only the event ones, each with its detected software. */
export function filterEventStatuses(statuses: readonly Entity.Status[]): DetectedEvent[] {
	const out: DetectedEvent[] = [];
	for (const status of dedupeEventStatuses(statuses)) {
		const target = status.reblog ?? status;
		const software = detectEventStatus(target);
		if (software) out.push({ status, software });
	}
	return out;
}

// --- FediEvent model + enrichment ---

export interface FediEventLocation {
	name: string | null;
	address: string | null;
	latitude: number | null;
	longitude: number | null;
}

export type EventStatusKind = 'CONFIRMED' | 'TENTATIVE' | 'CANCELLED';
export type EventJoinMode = 'free' | 'restricted' | 'invite' | 'external';

/**
 * The event, normalised from whichever source answered. `enriched: false`
 * means the original object could not be read (no CORS, or unreachable): only
 * the fields visible on the status itself are filled in, the rest are `null`.
 */
export interface FediEvent {
	uri: string;
	software: EventSoftware;
	enriched: boolean;
	name: string;
	/** Plain description text (already HTML, same as a status's `content`). */
	description: string;
	image: string | null;
	startTime: string | null;
	endTime: string | null;
	timezone: string | null;
	location: FediEventLocation | null;
	isOnline: boolean;
	status: EventStatusKind | null;
	joinMode: EventJoinMode | null;
	externalParticipationUrl: string | null;
	participantCount: number | null;
	maximumAttendeeCapacity: number | null;
	remainingAttendeeCapacity: number | null;
	category: string | null;
	commentsEnabled: boolean;
	hostName: string | null;
}

const ENRICH_CACHE_PREFIX = 'fediEvent:';
const ENRICH_CACHE_TTL_MS = 15 * 60 * 1000;

interface EnrichCacheEntry {
	event: FediEvent;
	ts: number;
}

function readEnrichCache(uri: string): FediEvent | null {
	if (typeof sessionStorage === 'undefined') return null;
	try {
		const raw = sessionStorage.getItem(ENRICH_CACHE_PREFIX + uri);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as EnrichCacheEntry;
		if (Date.now() - parsed.ts > ENRICH_CACHE_TTL_MS) {
			sessionStorage.removeItem(ENRICH_CACHE_PREFIX + uri);
			return null;
		}
		return parsed.event;
	} catch {
		return null;
	}
}

function writeEnrichCache(uri: string, event: FediEvent): void {
	if (typeof sessionStorage === 'undefined') return;
	try {
		sessionStorage.setItem(
			ENRICH_CACHE_PREFIX + uri,
			JSON.stringify({ event, ts: Date.now() } satisfies EnrichCacheEntry)
		);
	} catch {
		// ignore quota
	}
}

/** First `<p>…</p>` text content, or the whole string stripped of tags. */
function firstParagraphText(html: string): string {
	const match = html.match(/<p[^>]*>(.*?)<\/p>/is);
	const source = match ? match[1] : html;
	return source.replace(/<[^>]+>/g, '').trim();
}

function secondParagraphText(html: string): string {
	const matches = [...html.matchAll(/<p[^>]*>(.*?)<\/p>/gis)];
	const source = matches[1]?.[1] ?? '';
	return source.replace(/<[^>]+>/g, '').trim();
}

/**
 * The reduced card for an event whose original object could not be read:
 * Gancio (no CORS) or any unreachable origin. Built entirely from the status
 * Mastodon already converted, per `docs/research/events-rendering.md` §2's
 * fallback design: title (first `<p>`), image, the second `<p>` as a raw
 * when/where line kept inside `description` (never parsed into a date: the
 * research doc is explicit that these lines are server-locale-formatted and
 * must not be guessed at).
 */
export function eventFromStatus(status: Entity.Status, software: EventSoftware): FediEvent {
	const target = status;
	return {
		uri: target.uri,
		software,
		enriched: false,
		name: firstParagraphText(target.content) || target.account.display_name,
		description: secondParagraphText(target.content),
		image: target.media_attachments[0]?.preview_url ?? target.media_attachments[0]?.url ?? null,
		startTime: null,
		endTime: null,
		timezone: null,
		location: null,
		isOnline: false,
		status: null,
		joinMode: null,
		externalParticipationUrl: null,
		participantCount: null,
		maximumAttendeeCapacity: null,
		remainingAttendeeCapacity: null,
		category: null,
		commentsEnabled: true,
		hostName: target.account.display_name || target.account.username
	};
}

interface ActivityPubEventLocation {
	name?: string;
	address?: { streetAddress?: string; postalCode?: string; addressLocality?: string; addressRegion?: string; addressCountry?: string };
	latitude?: number;
	longitude?: number;
}

interface ActivityPubEvent {
	type?: string;
	name?: string;
	content?: string;
	summary?: string;
	image?: unknown;
	startTime?: string;
	endTime?: string;
	timezone?: string;
	location?: ActivityPubEventLocation;
	isOnline?: boolean;
	status?: string;
	'ical:status'?: string;
	joinMode?: string;
	externalParticipationUrl?: string;
	participantCount?: number;
	maximumAttendeeCapacity?: number;
	remainingAttendeeCapacity?: number;
	category?: string;
	commentsEnabled?: boolean;
	attributedTo?: unknown;
	actor?: unknown;
}

function formatAddress(loc: ActivityPubEventLocation | undefined): string | null {
	const a = loc?.address;
	if (!a) return null;
	const parts = [a.streetAddress, a.postalCode, a.addressLocality, a.addressRegion, a.addressCountry].filter(
		(p): p is string => Boolean(p)
	);
	return parts.length ? parts.join(', ') : null;
}

function actorDisplayName(value: unknown): string | null {
	if (!value) return null;
	const actor = Array.isArray(value) ? value[0] : value;
	if (typeof actor === 'string') return actor;
	if (actor && typeof actor === 'object' && typeof (actor as { name?: unknown }).name === 'string') {
		return (actor as { name: string }).name;
	}
	return null;
}

function imageUrlOf(value: unknown): string | null {
	const image = Array.isArray(value) ? value[0] : value;
	if (typeof image === 'string') return image;
	if (image && typeof image === 'object' && typeof (image as { url?: unknown }).url === 'string') {
		return (image as { url: string }).url;
	}
	return null;
}

const EVENT_STATUS_VALUES: readonly EventStatusKind[] = ['CONFIRMED', 'TENTATIVE', 'CANCELLED'];
const JOIN_MODE_VALUES: readonly EventJoinMode[] = ['free', 'restricted', 'invite', 'external'];

function toEventStatusKind(value: string | undefined): EventStatusKind | null {
	const upper = value?.toUpperCase();
	return (EVENT_STATUS_VALUES as readonly string[]).includes(upper ?? '') ? (upper as EventStatusKind) : null;
}

function toJoinMode(value: string | undefined): EventJoinMode | null {
	const lower = value?.toLowerCase();
	return (JOIN_MODE_VALUES as readonly string[]).includes(lower ?? '') ? (lower as EventJoinMode) : null;
}

/**
 * Map a fetched ActivityPub `Event` document onto `FediEvent`. Returns `null`
 * when `type` is not `Event` (the module's fail-closed contract: an object
 * that merely *looks* event-shaped is not accepted).
 */
function mapActivityPubEvent(doc: ActivityPubEvent, uri: string, software: EventSoftware, fallbackImage: string | null): FediEvent | null {
	if (typeof doc.type !== 'string' || doc.type.toLowerCase() !== 'event') return null;
	return {
		uri,
		software,
		enriched: true,
		name: doc.name ?? uri,
		description: doc.content ?? doc.summary ?? '',
		image: imageUrlOf(doc.image) ?? fallbackImage,
		startTime: doc.startTime ?? null,
		endTime: doc.endTime ?? null,
		timezone: doc.timezone ?? null,
		location: doc.location
			? {
					name: doc.location.name ?? null,
					address: formatAddress(doc.location),
					latitude: doc.location.latitude ?? null,
					longitude: doc.location.longitude ?? null
				}
			: null,
		isOnline: Boolean(doc.isOnline),
		status: toEventStatusKind(doc.status ?? doc['ical:status']),
		joinMode: toJoinMode(doc.joinMode),
		externalParticipationUrl: doc.externalParticipationUrl ?? null,
		participantCount: doc.participantCount ?? null,
		maximumAttendeeCapacity: doc.maximumAttendeeCapacity ?? null,
		remainingAttendeeCapacity: doc.remainingAttendeeCapacity ?? null,
		category: doc.category ?? null,
		commentsEnabled: doc.commentsEnabled ?? true,
		hostName: actorDisplayName(doc.attributedTo) ?? actorDisplayName(doc.actor)
	};
}

// --- Display helpers shared by EventCard and the detail page ---

/** Compact day tile ("JUL" / "12"), or `null` when the event has no usable date. */
export function eventDayTile(event: Pick<FediEvent, 'startTime'>): { month: string; day: string } | null {
	if (!event.startTime) return null;
	const d = new Date(event.startTime);
	if (Number.isNaN(d.getTime())) return null;
	return {
		month: new Intl.DateTimeFormat(undefined, { month: 'short' }).format(d).toUpperCase(),
		day: String(d.getDate())
	};
}

/**
 * A human date/time range in the viewer's local time zone, e.g.
 * "Thu, Jul 12, 10:00 - Sun, Jul 15, 23:00". Appends the event's own
 * timezone label when it differs from the browser's, per the research doc
 * ("show the event's timezone, and add '(18:00 your time)' when it
 * differs"), simplified to a trailing zone label rather than a second
 * clock, since we don't have a timezone-conversion library here.
 */
export function formatEventTimeRange(event: FediEvent): string {
	if (!event.startTime) return '';
	const start = new Date(event.startTime);
	if (Number.isNaN(start.getTime())) return '';
	const end = event.endTime ? new Date(event.endTime) : null;
	const validEnd = end && !Number.isNaN(end.getTime()) ? end : null;

	const dateFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
	const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
	const startStr = `${dateFmt.format(start)}, ${timeFmt.format(start)}`;

	let range = startStr;
	if (validEnd) {
		const sameDay = start.toDateString() === validEnd.toDateString();
		range = sameDay ? `${startStr} - ${timeFmt.format(validEnd)}` : `${startStr} - ${dateFmt.format(validEnd)}, ${timeFmt.format(validEnd)}`;
	}

	if (event.timezone) {
		const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
		if (localZone && event.timezone !== localZone) range += ` (${event.timezone})`;
	}
	return range;
}

/** Whether the event is over: `endTime`, or `startTime` when there is no end. */
export function eventHasEnded(event: FediEvent): boolean {
	const iso = event.endTime ?? event.startTime;
	if (!iso) return false;
	const t = Date.parse(iso);
	return !Number.isNaN(t) && t < Date.now();
}

export type RsvpLabelKind = 'participate' | 'register' | 'request' | 'invite_only';

export interface RsvpAction {
	kind: RsvpLabelKind;
	/** `null` only for `invite_only`, which renders as plain disabled text. */
	href: string | null;
}

/**
 * The honest RSVP action for an un-linked Mastodon viewer (research doc,
 * "RSVP from Mastodon"): Mastodon cannot send `Join`, so every path here
 * opens the event's own page rather than performing a real join. An
 * un-enriched event (no `joinMode` known, e.g. Gancio) defaults to
 * `participate`, opening the original status link.
 */
export function eventRsvpAction(event: FediEvent): RsvpAction {
	switch (event.joinMode) {
		case 'external':
			return { kind: 'register', href: event.externalParticipationUrl ?? event.uri };
		case 'restricted':
			return { kind: 'request', href: event.uri };
		case 'invite':
			return { kind: 'invite_only', href: null };
		case 'free':
		default:
			return { kind: 'participate', href: event.uri };
	}
}

/** The host name to show in "Participate on <host> ↗", from the event uri. */
export function eventHost(event: FediEvent): string {
	try {
		return new URL(event.uri).host;
	} catch {
		return event.uri;
	}
}

/**
 * Where a link to this event's detail page should point. Mobilizon events
 * get the short `/events/<host>/<uuid>` route (issue #63 follow-up, friendlier
 * to type/share, and resolvable even when your own server has never seen the
 * status, via the event-provider facade). Anything else (Gancio, or a
 * Mobilizon uri that doesn't match the plain `/events/<uuid>` shape) falls
 * back to the general `/events/<encoded uri>` route.
 */
export function eventDetailHref(event: Pick<FediEvent, 'uri' | 'software'>): string {
	if (event.software === 'mobilizon') {
		const match = event.uri.match(MOBILIZON_URI_RE);
		if (match) {
			try {
				const url = new URL(event.uri);
				const uuid = url.pathname.replace(/^\/events\//, '').replace(/\/+$/, '');
				return `/events/${url.host}/${uuid}`;
			} catch {
				// fall through to the general route
			}
		}
	}
	return `/events/${encodeURIComponent(event.uri)}`;
}

/**
 * Enrich an event status: fetch the original ActivityPub `Event` object and
 * normalise it. Falls back to `eventFromStatus` when the fetch fails (no
 * CORS, unreachable, non-2xx, wrong `type`); this never throws, callers
 * always get a renderable `FediEvent`. Cached in `sessionStorage` for
 * `ENRICH_CACHE_TTL_MS` (participant counts change, so this is intentionally
 * short-lived, not the 24h instance-software cache above).
 */
export async function enrichEvent(status: Entity.Status, software: EventSoftware): Promise<FediEvent> {
	const uri = status.uri;
	const cached = readEnrichCache(uri);
	if (cached) return cached;

	const fallbackImage = status.media_attachments[0]?.preview_url ?? status.media_attachments[0]?.url ?? null;
	try {
		const res = await gateFetch(uri, {
			priority: 'view',
			headers: { Accept: 'application/activity+json' }
		});
		noteBudgetHeaders(res);
		if (!res.ok) return eventFromStatus(status, software);
		const doc = (await res.json()) as ActivityPubEvent;
		const mapped = mapActivityPubEvent(doc, uri, software, fallbackImage);
		if (!mapped) return eventFromStatus(status, software);
		writeEnrichCache(uri, mapped);
		return mapped;
	} catch {
		return eventFromStatus(status, software);
	}
}

/** Enrich every detected event in parallel (each request is already gated/cached by `enrichEvent`). */
export async function enrichEvents(
	detected: readonly DetectedEvent[]
): Promise<Array<{ status: Entity.Status; event: FediEvent }>> {
	return Promise.all(
		detected.map(async ({ status, software }) => ({
			status,
			event: await enrichEvent(status.reblog ?? status, software)
		}))
	);
}

/** Sort key for "Upcoming": known `startTime` ascending, undated events last (by post date). */
export function compareUpcoming(
	a: { status: Entity.Status; event: FediEvent },
	b: { status: Entity.Status; event: FediEvent }
): number {
	const at = a.event.startTime ? Date.parse(a.event.startTime) : NaN;
	const bt = b.event.startTime ? Date.parse(b.event.startTime) : NaN;
	if (!Number.isNaN(at) && !Number.isNaN(bt)) return at - bt;
	if (!Number.isNaN(at)) return -1;
	if (!Number.isNaN(bt)) return 1;
	return Date.parse(b.status.created_at) - Date.parse(a.status.created_at);
}

/** Sort key for "Past": most-recently-ended first. */
export function comparePast(
	a: { status: Entity.Status; event: FediEvent },
	b: { status: Entity.Status; event: FediEvent }
): number {
	const at = Date.parse(a.event.endTime ?? a.event.startTime ?? '');
	const bt = Date.parse(b.event.endTime ?? b.event.startTime ?? '');
	if (!Number.isNaN(at) && !Number.isNaN(bt)) return bt - at;
	if (!Number.isNaN(at)) return -1;
	if (!Number.isNaN(bt)) return 1;
	return Date.parse(b.status.created_at) - Date.parse(a.status.created_at);
}
