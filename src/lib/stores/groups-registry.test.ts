// Manual harness (vitest not yet wired per AGENTS.md). Exported for a future
// runner; naming matches the other `*.test.ts` files in this repo.
//
// Covers the durable known-groups registry of issue #61 slice 1: the
// `activityplus.groups.registry.v1:` key, that a remembered group survives
// being read back (no TTL), that `forgetGroup` removes it, that a corrupt
// payload reads as empty instead of throwing, and that the prune gate only
// fires on a COMPLETE follow-list walk. `reconcileRegistry` is pure, so the
// gate is asserted directly; the persistence half runs against a localStorage
// stub because the test environment is not the browser.
import type { Entity } from 'megalodon';
import { auth, type OAuthState } from '$lib/stores/auth';
import { groupAcctKey } from '$lib/api/groups';
import {
	rememberGroup,
	forgetGroup,
	getKnownGroups,
	reconcileRegistry,
	getRejectedCandidates,
	rememberRejectedCandidates
} from './groups';

const SERVER = 'https://example.social';
const ACCOUNT_ID = 'user-1';
const OTHER_ACCOUNT_ID = 'user-2';
const REGISTRY_PREFIX = 'activityplus.groups.registry.v1:';
const REGISTRY_KEY = `${REGISTRY_PREFIX}${SERVER}:${ACCOUNT_ID}`;
const REJECTED_PREFIX = 'activityplus.groups.recheckRejected.v1:';
const REJECTED_KEY = `${REJECTED_PREFIX}${SERVER}:${ACCOUNT_ID}`;

function account(id: string, acct = `group-${id}@pawb.social`): Entity.Account {
	return { id, acct, username: acct.split('@')[0], display_name: acct } as unknown as Entity.Account;
}

/**
 * Minimal localStorage over a Map, enough for the registry read/write path.
 * `defineProperty` (not assignment) because some runtimes expose
 * `localStorage` as a getter-only global.
 */
function installStorage(): () => void {
	const map = new Map<string, string>();
	const host = globalThis as { localStorage?: Storage };
	const descriptor = Object.getOwnPropertyDescriptor(host, 'localStorage');
	const stub = {
		get length() {
			return map.size;
		},
		clear: () => map.clear(),
		getItem: (key: string) => map.get(key) ?? null,
		key: (index: number) => [...map.keys()][index] ?? null,
		removeItem: (key: string) => void map.delete(key),
		setItem: (key: string, value: string) => void map.set(key, value)
	} as unknown as Storage;
	Object.defineProperty(host, 'localStorage', {
		value: stub,
		configurable: true,
		writable: true
	});
	return () => {
		if (descriptor) Object.defineProperty(host, 'localStorage', descriptor);
		else delete host.localStorage;
	};
}

/**
 * Sign in a fake owner (no network: `setState` instead of `setServerUri`,
 * which fires SNS detection). Switching account also exercises the store's
 * owner-change reset, which clears the session Map before re-hydrating.
 */
function signIn(accountId: string): void {
	auth.setState({
		clientId: '',
		clientSecret: '',
		accessToken: 'test-token',
		tokenScope: 'read',
		code: '',
		mastodonServerUri: SERVER,
		currentUserAccount: account(accountId, `me@${SERVER.replace('https://', '')}`)
	} satisfies OAuthState);
}

export async function testRegistryPersistsWithoutTtl(): Promise<void> {
	const restore = installStorage();
	try {
		signIn(ACCOUNT_ID);

		// A Pleroma group on a Mastodon home server: the follow list never
		// flags it, so the registry is the ONLY way it reaches My groups.
		rememberGroup(account('g1'));
		const raw = localStorage.getItem(REGISTRY_KEY);
		if (!raw) throw new Error(`rememberGroup must persist under ${REGISTRY_KEY}`);
		const stored = JSON.parse(raw) as Entity.Account[];
		if (!Array.isArray(stored) || stored.length !== 1) throw new Error('one group remembered');
		if (stored[0].id !== 'g1') throw new Error(`wrong id persisted: ${stored[0].id}`);
		if (!getKnownGroups().some((group) => group.id === 'g1')) {
			throw new Error('rememberGroup must also update the live store copy');
		}

		// A second remembered group accumulates rather than replaces.
		rememberGroup(account('g2'));
		const grown = JSON.parse(localStorage.getItem(REGISTRY_KEY) ?? '[]') as Entity.Account[];
		if (grown.length !== 2) throw new Error(`expected 2 remembered, got ${grown.length}`);

		// Leaving a group removes it from the durable registry, so a reload
		// cannot resurrect it (AC: "Leaving a group removes it").
		forgetGroup('g1');
		const left = JSON.parse(localStorage.getItem(REGISTRY_KEY) ?? '[]') as Entity.Account[];
		if (left.some((group) => group.id === 'g1')) {
			throw new Error('forgetGroup must drop the id from the registry');
		}
		if (!left.some((group) => group.id === 'g2')) {
			throw new Error('forgetGroup must not touch other groups');
		}
		if (getKnownGroups().some((group) => group.id === 'g1')) {
			throw new Error('forgetGroup must drop the id from the live store');
		}

		// Emptying the registry removes the key rather than storing "[]".
		forgetGroup('g2');
		if (localStorage.getItem(REGISTRY_KEY) !== null) {
			throw new Error('an emptied registry must remove its key');
		}

		// A reload equivalent: the registry is read back for a fresh owner with
		// no TTL, so an old entry still counts.
		rememberGroup(account('g3'));
		signIn(OTHER_ACCOUNT_ID);
		signIn(ACCOUNT_ID);
		const hydrated = getKnownGroups();
		if (!hydrated.some((group) => group.id === 'g3')) {
			throw new Error('the registry must survive an owner switch (no TTL)');
		}

		// A corrupt payload must read as empty, never throw on boot.
		localStorage.setItem(`${REGISTRY_PREFIX}${SERVER}:${OTHER_ACCOUNT_ID}`, '{not json');
		forgetGroup('g3');
		signIn(OTHER_ACCOUNT_ID);
		if (getKnownGroups().length !== 0) {
			throw new Error('a corrupt registry must read as empty');
		}
	} finally {
		restore();
	}
}

