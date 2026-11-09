import type { SNSType } from '$lib/api/detect';

/**
 * What "clear all notifications" actually does on each server family.
 *
 * The button cannot be one label everywhere, because the endpoint behind it is
 * not one thing everywhere:
 *
 * - `clear`: `POST /api/v1/notifications/clear` deletes every notification
 *   row. Mastodon, GoToSocial, Pleroma/Akkoma (and Friendica, which maps the
 *   same route).
 * - `mark-read`: Firefish's megalodon adapter sends `mark-all-as-read`: the
 *   rows stay, the unread state goes. Presenting that as "Clear all" would be a
 *   lie about a destructive action, so it gets its own label.
 * - `none`: Pixelfed does not implement the endpoint at all. Hidden, not shown
 *   and failing: a button that always errors is worse than no button.
 *
 * Pure and separate from the components so the mapping is asserted in a spec
 * instead of discovered in production.
 */
export type ClearAllCapability = 'clear' | 'mark-read' | 'none';

export function clearAllCapability(sns: SNSType): ClearAllCapability {
	switch (sns) {
		case 'mastodon':
		case 'gotosocial':
		case 'pleroma':
		case 'friendica':
			return 'clear';
		case 'firefish':
			return 'mark-read';
		case 'pixelfed':
		default:
			return 'none';
	}
}

/** Confirmation copy: what the action will do, in the user's terms. */
export function isDestructive(capability: ClearAllCapability): boolean {
	return capability === 'clear';
}
