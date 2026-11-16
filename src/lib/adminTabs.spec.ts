/**
 * Admin tabs. The bar and the page read the same module:
 * if these two disagree the Menubar would light one pane while the page
 * renders another, so the assertions here are about that one-to-one mapping,
 * the URL shape (`/admin` never carries a redundant `?tab=accounts`) and the
 * fall-back a stale URL gets.
 */
import { describe, expect, it } from 'vitest';
import {
	ADMIN_TABS,
	DEFAULT_ADMIN_TAB,
	adminPaneTitleRepeatsTab,
	adminTabDef,
	adminTabHref,
	adminTabOf
} from './adminTabs';
import { messages } from './i18n/messages';
import { I18nTags } from './i18n/tags';

describe('admin tabs', () => {
	it('declares two panes with unique ids, params and labels', () => {
		expect(ADMIN_TABS).toHaveLength(2);
		expect(new Set(ADMIN_TABS.map((tab) => tab.id)).size).toBe(2);
		expect(new Set(ADMIN_TABS.map((tab) => tab.labelTag)).size).toBe(2);
		const params = ADMIN_TABS.map((tab) => tab.param).filter((param) => param !== null);
		expect(new Set(params).size).toBe(params.length);
	});

	it('keeps the plain path for the default tab', () => {
		expect(adminTabHref(DEFAULT_ADMIN_TAB)).toBe('/admin');
	});

	it('carries the tab as a query on the one route', () => {
		for (const tab of ADMIN_TABS) {
			const href = adminTabHref(tab.id);
			expect(href.startsWith('/admin')).toBe(true);
			if (tab.param) expect(href).toBe(`/admin?tab=${tab.param}`);
		}
	});

	it('round-trips every tab through its href', () => {
		for (const tab of ADMIN_TABS) {
			const param = new URL(adminTabHref(tab.id), 'http://localhost').searchParams.get('tab');
			expect(adminTabOf(param)).toBe(tab.id);
		}
	});

	it('falls back to the default tab for a missing or unknown value', () => {
		for (const param of [null, undefined, '', 'accounts', 'nope', '../instance', 'features']) {
			expect(adminTabOf(param), String(param)).toBe(DEFAULT_ADMIN_TAB);
		}
	});

	it('throws on an id that is not a tab', () => {
		// @ts-expect-error, a typo at a call site must fail loudly, not silently render Accounts.
		expect(() => adminTabDef('account')).toThrow(/Unknown admin tab/);
	});
});

describe('the retired Features pane', () => {
	it('is gone from the tab set and its strings', () => {
		expect(ADMIN_TABS.map((tab) => tab.id)).toEqual(['accounts', 'instance']);
		expect(messages.en.admin_tab_features).toBeUndefined();
		expect(messages.en.admin_locked_toggle).toBeUndefined();
	});

	it('sends a stale ?tab=features to Accounts', () => {
		expect(adminTabOf('features')).toBe('accounts');
	});
});

describe('admin pane headings', () => {
	const translate = (tag: string): string => (messages.en[tag] ?? tag);

	it('drops the heading that only restates the tab', () => {
		// Accounts renders "Accounts" under a tab that already says Accounts.
		expect(adminPaneTitleRepeatsTab(I18nTags.admin.tab_accounts, 'accounts', translate)).toBe(true);
	});

	it('keeps the headings that say something the tab does not', () => {
		expect(adminPaneTitleRepeatsTab(I18nTags.admin.instance_title, 'instance', translate)).toBe(false);
	});
});
