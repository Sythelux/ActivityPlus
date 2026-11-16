/**
 * Admin tabs: the two panes above `/admin`.
 *
 * Admin is a Workspace page, so it navigates the way Settings does. The tabs
 * are query params on the one route (`/admin?tab=instance`), the Notifications
 * precedent, which keeps the 48px Menubar bar and the content offset fixed and
 * costs no navigation to switch a pane. `/admin` is the default tab and never
 * carries `?tab=accounts`, so the canonical URL stays short.
 *
 * Pure (no stores, no Svelte) so the shell, the page and the spec can share it.
 */
import { I18nTags } from '$lib/i18n/tags';

export type AdminTabId = 'accounts' | 'instance';

export interface AdminTabDef {
	id: AdminTabId;
	/** I18n tag for the tab label. */
	labelTag: string;
	/** `?tab=` value; `null` for the default tab, which keeps the plain path. */
	param: string | null;
}

/**
 * Tab order: people first, then the instance they are on. There is no third
 * "Features" pane: the registration switches belong to the instance, and the
 * lock-account switch is the signed-in user's own (Settings > Posting), so
 * nothing real was left for it. A stale `?tab=features` falls back to Accounts.
 */
export const ADMIN_TABS: readonly AdminTabDef[] = [
	{ id: 'accounts', labelTag: I18nTags.admin.tab_accounts, param: null },
	{ id: 'instance', labelTag: I18nTags.admin.tab_instance, param: 'instance' }
];

/** The tab with no `?tab=` value. */
export const DEFAULT_ADMIN_TAB: AdminTabId = 'accounts';

export function adminTabDef(id: AdminTabId): AdminTabDef {
	const def = ADMIN_TABS.find((tab) => tab.id === id);
	if (!def) throw new Error(`Unknown admin tab "${id}"`);
	return def;
}

/** The href a tab links to; the default tab is the route itself. */
export function adminTabHref(id: AdminTabId): string {
	const { param } = adminTabDef(id);
	return param ? `/admin?tab=${param}` : '/admin';
}

/**
 * The tab a `?tab=` value means. Unknown, missing and empty values all fall
 * back to the default: a hand-edited or stale URL still shows a real pane
 * rather than a blank one under a tab that cannot be selected.
 */
export function adminTabOf(param: string | null | undefined): AdminTabId {
	if (!param) return DEFAULT_ADMIN_TAB;
	const match = ADMIN_TABS.find((tab) => tab.param === param);
	return match ? match.id : DEFAULT_ADMIN_TAB;
}

/**
 * True when a pane's card heading says only what the Menubar tab already says,
 * so the page must not render it as a second visible title. `STYLE_GUIDE`
 * forbids the redundant title and Settings' `[category]` pane already keeps its
 * heading in the tree but out of sight for this reason.
 *
 * The comparison is by resolved label, not by a per-pane flag: a heading earns
 * its place by saying something the tab does not ("Instance settings", "Feature
 * toggles"), and a locale whose wording brings the two together hides it there
 * too. `translate` is passed in so this module stays pure.
 */
export function adminPaneTitleRepeatsTab(
	headingTag: string,
	tab: AdminTabId,
	translate: (tag: string) => string
): boolean {
	return translate(headingTag) === translate(adminTabDef(tab).labelTag);
}
