/**
 * Admin-flag cache keys (request-budget Fix 4).
 *
 * Leaf module: no imports: so both `api/admin.ts` and `stores/auth.ts`
 * can share the prefix without a circular import (`admin.ts` already
 * imports the auth store).
 */
export const ADMIN_FLAG_PREFIX = 'activityplus.adminFlag.v1';

export function adminFlagKey(server: string, accountId: string): string {
	return `${ADMIN_FLAG_PREFIX}:${server}:${accountId}`;
}

/** Remove every cached admin flag (logout / token refresh wash the grant). */
export function clearAdminFlagCache(): void {
	if (typeof localStorage === 'undefined') return;
	try {
		const doomed: string[] = [];
		for (let i = 0; i < localStorage.length; i += 1) {
			const key = localStorage.key(i);
			if (key?.startsWith(ADMIN_FLAG_PREFIX)) doomed.push(key);
		}
		for (const key of doomed) localStorage.removeItem(key);
	} catch {
		// storage blocked, nothing to clear
	}
}
