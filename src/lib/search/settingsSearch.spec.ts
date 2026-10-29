import { describe, expect, it } from 'vitest';
import { NotificationTypes } from '$lib/constants';
import {
	SHOW_THEME_PICKER,
	SETTINGS_CATEGORIES,
	SETTINGS_GROUPS,
	SETTINGS_ROWS,
	NOTIFICATION_GROUPS,
	buildSettingsSearchIndex,
	categoriesWithMatches,
	categoryOfRow,
	isSettingsCategory,
	matchSettingsRows,
	notificationRowId,
	rowIdsOfGroup,
	settingsCategory,
	settingsGroup
} from './settingsSearch';

/**
 * Structure and search behaviour of the Settings page (issue #107).
 *
 * These guard the mapping the panes rely on: a row in an unknown group, or a
 * category that renders no rows, is a silent dead pane. The tag catalog is
 * covered by `messages.spec.ts`; here the translator is the identity, which
 * keeps the tests about the structure rather than about English wording.
 */
const identity = (tag: string): string => tag;

describe('categories', () => {
	it('keeps the decided order and ids', () => {
		expect(SETTINGS_CATEGORIES.map((category) => category.id)).toEqual([
			'account',
			'posting',
			'appearance',
			'timeline',
			'notifications',
			'lists',
			'services',
			'about'
		]);
	});

	it('marks only Services as advanced', () => {
		const advanced = SETTINGS_CATEGORIES.filter((category) => category.advanced);
		expect(advanced.map((category) => category.id)).toEqual(['services']);
	});

	it('recognises its own ids and nothing else', () => {
		for (const category of SETTINGS_CATEGORIES) {
			expect(isSettingsCategory(category.id)).toBe(true);
		}
		expect(isSettingsCategory('muted')).toBe(false);
		expect(isSettingsCategory('')).toBe(false);
	});

	it('throws for an unknown category rather than rendering an empty pane', () => {
		// @ts-expect-error: deliberately outside the union
		expect(() => settingsCategory('nope')).toThrow(/Unknown settings category/);
	});
});

describe('groups and rows', () => {
	it('resolves every row group and its category', () => {
		for (const row of SETTINGS_ROWS) {
			expect(settingsGroup(row.group), `group of ${row.id}`).toBeDefined();
			expect(SETTINGS_CATEGORIES.map((category) => category.id)).toContain(
				categoryOfRow(row)
			);
		}
	});

	it('gives every group a declared category', () => {
		for (const group of SETTINGS_GROUPS) {
			expect(isSettingsCategory(group.category), group.id).toBe(true);
		}
	});

	it('gives every category at least one row, so no pane is empty', () => {
		for (const category of SETTINGS_CATEGORIES) {
			const rows = SETTINGS_ROWS.filter((row) => categoryOfRow(row) === category.id);
			expect(rows.length, category.id).toBeGreaterThan(0);
		}
	});

	it('gives every group at least one row', () => {
		for (const group of SETTINGS_GROUPS) {
			expect(rowIdsOfGroup(group.id).length, group.id).toBeGreaterThan(0);
		}
	});

	it('uses unique row ids', () => {
		const ids = SETTINGS_ROWS.map((row) => row.id);
		expect(new Set(ids).size).toBe(ids.length);
	});
});

describe('notification table', () => {
	it('has 9 types under 4 subheadings', () => {
		expect(NOTIFICATION_GROUPS).toHaveLength(4);
		expect(NOTIFICATION_GROUPS.flatMap((group) => group.items)).toHaveLength(9);
	});

	it('covers every notification type exactly once', () => {
		const types = NOTIFICATION_GROUPS.flatMap((group) => group.items.map((item) => item.type));
		expect(types.sort()).toEqual([...Object.values(NotificationTypes)].sort());
	});

	it('indexes one row per type under the types group', () => {
		const rows = SETTINGS_ROWS.filter((row) => row.group === 'notifications.types');
		expect(rows.map((row) => row.id).sort()).toEqual(
			NOTIFICATION_GROUPS.flatMap((group) =>
				group.items.map((item) => notificationRowId(item.type))
			).sort()
		);
	});

	it('only claims a push alert for types the server can send', () => {
		const pushed = NOTIFICATION_GROUPS.flatMap((group) => group.items)
			.filter((item) => item.push)
			.map((item) => item.push);
		expect(pushed.sort()).toEqual(['favourite', 'follow', 'mention', 'poll', 'reblog']);
	});
});

describe('search index', () => {
	it('has one entry per row', () => {
		const index = buildSettingsSearchIndex(identity);
		expect(index.size).toBe(SETTINGS_ROWS.length);
	});

	it('includes the theme row only while the picker renders', () => {
		const index = buildSettingsSearchIndex(identity);
		expect(index.has('appearance.theme')).toBe(SHOW_THEME_PICKER);
	});

	it('folds a notification subheading into its items', () => {
		const index = buildSettingsSearchIndex(identity);
		const groupWithWords = NOTIFICATION_GROUPS.find((group) => group.keywordsTag);
		const item = groupWithWords?.items[0];
		expect(item).toBeDefined();
		if (!groupWithWords || !item) return;
		expect(index.get(notificationRowId(item.type))).toContain(groupWithWords.keywordsTag ?? '');
	});
});

describe('matching', () => {
	const index = buildSettingsSearchIndex(identity);

	it('is inactive (null) for an empty or punctuation-only query', () => {
		expect(matchSettingsRows(index, '')).toBeNull();
		expect(matchSettingsRows(index, '   ')).toBeNull();
		expect(matchSettingsRows(index, '+')).toBeNull();
	});

	it('finds a row by a word of its label', () => {
		const visible = matchSettingsRows(index, 'visibility');
		expect(visible).not.toBeNull();
		expect(visible?.has('posting.default_visibility')).toBe(true);
		expect(visible?.has('about.version')).toBe(false);
	});

	it('keeps every row of a category whose name matches', () => {
		const visible = matchSettingsRows(index, 'appearance');
		expect(visible).not.toBeNull();
		const appearanceRows = SETTINGS_ROWS.filter((row) => categoryOfRow(row) === 'appearance');
		expect(appearanceRows.length).toBeGreaterThan(1);
		for (const row of appearanceRows) {
			expect(visible?.has(row.id), row.id).toBe(true);
		}
	});

	it('returns an empty set, not null, when nothing matches', () => {
		const visible = matchSettingsRows(index, 'zzzzzz');
		expect(visible).not.toBeNull();
		expect(visible?.size).toBe(0);
	});

	it('lists only hit categories, in nav order', () => {
		const visible = matchSettingsRows(index, 'visibility');
		if (!visible) throw new Error('expected an active query');
		const categories = categoriesWithMatches(visible);
		expect(categories).toEqual(['posting']);
		const navOrder = SETTINGS_CATEGORIES.map((category) => category.id);
		expect(categories).toEqual(navOrder.filter((id) => categories.includes(id)));
	});
});
