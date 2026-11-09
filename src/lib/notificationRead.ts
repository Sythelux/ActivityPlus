/**
 * Notification read-state maths.
 *
 * Every family the app talks to keeps a notifications read marker on the
 * server (`GET`/`POST /api/v1/markers`), and other clients read it. Stopping
 * at a local "unread" count means two clients disagree forever, so the
 * watermark is a shared value with rules, and this module is those rules. It
 * is pure on purpose: ids are opaque variable-length strings, the edge cases
 * (a stale tab, a restored server, `{}` for "no marker") all live here where a
 * spec can reach them, and the store in `stores/notificationRead.ts` only
 * orchestrates the network around it.
 *
 * The one invariant that everything else serves:
 * **the marker never moves backwards**. Mastodon's `Marker#update!` does not
 * clamp, so a tab that still holds yesterday's ids would regress every other
 * client of the account; a publish is therefore always compared against the
 * server's *freshly read* value, never against what this tab remembers.
 */

/** What a server marker looks like after normalisation. */
export interface NotificationMarker {
	/** The newest notification id the account has read. Always a string. */
	lastReadId: string;
	/** Mastodon's marker version (0 when the server did not send one). */
	version: number;
	/** Server-side `updated_at`, ISO 8601 ('' when the server omitted it). */
	updatedAt: string;
	/**
	 * Pleroma/Akkoma expose `pleroma.unread_count`; some Mastodon forks send a
	 * top-level `unread_count`. Advisory only: the watermark is the source of
	 * truth, because a count cannot be merged with another client's read.
	 */
	unreadCount?: number;
}

/**
 * Compare two notification ids the way Mastodon does
 * (`compare_id.ts` in Mastodon's web client): **length
 * first, then lexicographically**.
 *
 * Ids are decimal strings that grow a digit at a time (and ULIDs on
 * Pleroma/Akkoma), so `Number()` loses precision past 2^53 and `localeCompare`
 * is locale-dependent and treats them as text ("9" > "10"). Neither is
 * acceptable for a value that decides what is unread.
 */
export function compareId(a: string, b: string): number {
	if (a.length !== b.length) return a.length < b.length ? -1 : 1;
	if (a === b) return 0;
	return a < b ? -1 : 1;
}

/** The greater of two ids, or whichever one exists. `null` when neither does. */
export function maxId(a: string | null | undefined, b: string | null | undefined): string | null {
	const left = a || null;
	const right = b || null;
	if (!left) return right;
	if (!right) return left;
	return compareId(left, right) >= 0 ? left : right;
}

/** The newest id in a list, by `compareId`. `null` for an empty list. */
export function newestId(ids: ReadonlyArray<string>): string | null {
	let newest: string | null = null;
	for (const id of ids) newest = maxId(newest, id);
	return newest;
}

function readString(value: unknown): string | null {
	if (typeof value === 'string' && value.length > 0) return value;
	// A server that sends the id as a number is still telling us an id; the
	// marker field is documented as a string, and megalodon's converter is an
	// identity function, so both shapes reach us in the wild.
	if (typeof value === 'number' && Number.isFinite(value)) return String(value);
	return null;
}

