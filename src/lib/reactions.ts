/**
 * Reaction chips: reconcile a toggle response with the optimistic state.
 *
 * ## The rule
 *
 * **The response may never move the count against the gesture.**
 *
 * - the gesture's number survives a response that disagrees with its direction
 * - a response that agrees (including one where someone else changed the count
 *   the same way while the request was in flight) is adopted
 * - a missing or non-numeric count leaves the gesture's number; never `NaN`
 *
 * ## Why the server disagrees at all
 *
 * Mastodon ≥ 4.4 returns the **pre-change** count when the status is not local.
 * `favourites_controller.rb#destroy` still computes a compensated
 * `[@status.favourites_count - 1, 0].max` into `relationships.attributes_map`
 * and hands the real removal to `UnfavouriteWorker`, but since 4.4.0
 * `status_serializer.rb#favourites_count` reads
 *
 *     object.untrusted_favourites_count ||
 *       relationships&.attributes_map&.dig(object.id, :favourites_count) ||
 *       object.favourites_count
 *
 * and `untrusted_favourites_count` is non-nil for any status whose author is
 * **not local**, so the compensated value is shadowed and the response carries
 * the number from before the removal. For a **local** author it takes the
 * `attributes_map` branch and the response is already decremented (up to 4.3.0
 * always did). That local-vs-federated split is why the bug only shows up on
 * federated posts. `reblogs_controller.rb#destroy` + `RemovalWorker` mirror it
 * for boosts.
 *
 * So neither "just trust the server" (it is the one lying here) nor "always keep
 * the optimistic number" (a genuinely concurrent change in the gesture's
 * direction is real) is correct. The response is clamped to the gesture's side
 * of the optimistic value: an un-favourite can only take the lower number, a
 * favourite only the higher one. Upstream flagged `attributes_map` as
 * discretionary for third-party clients, so do not "simplify" this back into a
 * single assignment, and do not fix it by re-fetching the status.
 */

/** One reaction chip as it is rendered. */
export interface ReactionState {
	/** Whether the chip reads pressed (`favourited` / `reblogged`). */
	active: boolean;
	/** The number beside it (`favourites_count` / `reblogs_count`). */
	count: number;
}

/** Which way the gesture moved the chip. */
export type ReactionGesture = 'add' | 'remove';

/**
 * The two fields of an `Entity.Status` this rule reads. Deliberately loose
 * (`unknown`) because it is fed straight from a serialized response: a server
 * that omits or mistypes a count must not be able to produce `NaN`.
 */
export interface ReactionResponse {
	/** `favourited` / `reblogged` on the response. */
	active?: unknown;
	/** `favourites_count` / `reblogs_count` on the response. */
	count?: unknown;
}

/** A finite count, or `null` for anything else (missing, `NaN`, `""`, an object). */
function numericCount(value: unknown): number | null {
	if (typeof value === 'number') return Number.isFinite(value) ? value : null;
	// A few servers serialize counts as strings; accept a real number written
	// as text, never `""` (which `Number()` would turn into 0).
	if (typeof value === 'string' && value.trim() !== '') {
		const parsed = Number(value);
		return Number.isFinite(parsed) ? parsed : null;
	}
	return null;
}

/**
 * Settle one reaction chip after its request returned.
 *
 * @param optimistic the state already on screen once the gesture was applied
 *   (e.g. `{ active: false, count: 14 }` after un-favouriting a post at 15)
 * @param gesture which way the user moved it
 * @param response the server's copy of the two fields, taken verbatim
 */
export function reconcileReaction(
	optimistic: ReactionState,
	gesture: ReactionGesture,
	response: ReactionResponse | null | undefined
): ReactionState {
	// Seeded through `numericCount` so a status the server never gave a count for
	// cannot leak `NaN` through the clamp below.
	const base = numericCount(optimistic.count) ?? 0;
	// Only the count is deferred by the worker; the sentiment flag on the
	// response is current, so it is adopted as-is (and ignored when absent).
	const active = typeof response?.active === 'boolean' ? response.active : optimistic.active;
	const serverCount = numericCount(response?.count);
	if (serverCount === null) return { active, count: base };
	// The rule, in one line: the response may only agree with the gesture.
	const count =
		gesture === 'remove' ? Math.min(base, serverCount) : Math.max(base, serverCount);
	return { active, count: Math.max(0, count) };
}
