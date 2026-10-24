// Manual harness (vitest not yet wired per AGENTS.md). Naming matches events.test.ts.
import { summarizeOpeningHours } from './hours';

function assert(condition: boolean, message: string): void {
	if (!condition) throw new Error(message);
}

// Wednesday 2026-10-21, 10:30 local.
const WEDNESDAY = new Date(2026, 9, 21, 10, 30);

export async function testWeekdayHours(): Promise<void> {
	const s = await summarizeOpeningHours('Mo-Fr 09:00-17:00; Sa 10:00-14:00', WEDNESDAY, 'en-US');
	assert(s !== null && s.isOpen, 'open on a weekday morning');
	assert(s!.today.ranges.join() === '9:00 AM \u2013 5:00 PM', `today range, got ${s!.today.ranges}`);
	assert(s!.week.length === 7, 'seven days');
	assert(s!.week[3]!.ranges.join() === '10:00 AM \u2013 2:00 PM', `Saturday, got ${s!.week[3]!.ranges}`);
	assert(s!.week[4]!.ranges.length === 0, 'closed on Sunday');
}

export async function testAlwaysOpenAndBroken(): Promise<void> {
	const always = await summarizeOpeningHours('24/7', WEDNESDAY, 'en-US');
	assert(always !== null && always.isOpen && always.today.allDay, '24/7 is open all day');
	assert((await summarizeOpeningHours('call us', WEDNESDAY)) === null, 'unparseable -> null');
	assert((await summarizeOpeningHours('', WEDNESDAY)) === null, 'empty -> null');
}

export async function testOvernightHours(): Promise<void> {
	// Curry 36, Berlin: "Mo-Su,PH 09:00-05:00".
	const s = await summarizeOpeningHours('Mo-Su,PH 09:00-05:00', WEDNESDAY, 'en-US');
	assert(s?.today.ranges.join() === '9:00 AM \u2013 5:00 AM', `overnight range is one span, got ${s?.today.ranges}`);
	assert(!s!.today.allDay, 'not all day');
}
