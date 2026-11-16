/**
 * Facets over a catch-up set: All, Original, Replies, Boosts.
 *
 * A facet narrows the rows already loaded; it never touches the query, the
 * window or the network. Pure, like `./model`.
 *
 * Every row sits in exactly one bucket. A row has one `kind`, decided by
 * `classifyStatus`, and the precedence is: a boost beats a reply, a reply beats
 * an original. So a boosted post that is itself a reply is a Boost, not a
 * Reply: it entered your stream because someone shared it, and that is the
 * reason it is here. Because `buildCatchUp` also collapses repeat boosts into
 * one row, a post boosted by five people counts once, in Boosts.
 */
import type { CatchUpKind, CatchUpRow } from './model';

export const CATCH_UP_FACETS = ['all', 'original', 'reply', 'boost'] as const;
export type CatchUpFacet = (typeof CATCH_UP_FACETS)[number];

export const DEFAULT_FACET: CatchUpFacet = 'all';

/** The bucket a row belongs to. One answer per row. */
export function facetOf(row: Pick<CatchUpRow, 'kind'>): CatchUpKind {
	return row.kind;
}

export type FacetCounts = Record<CatchUpFacet, number>;

/** Live counts per facet; `all` is the sum of the other three. */
export function facetCounts(rows: readonly Pick<CatchUpRow, 'kind'>[]): FacetCounts {
	const counts: FacetCounts = { all: rows.length, original: 0, reply: 0, boost: 0 };
	for (const row of rows) counts[facetOf(row)] += 1;
	return counts;
}

/** The rows a facet lets through, order preserved. */
export function applyFacet<R extends Pick<CatchUpRow, 'kind'>>(
	rows: readonly R[],
	facet: CatchUpFacet
): R[] {
	return facet === 'all' ? [...rows] : rows.filter((row) => facetOf(row) === facet);
}
