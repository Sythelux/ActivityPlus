/**
 * Menubar items. A tab set may now end with an action, so
 * the pieces both the component and the root layout depend on are pinned here:
 * the key an action gets (it must not be `undefined`, or every action in a set
 * collides), and the fact that an action takes no part in active-href matching.
 */
import { describe, expect, it } from 'vitest';
import {
	isMenubarAction,
	menubarActions,
	menubarItemKey,
	menubarLinks,
	type MenubarAction,
	type MenubarLink
} from './menubar';

const link: MenubarLink = { label: 'Posts', href: '/accounts/a/posts' };
const otherLink: MenubarLink = { label: 'Photos', href: '/accounts/a/photos' };
const action: MenubarAction = {
	kind: 'action',
	id: 'settings-search',
	label: 'Search settings',
	icon: 'search',
	onselect: () => {}
};

describe('menubarItemKey', () => {
	it('keys a link on its href', () => {
		expect(menubarItemKey(link)).toBe('/accounts/a/posts');
		expect(menubarItemKey(link)).not.toBe(menubarItemKey(otherLink));
	});

	it('namespaces an action so it cannot collide with a link', () => {
		expect(menubarItemKey(action)).toBe('action:settings-search');
		// Two actions in one set must differ even with the same label.
		expect(menubarItemKey({ ...action, id: 'other' })).not.toBe(menubarItemKey(action));
	});

	it('never produces an empty or undefined key', () => {
		for (const item of [link, otherLink, action]) {
			expect(menubarItemKey(item).length).toBeGreaterThan(0);
		}
	});
});

describe('isMenubarAction', () => {
	it('separates an action from a link, including a link without `kind`', () => {
		expect(isMenubarAction(action)).toBe(true);
		expect(isMenubarAction(link)).toBe(false);
		expect(isMenubarAction({ ...link, kind: 'link' })).toBe(false);
	});
});

describe('menubarLinks', () => {
	it('drops the actions and keeps the order', () => {
		expect(menubarLinks([link, action, otherLink])).toEqual([link, otherLink]);
	});

	it('leaves a set with no action untouched', () => {
		expect(menubarLinks([link, otherLink])).toHaveLength(2);
	});
});

describe('menubarActions', () => {
	it('keeps only the actions, in declaration order', () => {
		const second = { ...action, id: 'second' };
		expect(menubarActions([link, action, otherLink, second])).toEqual([action, second]);
	});

	it('is empty for a plain tab set', () => {
		expect(menubarActions([link, otherLink])).toEqual([]);
	});
});
