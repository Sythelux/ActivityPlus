import { goto } from '$app/navigation';
import type { Entity } from 'megalodon';
import { NotificationTypes } from '$lib/constants';
import { sanitizeHtml } from '$lib/sanitize';

/**
 * Shared notifications logic, ported from the old Vue feature
 * (`src.bak/components/Notifications/` + `emit-notification.ts`). Kept
 * framework-agnostic (no stores, no components) so the notification page,
 * the sidebar panel and the browser-notification emitter all agree on how a
 * notification is described, where it links to and what text it shows.
 */

export interface NotificationDescription {
	/** Material icon name shown next to the verb line. */
	icon: string;
	/** The the old network-flavored verb line, e.g. "plussed your post". */
	line: string;
}

/**
 * Human-readable line (the verb) and an icon per notification type. Uses
 * the old network terminology (Repost, Plus1, Circle) for the classic types for
 * authenticity, mirroring the old per-type Vue cards.
 */
export function describeNotification(n: Entity.Notification): NotificationDescription {
	switch (n.type) {
		case NotificationTypes.MENTION:
			return { icon: 'comment', line: 'mentioned you' };
		case NotificationTypes.REBLOG:
			return { icon: 'repeat', line: 'reposted your post' };
		case NotificationTypes.FAVOURITE:
			return { icon: 'add_circle', line: 'plussed your post' };
		case NotificationTypes.FOLLOW:
			return { icon: 'person_add', line: 'added you to a circle' };
		case NotificationTypes.POLL:
			return { icon: 'poll', line: 'poll ended' };
		case NotificationTypes.STATUS:
			return { icon: 'edit', line: 'posted on your profile' };
		case NotificationTypes.MOVE:
			return n.target
				? { icon: 'swap_horiz', line: `moved to @${n.target.acct}` }
				: { icon: 'swap_horiz', line: 'moved to a new account' };
		default:
			return { icon: 'notifications', line: 'has an update for you' };
	}
}

/**
 * The actor shown for a notification. Nearly every type carries `account`;
 * status-carrying notifications fall back to the status author if absent.
 */
export function actorForNotification(n: Entity.Notification): Entity.Account | null {
	return n.account ?? n.status?.account ?? null;
}

/**
 * Where a notification should take you when clicked: the referenced status
 * detail page, else the actor's profile. `null` when there is nowhere
 * sensible to go (no status, no actor).
 */
export function notificationTargetHref(n: Entity.Notification): string | null {
	if (n.status) return `/statuses/${n.status.id}`;
	const actor = actorForNotification(n);
	if (actor) return `/accounts/${encodeURIComponent(actor.acct)}`;
	return null;
}

/**
 * Strip HTML down to plain, single-spaced text. Used for the Web
 * Notification body, browser notifications cannot render HTML.
 */
export function htmlToText(html: string): string {
	if (typeof document === 'undefined') {
		// SSR fallback: a coarse tag-strip is enough for a notification body.
		return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
	}
	const div = document.createElement('div');
	div.innerHTML = html;
	return (div.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** Sanitized HTML snippet of a status's content (for inline card rendering). */
export function notificationSnippetHtml(status: Entity.Status): string {
	return sanitizeHtml(status.content);
}

/** Plain-text body snippet of a notification's referenced status. */
export function notificationSnippetText(n: Entity.Notification): string {
	return n.status ? htmlToText(n.status.content) : '';
}

/** Plain display name of the actor, with HTML tags stripped. */
export function actorDisplayName(actor: Entity.Account): string {
	return htmlToText(actor.display_name || actor.username);
}

/**
 * Lazily ask the user for permission to show browser notifications.
 * Returns `true` when notifications are allowed afterwards. Must be called
 * from a user gesture (the panel's enable toggle), browsers ignore
 * permission prompts that are not user-initiated.
 */
export async function requestNotificationPermission(): Promise<boolean> {
	if (typeof window === 'undefined' || !('Notification' in window)) return false;
	const permission = await window.Notification.requestPermission();
	return permission === 'granted';
}

/**
 * Show a browser (Web Notifications API) notification for a new
 * notification, ported from the old `emit-notification.ts`: title = actor +
 * verb ("Ada mentioned you"), body = plain-text snippet of the referenced
 * status, icon = the actor's avatar. Clicking it navigates to the relevant
 * status or profile. Silently does nothing when the API is unavailable or
 * permission was not granted.
 */
export function emitBrowserNotification(n: Entity.Notification): void {
	if (typeof window === 'undefined' || !('Notification' in window)) return;
	if (window.Notification.permission !== 'granted') return;

	const actor = actorForNotification(n);
	if (!actor) return;

	const title = `${actorDisplayName(actor)} ${describeNotification(n).line}`;
	const body = notificationSnippetText(n) || undefined;

	let nativeNotification: Notification;
	try {
		nativeNotification = new Notification(title, { body, icon: actor.avatar });
	} catch {
		return;
	}

	nativeNotification.onclick = () => {
		nativeNotification.close();
		const href = notificationTargetHref(n);
		if (href) void goto(href);
	};
}