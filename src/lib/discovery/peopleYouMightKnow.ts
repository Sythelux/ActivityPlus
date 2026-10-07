import type { Entity } from 'megalodon';

/**
 * "People you might know", pure ranking for Discover's people widget.
 *
 * Candidates are accounts the viewer does NOT follow yet, drawn from:
 *   - friends of friends: who the viewer's seeds (mutuals first) follow
 *   - followers the viewer hasn't followed back
 *
 * Order: past interactions first (the viewer replied to / boosted / faved
 * their posts or mentioned them), then how many of the viewer's seeds follow
 * them, then "follows you". No network here, the loader in
 * `$lib/api/discovery` gathers the inputs.
 */

/** Weights per interaction kind (a reply says more than a fave). */
export const INTERACTION_WEIGHTS = {
	reply: 3,
	mention: 2,
	reblog: 2,
	favourite: 1
} as const;

export interface PeopleInputs {
	meId: string;
	following: Entity.Account[];
	followers: Entity.Account[];
	/** The viewer's own recent statuses (replies, boosts, mentions). */
	myStatuses: Entity.Status[];
	/** Statuses the viewer favourited recently. */
	favourites: Entity.Status[];
	/** Who each seed follows, keyed by seed account id. */
	seedFollowing: Map<string, Entity.Account[]>;
}

export interface PersonSuggestion {
	account: Entity.Account;
	interaction: number;
	/** Number of the viewer's seeds that follow this account. */
	mutuals: number;
	followsYou: boolean;
}

/** Interaction score per account id from the viewer's own activity. */
export function interactionScores(
	myStatuses: Entity.Status[],
	favourites: Entity.Status[],
	meId: string
): Map<string, number> {
	const scores = new Map<string, number>();
	const bump = (id: string | null | undefined, weight: number): void => {
		if (!id || id === meId) return;
		scores.set(id, (scores.get(id) ?? 0) + weight);
	};
	for (const status of myStatuses) {
		if (status.reblog) {
			bump(status.reblog.account.id, INTERACTION_WEIGHTS.reblog);
			continue;
		}
		bump(status.in_reply_to_account_id, INTERACTION_WEIGHTS.reply);
		for (const mention of status.mentions ?? []) {
			if (mention.id !== status.in_reply_to_account_id) bump(mention.id, INTERACTION_WEIGHTS.mention);
		}
	}
	for (const status of favourites) bump(status.account.id, INTERACTION_WEIGHTS.favourite);
	return scores;
}

/**
 * Seeds whose following lists are worth fetching: mutuals first, then the
 * rest of the following, each group ordered by interaction.
 */
export function pickSeeds(
	following: Entity.Account[],
	followers: Entity.Account[],
	scores: Map<string, number>,
	limit: number
): Entity.Account[] {
	const followerIds = new Set(followers.map((a) => a.id));
	return [...following]
		.sort((a, b) => {
			const mutualDiff = Number(followerIds.has(b.id)) - Number(followerIds.has(a.id));
			if (mutualDiff !== 0) return mutualDiff;
			return (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0);
		})
		.slice(0, limit);
}

export function rankPeopleYouMightKnow(inputs: PeopleInputs, limit = 6): PersonSuggestion[] {
	const { meId, following, followers, myStatuses, favourites, seedFollowing } = inputs;
	const scores = interactionScores(myStatuses, favourites, meId);
	const followingIds = new Set(following.map((a) => a.id));
	const followerIds = new Set(followers.map((a) => a.id));
	const excluded = (account: Entity.Account): boolean =>
		account.id === meId || followingIds.has(account.id);

	const byId = new Map<string, PersonSuggestion>();
	const candidate = (account: Entity.Account): PersonSuggestion => {
		let entry = byId.get(account.id);
		if (!entry) {
			entry = {
				account,
				interaction: scores.get(account.id) ?? 0,
				mutuals: 0,
				followsYou: followerIds.has(account.id)
			};
			byId.set(account.id, entry);
		}
		return entry;
	};

	for (const accounts of seedFollowing.values()) {
		for (const account of accounts) {
			if (!excluded(account)) candidate(account).mutuals++;
		}
	}
	for (const account of followers) {
		if (!excluded(account)) candidate(account);
	}

	return [...byId.values()]
		.filter((s) => !s.account.moved && !s.account.suspended)
		.sort(
			(a, b) =>
				b.interaction - a.interaction ||
				b.mutuals - a.mutuals ||
				Number(b.followsYou) - Number(a.followsYou)
		)
		.slice(0, limit);
}
