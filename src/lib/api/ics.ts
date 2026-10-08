/**
 * `.ics` (RFC 5545) generator for fediverse events. Pure, no
 * network: each event is a plain
 * download: no account, no server, works with every calendar app.
 *
 * Times are
 * written in **UTC first** (`…Z`), never a bare `TZID` with no `VTIMEZONE`
 * block (most apps read a dangling `TZID` as "unknown zone" and silently
 * drop the offset). `UID` is the status `uri`: stable, so re-importing the
 * same event updates it instead of duplicating.
 */
import type { FediEvent } from './events';

const CRLF = '\r\n';

/** Escape per RFC 5545 §3.3.11: backslash, newline, comma, semicolon. */
function escapeText(text: string): string {
	return text
		.replace(/\\/g, '\\\\')
		.replace(/\r\n|\r|\n/g, '\\n')
		.replace(/,/g, '\\,')
		.replace(/;/g, '\\;');
}

/**
 * Fold a content line at 75 octets (RFC 5545 §3.1), continuation lines
 * prefixed with one space. Splits on Unicode code points (`[...line]`), never
 * mid-character, so a multi-byte UTF-8 run is never cut in half.
 */
function foldLine(line: string): string {
	const encoder = new TextEncoder();
	if (encoder.encode(line).length <= 75) return line;
	const chunks: string[] = [];
	let current = '';
	let currentBytes = 0;
	for (const ch of line) {
		const chBytes = encoder.encode(ch).length;
		const limit = chunks.length === 0 ? 75 : 74;
		if (currentBytes + chBytes > limit && current.length > 0) {
			chunks.push(current);
			current = '';
			currentBytes = 0;
		}
		current += ch;
		currentBytes += chBytes;
	}
	if (current) chunks.push(current);
	return chunks.map((chunk, i) => (i === 0 ? chunk : ' ' + chunk)).join(CRLF);
}

function line(name: string, value: string): string {
	return foldLine(`${name}:${escapeText(value)}`);
}

/** Like `line`, but for non-TEXT value types (dates, `GEO`'s `float;float`) that must not be comma/semicolon-escaped. */
function rawLine(name: string, value: string): string {
	return foldLine(`${name}:${value}`);
}

/** `YYYYMMDDTHHMMSSZ`, or `null` when `iso` does not parse. */
function formatUtc(iso: string | null): string | null {
	if (!iso) return null;
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return null;
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(
		d.getUTCMinutes()
	)}${pad(d.getUTCSeconds())}Z`;
}

function locationText(event: FediEvent): string | null {
	if (event.isOnline) return 'Online';
	return event.location?.address ?? event.location?.name ?? null;
}

/**
 * One `VEVENT` block (no `BEGIN:VCALENDAR`/`END:VCALENDAR` wrapper): shared
 * by `fediEventToIcs` (one event) and `bulkEventsToIcs` (many).
 *
 * Returns `null` when the event has no usable `startTime`: an `.ics` entry
 * with a guessed or missing date is worse than no entry (dates are never guessed
 * from localised status text).
 */
function vevent(event: FediEvent, statusUri: string): string | null {
	const dtstart = formatUtc(event.startTime);
	if (!dtstart) return null;
	const dtend = formatUtc(event.endTime) ?? dtstart;

	const lines = [
		'BEGIN:VEVENT',
		line('UID', statusUri),
		rawLine('DTSTAMP', formatUtc(new Date().toISOString())!),
		rawLine('DTSTART', dtstart),
		rawLine('DTEND', dtend),
		line('SUMMARY', event.name)
	];
	const location = locationText(event);
	if (location) lines.push(line('LOCATION', location));
	if (event.location?.latitude != null && event.location?.longitude != null) {
		lines.push(rawLine('GEO', `${event.location.latitude};${event.location.longitude}`));
	}
	const description = [event.description, statusUri].filter(Boolean).join('\n\n');
	if (description) lines.push(line('DESCRIPTION', description));
	lines.push(line('URL', statusUri));
	if (event.status) lines.push(line('STATUS', event.status));
	lines.push('END:VEVENT');
	return lines.join(CRLF);
}

function wrapCalendar(vevents: readonly string[]): string {
	return [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//Activity+//Events//EN',
		'CALSCALE:GREGORIAN',
		...vevents,
		'END:VCALENDAR',
		''
	].join(CRLF);
}

/**
 * One event → a complete `.ics` file. `null` when the event has no usable
 * `startTime` (an un-enriched Gancio fallback, for instance): the caller
 * should hide the "+ Calendar" button in that case rather than call this.
 */
export function fediEventToIcs(event: FediEvent, statusUri: string): string | null {
	const body = vevent(event, statusUri);
	return body ? wrapCalendar([body]) : null;
}

/**
 * The bulk "Your events" export: one `VEVENT` per event with a usable date,
 * in one `VCALENDAR`. Events without a usable `startTime` are silently
 * skipped (same reasoning as `fediEventToIcs`); `null` only when NONE of the
 * events produced a usable `VEVENT`.
 */
export function bulkEventsToIcs(events: readonly { event: FediEvent; statusUri: string }[]): string | null {
	const vevents = events.map(({ event, statusUri }) => vevent(event, statusUri)).filter((v): v is string => v !== null);
	return vevents.length ? wrapCalendar(vevents) : null;
}
