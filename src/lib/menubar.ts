/**
 * Menubar items.
 *
 * A tab set is mostly links: the home stream filters, a profile's panes, a
 * place's panes, a workspace's categories, a set of query tabs. A
 * tab set may also end with an **action**, one control that opens a surface
 * rather than navigating. The Settings strip's magnifier is the first user of
 * it (it opens the cross-category search); Groups, Places and Events may adopt
 * the same trailing action for their own filters.
 *
 * The type lives here rather than in the component so the shell, the root
 * layout and the spec describe a tab set the same way. Nothing in here is
 * Settings-specific: an action is "a control that opens a surface", and which
 * surface is entirely the caller's `onselect`.
 */

/** One navigable tab. */
export interface MenubarLink {
	/** Discriminator; omitted links are links. */
	kind?: 'link';
	label: string;
	href: string;
	icon?: string;
	/** Greyed out (opacity 40) instead of hidden; `title` explains why. */
	disabled?: boolean;
	title?: string;
}

/**
 * A trailing control that opens a surface instead of navigating.
 *
 * `label` is its accessible name and tooltip. `icon` is what the bar shows,
 * a magnifier has no room for words, and an action without an icon renders
 * the label as its face.
 */
export interface MenubarAction {
	kind: 'action';
	/** Stable id, unique inside its tab set: the tab set's `{#each}` key. */
	id: string;
	label: string;
	icon?: string;
	title?: string;
	/** Draw the label beside the icon (a verb needs words; a magnifier does not). */
	labelled?: boolean;
	/** The action is a toggle and is on: `aria-pressed` and the active mark. */
	pressed?: boolean;
	/** Opens the surface this action names. */
	onselect: () => void;
}

export type MenubarItem = MenubarLink | MenubarAction;

export function isMenubarAction(item: MenubarItem): item is MenubarAction {
	return item.kind === 'action';
}

/**
 * The `{#each}` key for one item. Links key on their href (the bar's long-
 * standing rule: a duplicated href is a hard `each_key_duplicate` crash), and
 * actions on a namespaced id, so an action can never collide with a link.
 */
export function menubarItemKey(item: MenubarItem): string {
	return isMenubarAction(item) ? `action:${item.id}` : item.href;
}

/** The items that own an href; an action never takes part in active matching. */
export function menubarLinks(items: readonly MenubarItem[]): MenubarLink[] {
	return items.filter((item): item is MenubarLink => !isMenubarAction(item));
}

/** The trailing actions, in declaration order (the bar renders them last). */
export function menubarActions(items: readonly MenubarItem[]): MenubarAction[] {
	return items.filter(isMenubarAction);
}
