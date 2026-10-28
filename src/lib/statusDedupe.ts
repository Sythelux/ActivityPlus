import type { Entity } from 'megalodon';

/**
 * Collapse timeline entries that show the same post.
 *
 * Mastodon only suppresses a repeated reblog while the original is within
 * roughly the last 40 home items, so deep paging brings a post back each time
 * someone boosts it again, or as the original itself. Keeps the first
 * occurrence: lists are newest first, so that is the copy the reader already
 * scrolled past. Rendering only: callers keep the raw server list for the
 * `max_id` cursor.
 */
export function dedupeRepeatedStatuses(statuses: readonly Entity.Status[]): Entity.Status[] {
	const seen = new Set<string>();
	const out: Entity.Status[] = [];
	for (const status of statuses) {
		const target = status.reblog ?? status;
		const key = target.uri || target.id;
		if (seen.has(key)) continue;
		seen.add(key);
		out.push(status);
	}
	return out;
}