function readNumber(value: unknown): number | undefined {
	return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/**
 * Normalise a `GET /api/v1/markers` body into a notifications marker, or
 * `undefined` for "this account has no watermark".
 *
 * The shapes, measured per family:
 *
 * - Mastodon / GoToSocial: `{ notifications: { last_read_id, version,
 *   updated_at } }`, or `{}` when unset (GTS omits the key entirely).
 * - Pleroma/Akkoma: `notifications` only, with `pleroma.unread_count` nested.
 * - Pixelfed: `null` or `[]` when unset.
 *
 * `last_read_id` is a string on the wire; it stays one.
 */
export function parseNotificationMarker(payload: unknown): NotificationMarker | undefined {
	if (!payload || typeof payload !== 'object') return undefined;
	// Pixelfed answers with an empty array for "nothing stored".
	if (Array.isArray(payload)) return undefined;
	const notifications = (payload as { notifications?: unknown }).notifications;
	if (!notifications || typeof notifications !== 'object' || Array.isArray(notifications)) {
		return undefined;
	}
	const raw = notifications as Record<string, unknown>;
	const lastReadId = readString(raw.last_read_id);
	if (!lastReadId) return undefined;
	const pleroma = raw.pleroma;
	const unreadCount =
		readNumber(raw.unread_count) ??
		(pleroma && typeof pleroma === 'object'
			? readNumber((pleroma as Record<string, unknown>).unread_count)
			: undefined);
	return {
		lastReadId,
		version: readNumber(raw.version) ?? 0,
		updatedAt: readString(raw.updated_at) ?? '',
		...(unreadCount === undefined ? {} : { unreadCount })
	};
}

/**
 * The watermark to *display* against: the further of the server's value and
 * this browser's. Another client may be ahead of us, and counting its reads as
 * unread would show a badge the account has already cleared everywhere else.
 */
export function effectiveWatermark(
	serverId: string | null | undefined,
	localId: string | null | undefined
): string | null {
	return maxId(serverId, localId);
}

/** How many of these ids sit above `watermark` (all of them when there is none). */
export function unreadCountOf(
	items: ReadonlyArray<{ id: string }>,
	watermark: string | null | undefined
): number {
	const mark = watermark || null;
	if (!mark) return items.length;
	let count = 0;
	for (const item of items) if (compareId(item.id, mark) > 0) count += 1;
	return count;
}

/** Digits of headroom before a numeric id counts as "not from this id space". */
const FUTURE_ID_DIGITS = 3;
/** How far ahead a ULID timestamp may sit before it is treated as foreign. */
const FUTURE_ULID_MS = 24 * 60 * 60 * 1000;
const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/**
 * Decode a ULID's millisecond timestamp (its first 10 Crockford base32 chars),
 * or `null` when the id is not a ULID.
 */
export function ulidTimestamp(id: string): number | null {
	if (id.length !== 26) return null;
	let time = 0;
	for (let i = 0; i < 10; i += 1) {
		const digit = CROCKFORD.indexOf(id[i].toUpperCase());
		if (digit < 0) return null;
		time = time * 32 + digit;
	}
	return time;
}

function isNumericId(id: string): boolean {
	return /^[0-9]+$/.test(id);
}

/**
 * Is `storedId` so far ahead of the ids this server is handing out that it
 * cannot be a watermark in the same id space? A restore from backup, or a
 * server that reuses ids, leaves a marker above everything new: every
 * notification then compares *below* the watermark, so the badge stays at 0
 * forever and reading never changes anything.
 *
 * Detected by id-space, not by guesswork:
 * - numeric on one side and not the other → a different id space entirely;
 * - both numeric and the stored id has 3+ more digits (≥1000× ahead) →
 *   a restored/renumbered server;
 * - both ULIDs and the stored id's own timestamp is more than a day in the
 *   future → not a real read from this stream.
 *
 * Anything smaller is a legitimate watermark (another client just read
 * something we have not fetched yet), and is left alone.
 */
export function isFarFutureId(
	storedId: string | null | undefined,
	newestId_: string | null | undefined,
	now: number = Date.now()
): boolean {
	const stored = storedId || null;
	const newest = newestId_ || null;
	if (!stored || !newest) return false;
	const storedNumeric = isNumericId(stored);
	const newestNumeric = isNumericId(newest);
	// A format change (a migration between families, a restore from a backup
	// taken from one) is decided before the ordering: two id spaces cannot be
	// compared at all, so "behind" is not a safe reading of one.
	if (storedNumeric !== newestNumeric) return true;
	if (compareId(stored, newest) <= 0) return false;
	if (storedNumeric) return stored.length - newest.length >= FUTURE_ID_DIGITS;
	const stamped = ulidTimestamp(stored);
	return stamped !== null && stamped > now + FUTURE_ULID_MS;
}

export interface MarkerPublishPlan {
	/**
	 * The local watermark to persist: the merge of the server's value, ours and
	 * the ids we have just seen. Persist this even when `publish` is `null`.
	 */
	lastReadId: string | null;
	/**
	 * The id to `POST`, or `null` when publishing would not move the server
	 * forward (nothing new, or another client is already ahead of us).
	 */
	publish: string | null;
}

/**
 * Decide what to publish after (re)reading the server marker.
 *
 * `serverId` must come from a request made *just now*: the whole point is that
 * a tab which has been asleep cannot regress the account's marker with an
 * older idea of "read". `maxSeenId` is the newest notification this browser
 * has actually shown the user, not the newest that exists, since the list is
 * fetched before it is read.
 *
 * A local watermark that is far ahead of what the server is handing out is
 * dropped from the merge (`isFarFutureId`): keeping it would leave the badge
 * at 0 forever after a restore, which is the failure the reset exists for.
 */
export function planMarkerPublish(input: {
	serverId: string | null | undefined;
	localId: string | null | undefined;
	maxSeenId: string | null | undefined;
}): MarkerPublishPlan {
	const { serverId, maxSeenId } = input;
	const localId = isFarFutureId(input.localId, maxSeenId) ? null : input.localId;
	const candidate = maxId(maxSeenId, localId);
	const lastReadId = maxId(serverId, candidate);
	// Strictly forward only, and driven by what was seen: equal means "already
	// read there", and a lower value is a stale tab talking.
	if (!maxSeenId) return { lastReadId, publish: null };
	const publish = serverId && compareId(maxSeenId, serverId) <= 0 ? null : maxSeenId;
	return { lastReadId, publish };
}

/** Should the read state fall back to local-only for a while? */
export const MARKERS_UNSUPPORTED_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Is the "this server has no markers" note still fresh? Same negative-cache
 * shape as `api/detect.ts`: an unsupported server is retried on the next cold
 * start rather than on every panel open, and a server that grows the endpoint
 * is picked up again within a day.
 */
export function markersUnsupportedRecently(
	unsupportedAt: number | undefined,
	now: number = Date.now()
): boolean {
	if (!unsupportedAt) return false;
	return now - unsupportedAt < MARKERS_UNSUPPORTED_TTL_MS;
}

/**
 * Does this rejection mean "the server has no markers at all" rather than "try
 * again later"? A missing endpoint answers 404 (Mastodon-shaped routes on a
 * fork that never implemented them) or 405; megalodon's adapters answer a
 * `NotImplementedError` for the families they do not map. Everything else
 * (429, network, 500) is transient and must not poison the negative cache.
 */
export function isUnsupportedMarkersError(error: unknown): boolean {
	if (typeof error === 'object' && error !== null) {
		const named = error as { name?: unknown; response?: { status?: unknown }; status?: unknown };
		if (named.name === 'NotImplementedError') return true;
		const status =
			typeof named.status === 'number'
				? named.status
				: typeof named.response?.status === 'number'
					? named.response.status
					: null;
		if (status === 404 || status === 405 || status === 501) return true;
	}
	const message = error instanceof Error ? error.message : '';
	return /not support/i.test(message);
}

