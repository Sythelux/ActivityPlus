/**
 * Spec for the notification read-state rules. Pure module, no DOM,
 * no network: these are the cases where a wrong answer is invisible in the UI
 * but regresses the account's marker for every other client.
 */
import { describe, expect, it } from 'vitest';
import {
	compareId,
	effectiveWatermark,
	effectiveWatermark as watermarkFrom,
	isFarFutureId,
	isUnsupportedMarkersError,
	markersUnsupportedRecently,
	maxId,
	newestId,
	parseNotificationMarker,
	planMarkerPublish,
	ulidTimestamp,
	unreadCountOf,
	MARKERS_UNSUPPORTED_TTL_MS
} from './notificationRead';

describe('compareId: length first, then lexicographic (Mastodon rule)', () => {
	it('orders equal-length ids lexicographically', () => {
		expect(compareId('369610', '369611')).toBe(-1);
		expect(compareId('369611', '369610')).toBe(1);
		expect(compareId('369610', '369610')).toBe(0);
	});

	it('puts a longer id above a shorter one, whatever the digits say', () => {
		// The trap `Number()`-based or plain string comparison falls into.
		expect(compareId('9', '10')).toBe(-1);
		expect(compareId('99', '100')).toBe(-1);
		expect(compareId('100', '99')).toBe(1);
		expect(compareId('369610', '1000000')).toBe(-1);
	});

	it('never does numeric coercion: 2^53 neighbours stay distinct', () => {
		expect(compareId('9007199254740993', '9007199254740992')).toBe(1);
	});

	it('orders ULIDs by their string form', () => {
		const older = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
		const newer = '01BX5ZZKBKACTAV9WEVGEMMVRZ';
		expect(compareId(older, newer)).toBe(-1);
		expect(compareId(newer, older)).toBe(1);
		expect(compareId(newer, newer)).toBe(0);
	});

	it('is not locale-sensitive', () => {
		// `localeCompare` treats '-'/'_' and digits differently per locale.
		expect(compareId('01ARZ3NDEK-TSV4', '01ARZ3NDEK_TSV4')).toBe(-1);
	});
});

describe('maxId / newestId', () => {
	it('maxId passes the surviving side through', () => {
		expect(maxId(null, '10')).toBe('10');
		expect(maxId('10', undefined)).toBe('10');
		expect(maxId(null, null)).toBeNull();
		expect(maxId('', '7')).toBe('7');
		expect(maxId('9', '10')).toBe('10');
	});

	it('newestId finds the top of a list, or null when empty', () => {
		expect(newestId([])).toBeNull();
		expect(newestId(['99', '1000', '369610', '42'])).toBe('369610');
		expect(newestId(['n1', 'n7', 'n3'])).toBe('n7');
	});
});

describe('effectiveWatermark: max(server, local)', () => {
	it('takes the server value when another client is ahead', () => {
		expect(watermarkFrom('369610', '369540')).toBe('369610');
	});

	it('takes the local value when this browser read further', () => {
		expect(watermarkFrom('369540', '369610')).toBe('369610');
	});

	it('survives either side being absent', () => {
		expect(effectiveWatermark(undefined, '42')).toBe('42');
		expect(effectiveWatermark('42', null)).toBe('42');
		expect(effectiveWatermark(null, null)).toBeNull();
	});
});

describe('unreadCountOf', () => {
	const items = [{ id: 'n1' }, { id: 'n2' }, { id: 'n10' }];

	it('counts everything when there is no watermark', () => {
		expect(unreadCountOf(items, null)).toBe(3);
	});

	it('counts only ids above the watermark', () => {
		expect(unreadCountOf(items, 'n2')).toBe(1);
		expect(unreadCountOf(items, 'n1')).toBe(2);
	});

	it('counts none once the newest is read', () => {
		expect(unreadCountOf(items, 'n10')).toBe(0);
	});

	it('does not count a numeric id as above a longer watermark', () => {
		// "999" is longer than "99": this is why length beats digits.
		expect(unreadCountOf([{ id: '999' }], '99')).toBe(1);
		expect(unreadCountOf([{ id: '99' }], '100')).toBe(0);
	});
});

