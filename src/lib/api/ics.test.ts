// Manual harness (vitest not yet wired, see events.test.ts in this folder).
// Covers the pure RFC 5545 builder with the Mobilizon sample event.
import { fediEventToIcs, bulkEventsToIcs } from './ics';
import type { FediEvent } from './events';

function assert(condition: boolean, message: string): void {
	if (!condition) throw new Error(message);
}

function mobilizonSample(overrides: Partial<FediEvent> = {}): FediEvent {
	return {
		uri: 'https://mobilizon.fr/events/dd5ee54f-0000-0000-0000-000000000000',
		software: 'mobilizon',
		enriched: true,
		name: "Émancip'Asso",
		description: 'accompagner les associations vers un numérique plus éthique',
		image: null,
		startTime: '2024-05-26T17:00:00+02:00',
		endTime: '2024-05-26T19:00:00+02:00',
		timezone: 'Europe/Paris',
		location: {
			name: null,
			address: '19 Allée De Fontenay, 69007, Lyon, France',
			latitude: 45.732404,
			longitude: 4.8357
		},
		isOnline: false,
		status: 'CONFIRMED',
		joinMode: 'free',
		externalParticipationUrl: null,
		participantCount: 0,
		maximumAttendeeCapacity: 1,
		remainingAttendeeCapacity: 1,
		category: 'MEETING',
		commentsEnabled: false,
		hostName: 'Framasoft',
		...overrides
	};
}

export function testFediEventToIcs(): void {
	const event = mobilizonSample();
	const ics = fediEventToIcs(event, event.uri);
	assert(ics !== null, 'an event with a startTime must produce an ics');
	assert(ics!.startsWith('BEGIN:VCALENDAR\r\n'), 'must wrap in VCALENDAR');
	assert(ics!.includes('BEGIN:VEVENT'), 'must contain a VEVENT');
	assert(ics!.includes(`UID:${event.uri}`), 'UID must be the stable status uri');
	// UTC-first: 2024-05-26T17:00:00+02:00 is 15:00 UTC.
	assert(ics!.includes('DTSTART:20240526T150000Z'), `expected UTC DTSTART, got:\n${ics}`);
	assert(ics!.includes('DTEND:20240526T170000Z'), `expected UTC DTEND, got:\n${ics}`);
	assert(ics!.includes('GEO:45.732404;4.8357'), 'GEO is lat;lon');
	assert(ics!.includes("SUMMARY:Émancip'Asso"), 'SUMMARY must be the event name');
	assert(ics!.includes('STATUS:CONFIRMED'), 'STATUS passed through');
	assert(ics!.trim().endsWith('END:VCALENDAR'), 'must close the calendar');
}

export function testFediEventToIcsNullsWithoutStartTime(): void {
	const event = mobilizonSample({ startTime: null });
	assert(fediEventToIcs(event, event.uri) === null, 'an un-enriched event with no date must not produce an ics');
}

export function testIcsEscapesAndFolds(): void {
	const longName = 'A'.repeat(100);
	const event = mobilizonSample({
		name: longName,
		description: 'line one\nline two, with a comma; and a semicolon'
	});
	const ics = fediEventToIcs(event, event.uri)!;
	// A 100-char SUMMARY line must fold onto a continuation line starting with a space.
	assert(/SUMMARY:A+\r\n A+\r\n/.test(ics), `expected a folded SUMMARY, got:\n${ics}`);
	assert(ics.includes('line one\\nline two\\, with a comma\\; and a semicolon'), 'comma/semicolon/newline must be escaped');
}

export function testBulkEventsToIcs(): void {
	const a = mobilizonSample();
	const b = mobilizonSample({ uri: 'https://mobilizon.fr/events/other', name: 'Second event', startTime: null });
	const ics = bulkEventsToIcs([
		{ event: a, statusUri: a.uri },
		{ event: b, statusUri: b.uri }
	]);
	assert(ics !== null, 'at least one dated event must produce an ics');
	assert((ics!.match(/BEGIN:VEVENT/g) ?? []).length === 1, 'the undated event must be skipped, not fabricated');

	const allUndated = bulkEventsToIcs([{ event: { ...a, startTime: null }, statusUri: a.uri }]);
	assert(allUndated === null, 'no dated events at all must return null');
}
