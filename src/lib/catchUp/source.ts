/**
 * Where a catch-up gets its rows.
 *
 * The view does not own fetching: it asks a `CatchUpSource` for "everything
 * back to this instant" and learns how the walk ended. Today the source walks
 * the timeline endpoint; a later step puts the counting ledger's `CountSource`
 * (`$lib/data/counts`) behind the same signature, and nothing above this file
 * changes.
 *
 * The walk is a query, not a subscription: it runs once per visit, reads
 * backward, and never opens a stream.
 */
import type { Entity } from 'megalodon';
import { getHomeTimeline, getListTimeline, getLocalTimeline, getPublicTimeline } from '$lib/api';
import { isDiscoveryPaused } from '$lib/api/rateLimit';
import type { CatchUpScope, FetchOutcome } from './model';

/** The most pages one catch-up reads. 40 posts each: a bounded, polite walk. */
export const CATCH_UP_MAX_PAGES = 12;

export interface WalkResult {
	statuses: Entity.Status[];
	outcome: FetchOutcome;
}

export type PageFetcher = (maxId?: string) => Promise<Entity.Status[]>;

export interface WalkOptions {
	/** Pages to read before giving up with `budgetHit`. */
	maxPages?: number;
	/** True when the shared request gate says to stop (breaker open). */
	paused?: () => boolean;
	/** True when the visit was left; the walk stops quietly. */
	cancelled?: () => boolean;
}

/**
 * Read pages newest to oldest until a post at or before `cutoff` appears, the
 * stream runs dry, or the budget is spent. A page of nothing new (a server that
 * ignores `max_id`) counts as dry, as the live waterfall's pager does.
 */
export async function walkBackTo(
	fetchPage: PageFetcher,
	cutoff: number,
	options: WalkOptions = {}
): Promise<WalkResult> {
	const maxPages = options.maxPages ?? CATCH_UP_MAX_PAGES;
	const statuses: Entity.Status[] = [];
	const known = new Set<string>();
	const outcome: FetchOutcome = {
		reachedCutoff: false,
		exhausted: false,
		budgetHit: false,
		failed: false
	};

	let maxId: string | undefined;
	for (let page = 0; page < maxPages; page++) {
		if (options.cancelled?.()) return { statuses, outcome };
		if (options.paused?.()) {
			outcome.budgetHit = true;
			return { statuses, outcome };
		}
		let batch: Entity.Status[];
		try {
			batch = await fetchPage(maxId);
		} catch {
			outcome.failed = true;
			return { statuses, outcome };
		}
		const fresh = batch.filter((s) => !known.has(s.id));
		if (fresh.length === 0) {
			outcome.exhausted = true;
			return { statuses, outcome };
		}
		for (const s of fresh) known.add(s.id);
		statuses.push(...fresh);
		if (fresh.some((s) => Date.parse(s.created_at) <= cutoff)) {
			outcome.reachedCutoff = true;
			return { statuses, outcome };
		}
		maxId = batch[batch.length - 1].id;
	}
	outcome.budgetHit = true;
	return { statuses, outcome };
}

/** The signature a ledger-backed source will also satisfy. */
export type CatchUpSource = (
	scope: CatchUpScope,
	cutoff: number,
	options?: WalkOptions
) => Promise<WalkResult>;

function pageFetcherFor(scope: CatchUpScope): PageFetcher {
	if (scope.startsWith('list:')) {
		const id = scope.slice('list:'.length);
		return (max_id) => getListTimeline(id, { max_id });
	}
	if (scope === 'local') return (max_id) => getLocalTimeline({ max_id });
	if (scope === 'public') return (max_id) => getPublicTimeline({ max_id });
	return (max_id) => getHomeTimeline({ max_id });
}

/** The timeline-backed source: every page goes through the shared request gate. */
export const timelineSource: CatchUpSource = (scope, cutoff, options = {}) =>
	walkBackTo(pageFetcherFor(scope), cutoff, { paused: () => isDiscoveryPaused(), ...options });