export async function testRegistryPruneGate(): Promise<void> {
	const g1 = account('g1');
	const g2 = account('g2');
	const followed = {
		ids: new Set(['g1']),
		accts: new Set([groupAcctKey('group-g1@pawb.social', null)])
	};

	// Incomplete walk (page cap hit): the registry is kept VERBATIM. A capped
	// walk never reached g2, so pruning it would delete a live group.
	const capped = reconcileRegistry([g1, g2], followed, false);
	if (capped.length !== 2) throw new Error(`incomplete walk must keep the registry, got ${capped.length}`);
	if (!capped.some((group) => group.id === 'g2')) {
		throw new Error('incomplete walk must not prune an unreached group');
	}

	// Complete walk: the follow list is authoritative, g2 is gone.
	const complete = reconcileRegistry([g1, g2], followed, true);
	if (complete.length !== 1) throw new Error(`complete walk must prune, got ${complete.length}`);
	if (complete[0].id !== 'g1') throw new Error('the kept group must survive the prune');

	// An empty complete walk prunes everything, a user who left every group.
	if (reconcileRegistry([g1], { ids: new Set(), accts: new Set() }, true).length !== 0) {
		throw new Error('an empty complete walk must empty the registry');
	}

	// The input array is not mutated, the store hands its own copy around.
	const original = [g1, g2];
	reconcileRegistry(original, followed, true);
	if (original.length !== 2) throw new Error('reconcileRegistry must not mutate its input');
}

/**
 * Regression: the prune gate must survive an id it cannot match.
 *
 * `rememberGroup` takes whatever the caller resolved. A WebFinger-resolved
 * group (tier 2, and everything tier 3's "Re-check" finds) carries the
 * ActivityPub **actor URI** as its `id`, `https://pawb.social/c/gamedev`
 * while `/api/v1/accounts/:id/following` only ever answers with the server's
 * numeric id. An `id`-only match therefore erased every such group on the next
 * `loadGroups()`, from the store AND from the persisted registry: the ACs
 * "groups joined in-app persist across reload" and "a Pleroma-family group
 * followed from a Mastodon home server still appears" both fail, and Re-check
 * deletes its own results. The handle is the spelling both sources agree on.
 */
export async function testRegistryPruneKeepsWebfingerAccounts(): Promise<void> {
	const webfinger = account('https://pawb.social/c/gamedev', 'gamedev@pawb.social');
	const numeric = {
		ids: new Set(['4242']),
		accts: new Set([groupAcctKey('gamedev@pawb.social', null)])
	};

	const kept = reconcileRegistry([webfinger], numeric, true);
	if (kept.length !== 1) {
		throw new Error(
			`a WebFinger-resolved group must survive a complete prune, kept ${kept.length}, its actor URI never appears in the follow list`
		);
	}
	if (kept[0].id !== webfinger.id) throw new Error('the wrong entry survived the prune');

	// Case and a leading `@` are spelling, not identity: @GameDev@Pawb.Social is
	// the same account as gamedev@pawb.social.
	const shouty = account('https://pawb.social/c/GameDev', '@GameDev@Pawb.Social');
	if (reconcileRegistry([shouty], numeric, true).length !== 1) {
		throw new Error('acct matching must ignore case and a leading @');
	}

	// A LOCAL group: Mastodon reports a local account as a bare `username` with
	// no domain, while the WebFinger path always builds `name@domain`. Matching
	// on the raw handle would call those two different accounts and delete the
	// group from the most common configuration there is.
	const local = account('https://mastodon.example/users/me', 'me@mastodon.example');
	const localFollow = {
		ids: new Set(['7']),
		accts: new Set([groupAcctKey('me', 'mastodon.example')])
	};
	if (reconcileRegistry([local], localFollow, true, 'mastodon.example').length !== 1) {
		throw new Error('a local acct must be qualified with the home server before matching');
	}
	// …and with no home host there is nothing to qualify it with, so the entry
	// is dropped rather than silently matched against nothing.
	//
	// The fixture here must be the DOMAIN-LESS half of that sentence. A
	// fully-qualified `me@mastodon.example` needs no home host to be matched
	// it is already the same handle the follow list reported, so keeping it is
	// correct, and asserting otherwise would re-introduce the data loss this
	// whole test exists to prevent. `key('@gamedev', null) === 'gamedev@'`
	// (twelve lines below) pins the spelling that makes the two distinguishable.
	const bareLocal = account('https://mastodon.example/users/me', 'me');
	if (reconcileRegistry([bareLocal], localFollow, true, null).length !== 0) {
		throw new Error('an unqualifiable acct must not survive on a technicality');
	}

	// A group that really was left is still pruned.
	const left = account('https://pawb.social/c/books', 'books@pawb.social');
	if (reconcileRegistry([left], numeric, true).length !== 0) {
		throw new Error('an unfollowed group must still be pruned');
	}

	// An entry with no usable handle must never match another junk entry.
	const junk = { id: 'x', acct: '', username: '' } as unknown as Entity.Account;
	if (reconcileRegistry([junk], { ids: new Set(), accts: new Set(['']) }, true).length !== 0) {
		throw new Error('two empty accts must not count as a match');
	}
}

