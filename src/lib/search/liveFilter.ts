/**
 * Shared live-filter matching for the local search boxes.
 *
 * One rule set, used by both Groups and Settings so the two surfaces behave
 * the same:
 *
 * - case- and accent-insensitive (`normalizeForSearch`),
 * - every whitespace-separated query token must match (AND, order-free),
 * - **prefix** match against a haystack word, not an arbitrary substring:
 *   `vis` matches `visibility`, `ibil` does not.
 *
 * The haystack is a plain string (groups: name + handle; settings: the row's
 * label + help + keywords + section title). Callers build it once per locale
 * change, so matching stays cheap enough to run on every keystroke.
 */

/**
 * Fold a string for searching: Unicode-decompose, drop the combining marks,
 * then lowercase. `Café`/`cafe`, `Benachrichtigung`/`benachrichtigung` and
 * `Ärger`/`arger` fold to the same text.
 */
export function normalizeForSearch(s: string): string {
	return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * Split a string into lowercased alphanumeric word tokens. Handles the `@`,
 * `.`, `-`, `#` and whitespace separators in handles and hashtags, so
 * `gamedev@pawb.social` tokenises to `gamedev`, `pawb`, `social` and a typed
 * `@pawb.social` matches it.
 */
export function tokenizeForSearch(s: string): string[] {
	return normalizeForSearch(s)
		.split(/[^\p{L}\p{N}]+/u)
		.filter((token) => token.length > 0);
}

/**
 * True when every whitespace-separated query token prefix-matches at least one
 * haystack word. An empty (or whitespace-only) query matches everything.
 */
export function matchesQuery(haystack: string, query: string): boolean {
	const queryTokens = tokenizeForSearch(query);
	if (queryTokens.length === 0) return true;
	const haystackTokens = tokenizeForSearch(haystack);
	return queryTokens.every((needle) => haystackTokens.some((word) => word.startsWith(needle)));
}

/** Join the defined, non-empty parts of a haystack with spaces. */
export function searchHaystack(...parts: Array<string | undefined | null>): string {
	return parts.filter((part): part is string => Boolean(part)).join(' ');
}
