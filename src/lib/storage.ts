/**
 * One-time localStorage key migration.
 *
 * Copies the first old key that has a value to `newKey` (only when `newKey`
 * is still empty), then removes the old keys, so a renamed setting keeps the
 * user's choice. Safe to call on every start: once migrated it is a no-op.
 * Browser-only; does nothing during SSR or when storage is unavailable.
 */
export function migrateStorageKey(newKey: string, oldKeys: readonly string[]): void {
	if (typeof localStorage === 'undefined') return;
	try {
		if (localStorage.getItem(newKey) === null) {
			for (const key of oldKeys) {
				const value = localStorage.getItem(key);
				if (value !== null) {
					localStorage.setItem(newKey, value);
					break;
				}
			}
		}
		for (const key of oldKeys) localStorage.removeItem(key);
	} catch {
		// Storage blocked (private mode, quota), keep the defaults.
	}
}
