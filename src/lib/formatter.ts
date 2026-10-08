/**
 * Pure formatting helpers ported from the old Vue app's `moment` usage
 * (`src.bak/components/StatusCard/CardHeader.vue` used
 * `moment(createdAt).fromNow(true)`). No Vue, no moment: plain functions so
 * the Svelte components stay framework-agnostic.
 */

/**
 * Compact relative time, mirroring `moment(...).fromNow(true)` (suffixless):
 * "just now", "5m", "2h", "3d", "2w", "4mo", "1y". Falls back to a medium
 * date once the status is older than a year.
 */
export function getFromNowTime(iso: string): string {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return '';

	const diffSeconds = (Date.now() - date.getTime()) / 1000;

	// Future-dated (clock skew) or under a minute, "just now".
	if (diffSeconds < 60) return 'just now';

	const minutes = Math.floor(diffSeconds / 60);
	if (minutes < 60) return `${minutes}m`;

	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `${hours}h`;

	const days = Math.floor(hours / 24);
	if (days < 7) return `${days}d`;

	const weeks = Math.floor(days / 7);
	if (weeks < 5) return `${weeks}w`;

	const months = Math.floor(days / 30);
	if (months < 12) return `${months}mo`;

	const years = Math.floor(days / 365);
	if (years < 2) return `${years}y`;

	return formatFullDate(iso);
}

/** Full localized date, e.g. "Aug 16, 2026" (medium style). */
export function formatFullDate(iso: string): string {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return '';
	return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

/**
 * Full Fediverse handle for copy-to-clipboard: `acct` when it already carries
 * a host (`user@instance`), else `user@host` derived from the account's
 * profile `url`. Local accounts (bare `acct`) have no remote host: the url
 * still carries the instance domain, so this is the "full handle" people
 * paste elsewhere.
 */
export function fullFediverseHandle(acct: string, url: string): string {
	const bare = acct.startsWith('@') ? acct.slice(1) : acct;
	if (bare.includes('@')) return bare;
	try {
		const host = new URL(url).host;
		if (host) return `${bare}@${host}`;
	} catch {
		// unparseable url, fall through to the bare handle
	}
	return bare;
}

/** Compact large numbers for counters: 1.2K, 3.4M, else the plain number. */
export function formatCompactNumber(n: number): string {
	if (n >= 1_000_000) {
		const v = n / 1_000_000;
		return `${v >= 10 ? Math.round(v) : v.toFixed(1)}M`;
	}
	if (n >= 1_000) {
		const v = n / 1_000;
		return `${v >= 10 ? Math.round(v) : v.toFixed(1)}K`;
	}
	return String(n);
}