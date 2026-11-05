/**
 * Tag usage counts: the one place a tag's 7-day history is read.
 *
 * Mastodon serialises a tag's history counts as **strings**:
 *
 * ```json
 * "history": [{ "day": "1793836800", "accounts": "49", "uses": "84" }]
 * ```
 *
 * (`Trends::History::Day#as_json` → `uses.to_s`; the API docs say
 * "Type: String (cast from an integer)".) megalodon types
 * `Tag.history[].uses` as `number` and its Mastodon adapter is a pure
 * pass-through (`Converter.tag = (t) => t`, `megalodon/lib/esm/mastodon/
 * api_client.js`), so the lie arrives intact: `Number.isFinite('84')` is
 * false, every sum came out `0`, and `/explore/tags` printed "0 uses" beside
 * a seven-day sparkline that had no drawable points either.
 *
 * `normalizeTag` repairs it ONCE, at the API boundary (`getTrendingTags` and
 * `getTagDetail` in `$lib/api/discovery`), so no consumer ever sees the
 * string. Read sites take `TagCounts` and use `tagHistoryTotal` /
 * `tagHistoryDays`; re-deriving a sum from raw `Entity.History` is the bug
 * this module exists to prevent.
 */
import type { Entity } from 'megalodon';

/** One day of a tag's usage history, with its counts as real numbers. */
export interface TagHistoryDay {
	/** Unix timestamp in seconds, as Mastodon sends it. */
	day: string;
	/** Uses that day. */
	uses: number;
	/** Distinct accounts that used the tag that day. */
	accounts: number;
}

/**
 * A tag whose history counts have been repaired to numbers. Assignable to
 * `Entity.Tag` (the fields are the same, only the counts are coerced), so it
 * can be handed to anything that already takes a tag.
 */
export type TagCounts = Omit<Entity.Tag, 'history'> & { history: TagHistoryDay[] };

/**
 * Coerce one count field. Numbers survive, numeric strings parse (the Mastodon
 * case), and anything unparseable becomes `0` so a single junk day cannot
 * poison the whole sum. `null`/`''` are `0` too: `Number('')` is 0, which is
 * the honest reading of "the server sent an empty count".
 */
export function toCount(value: unknown): number {
	const parsed = typeof value === 'number' ? value : Number(value);
	return Number.isFinite(parsed) ? parsed : 0;
}

/** Repair one tag's history counts. Never mutates its argument. */
export function normalizeTag(tag: Entity.Tag): TagCounts {
	return {
		...tag,
		history: (tag.history ?? []).map((day) => ({
			day: String(day.day),
			uses: toCount(day.uses),
			accounts: toCount(day.accounts)
		}))
	};
}

/** Repair a page of tags (what `getTrendingTags` returns). */
export function normalizeTags(tags: Entity.Tag[]): TagCounts[] {
	return tags.map(normalizeTag);
}

/**
 * Uses over the whole history window, or `null` when the server reported no
 * history at all.
 *
 * The distinction is the point: an EMPTY history means "this server does
 * not report usage" (GTS and Pixelfed answer `history: []`), and printing `0`
 * for it contradicts the "No history yet" line beside it. A history of real
 * zeroes is different: that is an honest `0`, and it stays visible.
 */
export function tagHistoryTotal(
	tag: Pick<TagCounts, 'history'> | null | undefined
): number | null {
	const history = tag?.history ?? [];
	if (history.length === 0) return null;
	return history.reduce((sum, day) => sum + day.uses, 0);
}

/**
 * History oldest-first, for a left-to-right sparkline: Mastodon sends it
 * newest-first. `day` is a fixed-width epoch string, so a lexicographic sort
 * orders it correctly and also copes with servers that send a date string.
 */
export function tagHistoryDays(
	tag: Pick<TagCounts, 'history'> | null | undefined
): TagHistoryDay[] {
	return [...(tag?.history ?? [])].sort((a, b) => String(a.day).localeCompare(String(b.day)));
}
