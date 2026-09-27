// Manual harness (vitest not yet wired, see admin.test.ts in this folder).
// Covers the pure tag-ranking helpers in tagInsights.ts: bandage pick and
// co-occurrence ranking. Naming matches the repo's existing api/*.test.ts.
import { pickBandageTag, rankCooccurringTags } from './tagInsights';
import type { Entity } from 'megalodon';

function statusWithTags(tags: string[], id = 's1'): Entity.Status {
	return {
		id,
		tags: tags.map((name) => ({ name }) as Entity.Tag)
	} as unknown as Entity.Status;
}

export async function testPickBandageTag(): Promise<void> {
	// Most-trending overlap wins over the first tag.
	const picked = pickBandageTag(['art', 'vintage', 'diy'], ['vintage', 'photo', 'art']);
	if (picked !== 'vintage') throw new Error('expected most-trending tag to win');
	// First-tag fallback when nothing overlaps (GTS stubs).
	if (pickBandageTag(['art', 'diy'], []) !== 'art') throw new Error('expected first-tag fallback');
	if (pickBandageTag(['art', 'diy'], ['photo']) !== 'art') throw new Error('expected first-tag fallback');
	// Case-insensitive match.
	if (pickBandageTag(['Art'], ['art']) !== 'Art') throw new Error('expected case-insensitive match');
	// Empty input → null.
	if (pickBandageTag([], ['art']) !== null) throw new Error('expected null for empty tags');
	// Second tag beats first fallback only when it ranks higher in trends.
	if (pickBandageTag(['art', 'vintage'], ['vintage']) !== 'vintage') {
		throw new Error('expected trending second tag to beat non-trending first');
	}
}

export async function testRankCooccurringTags(): Promise<void> {
	const statuses = [
		statusWithTags(['vintage', 'art', 'diy'], '1'),
		statusWithTags(['vintage', 'art'], '2'),
		statusWithTags(['vintage'], '3'),
		// Reblog: co-occurrence counts come from the original, not the wrapper.
		{ id: '4', reblog: statusWithTags(['vintage', 'art']) } as unknown as Entity.Status
	];
	const ranked = rankCooccurringTags(statuses, ['vintage'], 6);
	if (ranked[0] !== 'art') throw new Error('expected art to rank first');
	if (ranked.includes('vintage')) throw new Error('excluded tag must not appear');
	// Same tag twice on one post counts once.
	const duped = rankCooccurringTags([statusWithTags(['art', 'art'], '1')], [], 6);
	if (duped.length !== 1 || duped[0] !== 'art') throw new Error('per-status dedupe failed');
	// Limit caps the result.
	const capped = rankCooccurringTags(
		[statusWithTags(['a', 'b', 'c', 'd'], '1'), statusWithTags(['b', 'c', 'd'], '2')],
		[],
		2
	);
	if (capped.length !== 2) throw new Error('limit not applied');
}