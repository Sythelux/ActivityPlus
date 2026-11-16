/**
 * Scope and window-step decisions for a catch-up.
 *
 * Pure: no DOM, no storage. `$lib/stores/catchUpWindow` remembers the chosen
 * step; `CatchUpWindowControl` draws it. This module owns what a route means
 * as a scope, and what the three steps of the window are.
 *
 * A list (`list:<id>`) is caught up through the list's own timeline, read by
 * the same source as the other scopes. The server already answers "posts by
 * the people in this list" with the same cutoff walk, which avoids guessing
 * list membership client-side from home rows (a member list is paged and can
 * change), and keeps one crawl per visit, bounded by the same page budget.
 */
import type { CatchUpScope, CatchUpWindow } from './model';

/** The fixed ends of the window control. */
export const CATCH_UP_LOW: CatchUpWindow = '1h';
export const CATCH_UP_HIGH: CatchUpWindow = '12h';

/** Which of the three positions a step is. The stored value, not the hours. */
export type CatchUpStep = 'low' | 'mid' | 'high';
export const CATCH_UP_STEPS: readonly CatchUpStep[] = ['low', 'mid', 'high'];

/**
 * The scope a pathname catches up on, or null where there is no tab set that
 * carries the action. `/lists/<id>/manage` and the `/lists` index are not
 * streams, so they have none.
 */
export function scopeOfPath(pathname: string): CatchUpScope | null {
	const path = pathname.replace(/\/+$/, '') || '/';
	if (path === '/') return 'home';
	if (path === '/local') return 'local';
	if (path === '/public') return 'public';
	const list = /^\/lists\/([^/]+)$/.exec(path);
	if (list) return `list:${decodeURIComponent(list[1])}`;
	return null;
}

/** The list id of a list scope, or null for the other scopes. */
export function listIdOfScope(scope: CatchUpScope): string | null {
	return scope.startsWith('list:') ? scope.slice('list:'.length) : null;
}

/** The hours a step stands for, given the configured middle. */
export function windowForStep(step: CatchUpStep, middleHours: number): CatchUpWindow {
	if (step === 'low') return CATCH_UP_LOW;
	if (step === 'high') return CATCH_UP_HIGH;
	return `${middleHours}h` as CatchUpWindow;
}

/** The three windows, in order: 1h, the middle, 12h. */
export function windowSteps(middleHours: number): CatchUpWindow[] {
	return CATCH_UP_STEPS.map((step) => windowForStep(step, middleHours));
}

/**
 * Which step a window is. A middle of 1 or 12 makes two steps equal; the
 * first match wins, so the ends stay the ends. Null for a window the control
 * does not offer (an old or hand-edited URL): it is still honoured, no step
 * shows as selected.
 */
export function stepOfWindow(window: CatchUpWindow, middleHours: number): CatchUpStep | null {
	const order: CatchUpStep[] = ['low', 'high', 'mid'];
	return order.find((step) => windowForStep(step, middleHours) === window) ?? null;
}

export function isCatchUpStep(value: unknown): value is CatchUpStep {
	return value === 'low' || value === 'mid' || value === 'high';
}

/** Remembered steps by scope: one entry per list, so lists never share. */
export type RememberedSteps = Partial<Record<string, CatchUpStep>>;

/** Parse the stored JSON; anything malformed is an empty memory. */
export function parseRememberedSteps(raw: string | null): RememberedSteps {
	if (!raw) return {};
	try {
		const data: unknown = JSON.parse(raw);
		if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
		const out: RememberedSteps = {};
		for (const [scope, step] of Object.entries(data)) if (isCatchUpStep(step)) out[scope] = step;
		return out;
	} catch {
		return {};
	}
}

/** The window to open a scope with: its remembered step, else the middle. */
export function initialWindow(
	remembered: RememberedSteps,
	scope: CatchUpScope,
	middleHours: number
): CatchUpWindow {
	return windowForStep(remembered[scope] ?? 'mid', middleHours);
}
