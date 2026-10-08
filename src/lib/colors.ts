/**
 * Deterministic cover colours.
 *
 * Groups frequently have no banner/header, so instead of an empty grey box
 * every group gets a generated gradient derived from its name. The gradient
 * is a pure function of the seed string, so the same name always yields the
 * same colours: on the server, on the client, and after hydration. Nothing
 * here reads `Date`, `Math.random`, the theme or the DOM, so there is no
 * SSR/hydration mismatch (no flicker).
 *
 * Algorithm
 * ---------
 * 1. Hash the seed with FNV-1a (32-bit): a tiny, stable, dependency-free
 *    string hash (`hashString`).
 * 2. Map the hash onto the oklch hue wheel (`hash % 360`): this is what
 *    makes each name land on its own, stable hue.
 * 3. Build two oklch stops in that hue family: a lighter, softer one and a
 *    darker, slightly more saturated one, the second hue nudged 42° along the
 *    wheel for a gentle analogous blend. They differ in both lightness and
 *    chroma, which is what keeps the gradient from looking flat.
 * 4. Mix each stop with `var(--dialog-bg)` via `color-mix(in oklab, …)`.
 *    `--dialog-bg` is white on the Light theme and near-black on Dark, so the
 *    same gradient automatically brightens in Light and deepens in Dark with
 *    no JS theme branch and no new token.
 *
 * The result is a ready-to-use `linear-gradient(...)` value for
 * `background-image`.
 */

/** FNV-1a 32-bit string hash, stable across engines and runs. */
export function hashString(seed: string): number {
	let hash = 0x811c9dc5;
	for (let i = 0; i < seed.length; i++) {
		hash ^= seed.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return hash >>> 0;
}

/**
 * A stable, pleasant cover gradient for `seed` (a group's name or handle).
 * Real header/banner images, when present, take precedence at the call site,
 * this is the fallback.
 */
export function groupCoverGradient(seed: string): string {
	const hue = hashString(seed) % 360;
	const hue2 = (hue + 42) % 360;
	const from = `color-mix(in oklab, oklch(0.72 0.14 ${hue}) 92%, var(--dialog-bg))`;
	const to = `color-mix(in oklab, oklch(0.54 0.17 ${hue2}) 88%, var(--dialog-bg))`;
	return `linear-gradient(135deg, ${from}, ${to})`;
}
