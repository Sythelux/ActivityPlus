/**
 * OSM `opening_hours` → the place header's "Today 9:00 AM to 5:00 PM" line and
 * the Contact card's week (mid-2013 place page). Parsing the OSM syntax is
 * the `opening_hours` library's job (holidays, "Mo-Fr 09:00-17:00; Sa
 * 10:00-14:00", "24/7", …); it is imported lazily so it stays out of the
 * main bundle until a place page needs it.
 */

export interface DayHours {
	/** Local midnight of that day. */
	date: Date;
	/** Formatted open ranges, e.g. `["9:00 AM to 5:00 PM"]`; empty when closed. */
	ranges: string[];
	/** Open the whole day (24/7, or a range covering midnight to midnight). */
	allDay: boolean;
}

export interface OpeningHoursSummary {
	isOpen: boolean;
	today: DayHours;
	/** Today and the next six days. */
	week: DayHours[];
	/** The raw tag, shown as-is when the caller prefers it. */
	raw: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(d: Date): Date {
	return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** `9:00 AM to 5:00 PM` in the reader's locale; an interval reaching midnight reads as `24:00`-style end. */
export function formatRange(from: Date, to: Date, locale?: string): string {
	const fmt = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' });
	return `${fmt.format(from)} \u2013 ${fmt.format(to)}`;
}

/**
 * Parse and summarise an `opening_hours` value; `null` when the value is
 * empty or the library can't parse it (the caller then shows the raw tag).
 */
export async function summarizeOpeningHours(
	raw: string | null | undefined,
	now: Date = new Date(),
	locale?: string
): Promise<OpeningHoursSummary | null> {
	const value = raw?.trim();
	if (!value) return null;
	const { default: OpeningHours } = await import('opening_hours');
	let oh: InstanceType<typeof OpeningHours>;
	try {
		oh = new OpeningHours(value, null);
	} catch {
		return null;
	}
	const day0 = startOfDay(now);
	const week: DayHours[] = [];
	for (let i = 0; i < 7; i++) {
		const from = new Date(day0.getTime() + i * DAY_MS);
		const to = new Date(from.getTime() + DAY_MS);
		// Look one day past midnight so an overnight range ("09:00-05:00") reads
		// as one "9:00 AM to 5:00 AM"; a range already open at midnight is the
		// tail of yesterday's and belongs to yesterday.
		const openAtMidnight = oh.getState(new Date(from.getTime() - 1));
		const intervals = oh
			.getOpenIntervals(from, new Date(to.getTime() + DAY_MS))
			.filter(([start, , unknown]) => !unknown && start.getTime() < to.getTime());
		const allDay = intervals.some(([start, end]) => start.getTime() <= from.getTime() && end.getTime() >= to.getTime());
		const ranges = allDay
			? []
			: intervals
					.filter(([start]) => !(openAtMidnight && start.getTime() === from.getTime()))
					.map(([start, end]) => formatRange(start, end, locale));
		week.push({ date: from, ranges, allDay });
	}
	return { isOpen: oh.getState(now), today: week[0]!, week, raw: value };
}
