/**
 * Spec for the per-family clear-all mapping. The point of these
 * cases is that the label and the effect never disagree: a family that deletes
 * nothing must not be offered as "Clear all".
 */
import { describe, expect, it } from 'vitest';
import { clearAllCapability, isDestructive } from './notificationActions';

describe('clearAllCapability', () => {
	it('deletes on the families that implement notifications/clear', () => {
		expect(clearAllCapability('mastodon')).toBe('clear');
		expect(clearAllCapability('gotosocial')).toBe('clear');
		expect(clearAllCapability('pleroma')).toBe('clear');
		expect(clearAllCapability('friendica')).toBe('clear');
	});

	it('is mark-all-read on Firefish, never "clear"', () => {
		// megalodon's dismissNotifications posts /api/notifications/mark-all-as-read
		// there; offering it as a destructive clear would be a lie.
		expect(clearAllCapability('firefish')).toBe('mark-read');
	});

	it('is unavailable on Pixelfed, which has no endpoint', () => {
		expect(clearAllCapability('pixelfed')).toBe('none');
	});

	it('only treats a real deletion as destructive', () => {
		expect(isDestructive('clear')).toBe(true);
		expect(isDestructive('mark-read')).toBe(false);
		expect(isDestructive('none')).toBe(false);
	});
});
