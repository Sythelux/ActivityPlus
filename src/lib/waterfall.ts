/**
 * Shared waterfall geometry: the single source of the column rule.
 * Spec: docs/Column-Layout-Spec.md §5/§7 (issue #88).
 *
 * TODO(#88): implement. This stub exists so `bun run check` stays green while
 * waterfall.spec.ts runs red (TDD bootstrap). Delete this notice when done.
 *
 * Contract (pinned by the spec):
 * - `availableWidth` is the width cards + gutters must fit into; callers
 *   subtract their own internal padding first (the timeline passes
 *   measuredWidth - 2 * TIMELINE_WATER_FALL_GUTTER).
 * - `maxColumns` is the user's ceiling, applied last; pass `Infinity` for Auto.
 */
export function waterfallCardWidth(_availableWidth: number, _columns: number): number {
	throw new Error('waterfallCardWidth: not implemented (issue #88)');
}

export function waterfallColumnCount(_availableWidth: number, _maxColumns: number): number {
	throw new Error('waterfallColumnCount: not implemented (issue #88)');
}
