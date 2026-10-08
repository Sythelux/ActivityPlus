/**
 * Shared "scan the home timeline for events" loader, used by
 * both `/events` (Upcoming) and `/events/past`: they differ only in which
 * side of `eventHasEnded` they keep and how they sort, not in how the raw
 * events are gathered.
 */
import type { Entity } from 'megalodon';
import { getHomeTimeline } from './index';
import { filterEventStatuses, enrichEvents, type FediEvent } from './events';

/** A handful of pages is enough: events are rare relative to posts. */
const DEFAULT_PAGES_TO_SCAN = 3;

export interface EnrichedEvent {
	status: Entity.Status;
	event: FediEvent;
}

/** Scan the home timeline, keep only detected events, and enrich each one. */
export async function scanHomeTimelineForEvents(pagesToScan = DEFAULT_PAGES_TO_SCAN): Promise<EnrichedEvent[]> {
	let all: Entity.Status[] = [];
	let maxId: string | undefined;
	for (let i = 0; i < pagesToScan; i++) {
		const page = await getHomeTimeline(maxId ? { max_id: maxId } : {});
		if (page.length === 0) break;
		all = all.concat(page);
		maxId = page[page.length - 1]?.id;
	}
	const detected = filterEventStatuses(all);
	return enrichEvents(detected);
}