export function testGroupAcctKeyNormalisation(): void {
	const key = (acct: string | null, home: string | null = null) => groupAcctKey(acct, home);
	if (key('gamedev@pawb.social') !== key('@GameDev@Pawb.Social')) {
		throw new Error('case and a leading @ must not change the key');
	}
	if (key('  gamedev@pawb.social  ') !== key('gamedev@pawb.social')) {
		throw new Error('surrounding whitespace must not change the key');
	}
	if (key('gamedev@pawb.social') === key('gamedev@lemmy.world')) {
		throw new Error('two different domains must not share a key');
	}
	if (key('gamedev', 'pawb.social') !== key('gamedev@pawb.social')) {
		throw new Error('a bare username must be qualified with the home server');
	}
	if (key('@gamedev', null) !== 'gamedev@') {
		throw new Error('with no home host a bare username keeps an empty domain');
	}
	if (key('', null) !== '' || key(null, null) !== '' || key('@', null) !== '') {
		throw new Error('an unusable handle must key to the empty string');
	}
}

/**
 * Covers the Re-check rejection cache (the fix for "Re-check never makes
 * progress"): without remembering a conclusive "not a group" answer, the probe
 * cap refills from the front of the follow list every click and can never
 * reach anything past the first `RECHECK_PROBE_CAP` non-group accounts.
 */
export async function testRecheckRejectedCandidatesPersist(): Promise<void> {
	const restore = installStorage();
	try {
		signIn(ACCOUNT_ID);

		if (getRejectedCandidates().size !== 0) throw new Error('a fresh owner has no rejected handles');

		rememberRejectedCandidates(['alice@example.social', 'bob@example.social']);
		const raw = localStorage.getItem(REJECTED_KEY);
		if (!raw) throw new Error(`rememberRejectedCandidates must persist under ${REJECTED_KEY}`);
		const stored = JSON.parse(raw) as string[];
		if (stored.length !== 2) throw new Error(`expected 2 rejected handles, got ${stored.length}`);

		const rejected = getRejectedCandidates();
		if (!rejected.has('alice@example.social') || !rejected.has('bob@example.social')) {
			throw new Error('both rejected handles must read back');
		}

		// A second call accumulates, not replaces: each Re-check run adds to the
		// same durable set so the window keeps moving forward.
		rememberRejectedCandidates(['carol@example.social']);
		const grown = getRejectedCandidates();
		if (grown.size !== 3) throw new Error(`expected 3 accumulated handles, got ${grown.size}`);
		if (!grown.has('alice@example.social')) throw new Error('accumulating must not drop earlier entries');

		// No TTL: it must survive an owner round-trip, same as the groups registry.
		signIn(OTHER_ACCOUNT_ID);
		if (getRejectedCandidates().size !== 0) {
			throw new Error('the rejected set is per-owner, not shared across accounts');
		}
		signIn(ACCOUNT_ID);
		if (getRejectedCandidates().size !== 3) {
			throw new Error('the rejected set must survive an owner switch (no TTL)');
		}

		// A corrupt payload must read as empty, never throw.
		localStorage.setItem(REJECTED_KEY, '{not json');
		if (getRejectedCandidates().size !== 0) {
			throw new Error('a corrupt rejected-set payload must read as empty');
		}

		// An empty call is a no-op, not a reset.
		localStorage.setItem(REJECTED_KEY, JSON.stringify(['dana@example.social']));
		rememberRejectedCandidates([]);
		if (getRejectedCandidates().size !== 1) {
			throw new Error('calling with no new handles must not clear the existing set');
		}
	} finally {
		restore();
	}
}