describe('parseNotificationMarker: every "no marker" shape is undefined', () => {
	it('reads a Mastodon marker, keeping last_read_id a string', () => {
		expect(
			parseNotificationMarker({
				notifications: { last_read_id: '369610', version: 3, updated_at: '2026-01-01T00:00:00Z' }
			})
		).toEqual({ lastReadId: '369610', version: 3, updatedAt: '2026-01-01T00:00:00Z' });
	});

	it('treats {}, [] and null as "no watermark"', () => {
		expect(parseNotificationMarker({})).toBeUndefined();
		expect(parseNotificationMarker([])).toBeUndefined();
		expect(parseNotificationMarker(null)).toBeUndefined();
		expect(parseNotificationMarker(undefined)).toBeUndefined();
	});

	it('ignores a marker that carries only the home timeline', () => {
		// Pleroma/Akkoma drop `home` from the response; a body with nothing else
		// must not be mistaken for a notifications watermark.
		expect(parseNotificationMarker({ home: { last_read_id: '1', version: 1, updated_at: '' } })).toBeUndefined();
	});

	it('accepts a numeric last_read_id without turning it into a number', () => {
		expect(parseNotificationMarker({ notifications: { last_read_id: 369610 } })?.lastReadId).toBe('369610');
	});

	it('reads Pleroma/Akkoma unread_count', () => {
		const marker = parseNotificationMarker({
			notifications: {
				last_read_id: '7',
				version: 1,
				updated_at: '2026-01-01T00:00:00Z',
				pleroma: { unread_count: 4 }
			}
		});
		expect(marker?.unreadCount).toBe(4);
	});

	it('defaults version and updated_at instead of failing', () => {
		expect(parseNotificationMarker({ notifications: { last_read_id: '5' } })).toEqual({
			lastReadId: '5',
			version: 0,
			updatedAt: ''
		});
	});

	it('rejects junk', () => {
		expect(parseNotificationMarker({ notifications: 'nope' })).toBeUndefined();
		expect(parseNotificationMarker({ notifications: { last_read_id: '' } })).toBeUndefined();
		expect(parseNotificationMarker({ notifications: { last_read_id: null } })).toBeUndefined();
	});
});

describe('planMarkerPublish: the no-backwards rule', () => {
	it('publishes when the user has seen something past the server marker', () => {
		expect(
			planMarkerPublish({ serverId: '369540', localId: null, maxSeenId: '369610' })
		).toEqual({ lastReadId: '369610', publish: '369610' });
	});

	it('does not publish when another client is already ahead', () => {
		const plan = planMarkerPublish({ serverId: '369700', localId: '369540', maxSeenId: '369610' });
		expect(plan.publish).toBeNull();
		// The local watermark still catches up with the server.
		expect(plan.lastReadId).toBe('369700');
	});

	it('does not publish the equal case (nothing moves, no request)', () => {
		expect(planMarkerPublish({ serverId: '369610', localId: '369610', maxSeenId: '369610' })).toEqual({
			lastReadId: '369610',
			publish: null
		});
	});

	it('does not publish when the list is empty and nothing was seen', () => {
		expect(planMarkerPublish({ serverId: null, localId: null, maxSeenId: null })).toEqual({
			lastReadId: null,
			publish: null
		});
	});

	it('publishes onto a server with no marker at all', () => {
		expect(planMarkerPublish({ serverId: undefined, localId: null, maxSeenId: '42' })).toEqual({
			lastReadId: '42',
			publish: '42'
		});
	});

	it('a stale tab cannot regress the marker even if its local state is high', () => {
		// The server was restored to an older id space; the fresh read is the
		// only thing the decision may use, and the far-ahead local value is
		// dropped rather than merged in.
		const plan = planMarkerPublish({ serverId: '80', localId: '369610', maxSeenId: '120' });
		expect(plan.publish).toBe('120');
		expect(plan.lastReadId).toBe('120');
	});

	it('keeps a local watermark that only another client could explain', () => {
		// Local is ahead of what this tab has seen, and the server has no marker
		// yet (a Pixelfed marker that expired, say): the read value is kept.
		const plan = planMarkerPublish({ serverId: null, localId: '369610', maxSeenId: '369540' });
		expect(plan.lastReadId).toBe('369610');
		expect(plan.publish).toBe('369540');
	});
});

