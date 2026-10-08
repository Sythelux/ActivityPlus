/**
 * Normalized entity store (request-architecture §3, minimal pass).
 *
 * One copy of each `Status` / `Account`, keyed by id. Timelines and the
 * stream feed it; views read from it first so an already-seen status needs
 * no `getStatus` when opened (detail page fetches context only).
 *
 * Additive by design: writers call `upsert*` alongside their existing local
 * state: nothing reads reactively yet except the detail page's instant
 * paint. Mutation write-back (favourite/boost/edit patching every card) is
 * the follow-up once subscribers exist.
 *
 * Contract: entries are SHARED references: never mutate a stored object in
 * place; replace it via `upsert*`. Maps are capped (insertion-order eviction)
 * so long sessions cannot grow without bound.
 */
import type { Entity } from 'megalodon';

const STATUS_CAP = 500;
const ACCOUNT_CAP = 500;

const statuses = new Map<string, Entity.Status>();
const accounts = new Map<string, Entity.Account>();

function cap(map: Map<string, unknown>, limit: number): void {
	while (map.size > limit) {
		const oldest = map.keys().next();
		if (oldest.done) break;
		map.delete(oldest.value);
	}
}

function unwrap(status: Entity.Status): Entity.Status {
	return status.reblog ?? status;
}

/** Store a status and its embedded accounts (reblog wrapper + original). */
export function upsertStatus(status: Entity.Status): void {
	if (!status?.id) return;
	statuses.delete(status.id);
	statuses.set(status.id, status);
	const target = unwrap(status);
	if (target.id !== status.id) {
		statuses.delete(target.id);
		statuses.set(target.id, target);
	}
	upsertAccount(status.account);
	upsertAccount(target.account);
	for (const s of [status, target]) {
		for (const m of s.mentions ?? []) {
			// Mentions are partial accounts, only fill gaps, never overwrite.
			if (m?.id && !accounts.has(m.id)) accounts.set(m.id, m as Entity.Account);
		}
	}
	cap(statuses, STATUS_CAP);
}

/** Store many statuses (timeline pages, context, tag pools). */
export function upsertStatuses(list: Entity.Status[]): void {
	for (const s of list) upsertStatus(s);
}

/** Store a full account (embedded arrivals cover most popovers/tiles). */
export function upsertAccount(account: Entity.Account): void {
	if (!account?.id) return;
	accounts.delete(account.id);
	accounts.set(account.id, account);
	cap(accounts, ACCOUNT_CAP);
}

/** Synchronous read, `undefined` on a miss (caller fetches). */
export function getStatus(id: string): Entity.Status | undefined {
	return statuses.get(id);
}

/** Synchronous account read, `undefined` on a miss. */
export function getAccount(id: string): Entity.Account | undefined {
	return accounts.get(id);
}

/** Drop everything (logout / account switch). */
export function clearEntities(): void {
	statuses.clear();
	accounts.clear();
}
