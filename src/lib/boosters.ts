/**
 * Who boosted a post.
 *
 * The stream already collapses repeated boosts of the same post to one card, but it
 * threw the other boosters away. This keeps them: one pile per post, keyed by
 * the *post's* `uri`, so a later page, the stream, a remount or a scroll-back
 * adds to the same pile instead of starting a new one.
 *
 * Why the post's `uri` and not an id (checked against the Mastodon and GoToSocial
 * sources):
 *
 * - `id` is a per-instance database id, so the same post has a different id on
 *   every server, and the boost wrapper has yet another. `uri` is the
 *   ActivityPub object id: copied verbatim from the origin on a remote status,
 *   generated once on the origin, never rewritten. Same post, same `uri`
 *   everywhere.
 * - A **boost wrapper has its own `uri`**, so keying on the boost would give
 *   one pile per booster, which is the bug the dedupe avoids.
 *
 * Nothing here is rendered as a count on its own. An empty answer from the
 * server means "cannot tell" as often as it means "nobody" (muted, blocked and
 * suspended boosters are filtered out server-side; Akkoma answers an
 * unimplemented endpoint with an empty 200), so the card draws the faces it has
 * and never "0 boosters".
 */
import type { Entity } from 'megalodon';
import { get, writable } from 'svelte/store';
import { auth } from '$lib/stores/auth';
import { getStatusRebloggedBy } from '$lib/api';

export interface BoosterPile {
	/** Every booster known for this post, in the order we learned about them. */
	accounts: Entity.Account[];
	/**
	 * The one `reblogged_by` request for this post has been sent (or is on its
	 * way). Set before the request, so a remount, a scroll-back or a second card
	 * for the same post can never ask twice in a session.
	 */
	asked: boolean;
}

/** Faces a card shows before the rest collapse into `+N`. */
export const BOOSTER_FACES = 5;

const NO_PILE: BoosterPile = { accounts: [], asked: false };

/**
 * Piles by post `uri`. Reactive so every card holding that post re-renders when
 * a poster arrives from elsewhere (a later page, the stream, the one request).
 */
export const boosterPiles = writable<ReadonlyMap<string, BoosterPile>>(new Map());

/**
 * Stable per-person key. `url` is the only field with the same value on every
 * server (account ids are per instance), so one person boosting from two
 * servers is one face.
 */
function personKey(account: Entity.Account): string {
	return account.url || account.acct || account.id;
}

/** The pile a status belongs to: its post's `uri`, its id as the last resort. */
export function boosterKey(status: Entity.Status): string | null {
	const target = status.reblog ?? status;
	return target.uri || target.id || null;
}

/** The booster of a boost, `null` for a post nobody shared. */
export function boosterOf(status: Entity.Status): Entity.Account | null {
	return status.reblog ? status.account : null;
}

/** The boosters known for a post, `[]` when none are (yet). */
export function boostersFor(uri: string | null | undefined): Entity.Account[] {
	if (!uri) return [];
	return get(boosterPiles).get(uri)?.accounts ?? NO_PILE.accounts;
}

/** True when the one request for this post has already gone out. */
export function boostersAsked(uri: string | null | undefined): boolean {
	if (!uri) return false;
	return get(boosterPiles).get(uri)?.asked ?? false;
}

/**
 * Fold `additions` into `piles`, dropping people already known. Returns the
 * input unchanged when nothing is new, so a repeated collection pass (the
 * timeline re-runs over the whole list on every page) cannot cause a render.
 */
function merged(
	piles: ReadonlyMap<string, BoosterPile>,
	additions: Map<string, readonly Entity.Account[]>
): ReadonlyMap<string, BoosterPile> {
	let next: Map<string, BoosterPile> | null = null;
	for (const [uri, accounts] of additions) {
		const current = piles.get(uri) ?? NO_PILE;
		const seen = new Set(current.accounts.map(personKey));
		const fresh = accounts.filter((account) => {
			const key = personKey(account);
			if (seen.has(key)) return false;
			seen.add(key);
			return true;
		});
		if (fresh.length === 0) continue;
		next ??= new Map(piles);
		next.set(uri, { accounts: [...current.accounts, ...fresh], asked: current.asked });
	}
	return next ?? piles;
}

/** Add boosters to one post's pile. */
export function addBoosters(uri: string | null, accounts: readonly Entity.Account[]): void {
	if (!uri || accounts.length === 0) return;
	boosterPiles.update((piles) => merged(piles, new Map([[uri, accounts]])));
}

/**
 * Note every booster in `statuses`.
 *
 * Called by the timeline on every page and on every stream update, which is the
 * collection point the ticket asks for: `dedupeRepeatedStatuses` stays a pure
 * render filter, because it runs inside a `$derived` and writing state from
 * there would re-run on every scroll. Merging is idempotent, so running the
 * same list through this twice costs one `Set` lookup per boost.
 */
export function collectBoosters(statuses: readonly Entity.Status[]): void {
	const additions = new Map<string, Entity.Account[]>();
	for (const status of statuses) {
		const booster = boosterOf(status);
		const uri = booster ? boosterKey(status) : null;
		if (!booster || !uri) continue;
		const list = additions.get(uri);
		if (list) list.push(booster);
		else additions.set(uri, [booster]);
	}
	if (additions.size === 0) return;
	boosterPiles.update((piles) => merged(piles, additions));
}

/** Mark a pile as asked, keeping whatever faces it already has. */
function markAsked(uri: string): void {
	boosterPiles.update((piles) => {
		const current = piles.get(uri) ?? NO_PILE;
		if (current.asked) return piles;
		const next = new Map(piles);
		next.set(uri, { accounts: current.accounts, asked: true });
		return next;
	});
}

/**
 * Fill one post's pile from `GET /statuses/:id/reblogged_by`, once per session.
 *
 * Best effort: the request is `background` priority and a refusal resolves
 * quietly, because the timeline already named the boosters it saw. The pile is
 * marked *before* asking, so a remount, a scroll-back or the second card for
 * the same post never asks again.
 */
export async function fillBoosters(status: Entity.Status): Promise<void> {
	const uri = boosterKey(status);
	if (!uri || boostersAsked(uri)) return;
	markAsked(uri);
	const target = status.reblog ?? status;
	// Page size lives in the facade (one owner of the number).
	const accounts = await getStatusRebloggedBy(target.id);
	addBoosters(uri, accounts);
}

/** Drop the session cache (logout / server / account switch). */
export function clearBoosterPiles(): void {
	boosterPiles.set(new Map());
}

/** Account scope the piles belong to; a pile from another account is not this reader's. */
function currentScope(): string {
	try {
		const { mastodonServerUri, currentUserAccount } = get(auth);
		return `${(mastodonServerUri ?? '').replace(/\/+$/, '')}:${currentUserAccount?.id ?? ''}`;
	} catch {
		return '';
	}
}

let lastScope = currentScope();
try {
	auth.subscribe(() => {
		const scope = currentScope();
		if (scope === lastScope) return;
		lastScope = scope;
		clearBoosterPiles();
	});
} catch {
	// store unavailable, skip
}
