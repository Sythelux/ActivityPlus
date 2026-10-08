import { writable, get } from 'svelte/store';
import type { EventSoftware } from '$lib/api/events';

/**
 * Local ★ "Interested" list (issue #63). Mastodon has no `Join` activity, so
 * without a linked Mobilizon account (#64) this is the only RSVP Activity+
 * can honestly offer: **browser-only**, never sent anywhere. Feeds "Your
 * events" and the bulk `.ics` export. Always label it "Only saved in
 * Activity+" in the UI, per the research doc.
 */
export interface InterestedEvent {
	/** The event status's `uri`, the same stable key `FediEvent.uri` uses. */
	uri: string;
	/** The status id on the home server, to link back to the post (or `uri` again when none was resolved). */
	statusId: string;
	/** Needed to rebuild the short `/events/<host>/<uuid>` link (`eventDetailHref`) from a bare stored entry. */
	software: EventSoftware;
	name: string;
	startTime: string | null;
	endTime: string | null;
	image: string | null;
}

const STORAGE_KEY = 'activityInterestedEvents';

function read(): InterestedEvent[] {
	if (typeof localStorage === 'undefined') return [];
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return [];
		const parsed: unknown = JSON.parse(raw);
		return Array.isArray(parsed)
			? parsed.filter((e): e is InterestedEvent => Boolean(e) && typeof e.uri === 'string')
			: [];
	} catch {
		return [];
	}
}

function persist(list: readonly InterestedEvent[]): void {
	if (typeof localStorage === 'undefined') return;
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
	} catch {
		// ignore quota
	}
}

function createInterestedEventsStore() {
	const store = writable<InterestedEvent[]>(read());
	const { subscribe, update } = store;

	return {
		subscribe,

		isInterested(uri: string): boolean {
			return get(store).some((e) => e.uri === uri);
		},

		add(entry: InterestedEvent): void {
			update((list) => {
				if (list.some((e) => e.uri === entry.uri)) return list;
				const next = [...list, entry];
				persist(next);
				return next;
			});
		},

		remove(uri: string): void {
			update((list) => {
				const next = list.filter((e) => e.uri !== uri);
				persist(next);
				return next;
			});
		},

		toggle(entry: InterestedEvent): boolean {
			let nowInterested = false;
			update((list) => {
				const exists = list.some((e) => e.uri === entry.uri);
				nowInterested = !exists;
				const next = exists ? list.filter((e) => e.uri !== entry.uri) : [...list, entry];
				persist(next);
				return next;
			});
			return nowInterested;
		}
	};
}

export const interestedEvents = createInterestedEventsStore();
