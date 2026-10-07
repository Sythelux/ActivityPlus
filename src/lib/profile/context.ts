import { getContext, setContext } from 'svelte';
import type { Entity } from 'megalodon';

/**
 * Profile page shared state. The `/accounts/[acct]` layout fetches the account
 * once and hands it to the tab routes (Posts · About · Photos · Videos) through
 * Svelte context, so switching tabs never re-resolves the account.
 *
 * The object is built with getters over the layout's `$state` variables, so the
 * values stay reactive for consumers while the handle itself is stable.
 */
export interface ProfileState {
	/** The profiled account, or null while loading / on error. */
	readonly account: Entity.Account | null;
	/** Relationship between the signed-in user and this account (null for self). */
	readonly relationship: Entity.Relationship | null;
	/** True when the profile belongs to the signed-in user. */
	readonly isCurrentUser: boolean;
	/** True while the account is being fetched. */
	readonly loading: boolean;
	/** Load error message, or null. */
	readonly error: string | null;
	/** Accounts this account follows (subset, best-effort; loaded lazily). */
	readonly following: Entity.Account[];
	/** Accounts following this account (subset, best-effort; loaded lazily). */
	readonly followers: Entity.Account[];
	/** True while the following/followers subset is loading. */
	readonly peopleLoading: boolean;
	/** The signed-in user's local-only mute list state for this account. */
	readonly isMuted: boolean;
	/** True while a follow/unfollow request is in flight. */
	readonly followBusy: boolean;
	/** Follow/unfollow error message, or null. */
	readonly followError: string | null;
	toggleFollow(): Promise<void>;
	toggleMute(): void;
	/** Fetch the following/followers subsets once (sidebar / About only). */
	ensurePeople(): void;
	/** Open the avatar/cover photo picker (owner). */
	openPhotoPicker(mode: 'avatar' | 'cover'): void;
}

const PROFILE_KEY = Symbol('activityplus.profile');

/** Store the profile state in context (layout init only). */
export function setProfileState(state: ProfileState): ProfileState {
	return setContext(PROFILE_KEY, state);
}

/** Read the profile state from context (tab routes). */
export function getProfileState(): ProfileState {
	return getContext<ProfileState>(PROFILE_KEY);
}
