/**
 * Honest coverage. A catch-up only knows what this session
 * fetched, so it must say what it covers instead of implying the rest was
 * quiet. These pure functions turn a built view into the one statement the
 * scope card makes, and decide which empty state is true.
 *
 * "Nothing happened" and "we could not look" are different facts. Only a walk
 * that finished (reached the cutoff or ran out of posts) may say "all caught
 * up"; a budget stop or an error with zero rows says it could not look.
 */
import type { CatchUpView } from './model';

/** The slice of a built view that coverage needs. */
export type CoverageInput = Pick<CatchUpView, 'cutoff' | 'completeness' | 'postCount' | 'empty'>;

export type Coverage =
	/** The whole window was read: `from` is the window start, `to` the visit start. */
	| { kind: 'complete'; from: number; to: number }
	/** Only part was read: we saw from `from` (never earlier than the window start). */
	| { kind: 'partial'; reason: 'budget' | 'error'; from: number; to: number }
	/** The walk stopped before reading a single post: we know nothing about the window. */
	| { kind: 'unknown'; reason: 'budget' | 'error' };

/** What the scope card states about the range it covers. `now` is the visit start. */
export function coverageOf(view: CoverageInput, now: number): Coverage {
	const { complete, reason, coveredFrom } = view.completeness;
	if (complete) return { kind: 'complete', from: view.cutoff, to: now };
	const why = reason ?? 'budget';
	if (coveredFrom === null) return { kind: 'unknown', reason: why };
	return { kind: 'partial', reason: why, from: Math.max(coveredFrom, view.cutoff), to: now };
}

/**
 * What to show when there is nothing to list.
 * - `caught-up`: the walk finished and found nothing (the reward).
 * - `unreadable`: the walk did not finish, so the quiet is not known.
 * - `none`: there are posts, nothing is empty.
 */
export type EmptyKind = 'caught-up' | 'unreadable' | 'none';

export function emptyKindOf(view: CoverageInput): EmptyKind {
	if (view.postCount > 0) return 'none';
	return view.empty && view.completeness.complete ? 'caught-up' : 'unreadable';
}

/** Per-scope instant of the last Done, epoch ms. A throwaway the ledger replaces. */
export type ReconciledMap = Readonly<Record<string, number>>;

/** Record that `scope` was reconciled at `at`. Never moves a watermark backwards. */
export function recordReconciled(map: ReconciledMap, scope: string, at: number): ReconciledMap {
	const prev = map[scope];
	if (typeof prev === 'number' && prev >= at) return map;
	return { ...map, [scope]: at };
}

/** Parse a stored blob; anything malformed is an empty map. */
export function parseReconciled(raw: string | null): ReconciledMap {
	if (!raw) return {};
	try {
		const parsed: unknown = JSON.parse(raw);
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
		const out: Record<string, number> = {};
		for (const [k, v] of Object.entries(parsed)) {
			if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
		}
		return out;
	} catch {
		return {};
	}
}