describe('isFarFutureId: a stored watermark from another id space', () => {
	it('resets a numeric watermark thousands of ids ahead', () => {
		expect(isFarFutureId('369610', '500')).toBe(true);
	});

	it('leaves a watermark a few ids ahead alone (another client read it)', () => {
		expect(isFarFutureId('369611', '369610')).toBe(false);
		expect(isFarFutureId('369700', '369610')).toBe(false);
	});

	it('leaves a watermark at or below the newest alone', () => {
		expect(isFarFutureId('369610', '369610')).toBe(false);
		expect(isFarFutureId('369540', '369610')).toBe(false);
	});

	it('treats a numeric/ULID mismatch as another id space', () => {
		expect(isFarFutureId('369610', '01ARZ3NDEKTSV4RRFFQ69G5FAV')).toBe(true);
		expect(isFarFutureId('01ARZ3NDEKTSV4RRFFQ69G5FAV', '369610')).toBe(true);
	});

	it('resets a ULID whose own timestamp is days ahead', () => {
		const now = Date.UTC(2026, 0, 1);
		const futureUlid = '7ZZZZZZZZZ0000000000000000';
		const realUlid = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
		expect(ulidTimestamp(futureUlid)).toBeGreaterThan(now);
		expect(isFarFutureId(futureUlid, realUlid, now)).toBe(true);
		expect(isFarFutureId('01BX5ZZKBKACTAV9WEVGEMMVRZ', realUlid, Date.UTC(2026, 0, 1))).toBe(false);
	});

	it('is quiet when either side is missing', () => {
		expect(isFarFutureId(null, '10')).toBe(false);
		expect(isFarFutureId('10', null)).toBe(false);
	});
});

describe('ulidTimestamp', () => {
	it('decodes the known ULID timestamp', () => {
		// 01ARZ3NDEK... is the canonical example: 2016-07-30T23:54:10.259Z.
		expect(ulidTimestamp('01ARZ3NDEKTSV4RRFFQ69G5FAV')).toBe(Date.UTC(2016, 6, 30, 23, 54, 10, 259));
	});

	it('is null for anything that is not a ULID', () => {
		expect(ulidTimestamp('369610')).toBeNull();
		expect(ulidTimestamp('n1')).toBeNull();
		expect(ulidTimestamp('')).toBeNull();
	});
});

describe('markersUnsupportedRecently', () => {
	it('is false when the server has never said no', () => {
		expect(markersUnsupportedRecently(undefined)).toBe(false);
	});

	it('holds for the negative-cache window, then expires', () => {
		const now = Date.UTC(2026, 0, 1);
		expect(markersUnsupportedRecently(now - 1000, now)).toBe(true);
		expect(markersUnsupportedRecently(now - MARKERS_UNSUPPORTED_TTL_MS - 1, now)).toBe(false);
	});
});

describe('isUnsupportedMarkersError: capability, not a transient failure', () => {
	it('reads a 404 or 405 as "no endpoint here"', () => {
		expect(isUnsupportedMarkersError({ response: { status: 404 } })).toBe(true);
		expect(isUnsupportedMarkersError({ status: 405 })).toBe(true);
		expect(isUnsupportedMarkersError({ status: 501 })).toBe(true);
	});

	it('reads megalodon\u2019s NotImplementedError as unsupported', () => {
		const error = new Error('Pixelfed does not support getMarkers');
		error.name = 'NotImplementedError';
		expect(isUnsupportedMarkersError(error)).toBe(true);
	});

	it('does not poison the cache on a throttled or broken server', () => {
		expect(isUnsupportedMarkersError({ response: { status: 429 } })).toBe(false);
		expect(isUnsupportedMarkersError({ response: { status: 500 } })).toBe(false);
		expect(isUnsupportedMarkersError(new TypeError('Failed to fetch'))).toBe(false);
		expect(isUnsupportedMarkersError(null)).toBe(false);
	});
});
