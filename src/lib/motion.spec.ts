/**
 * Motion seam: the module is pure tokens plus one environment query, so this
 * suite asserts what a caller can observe, whether stillness was asked for
 * (from either source), and that the ladder keeps its ordering. No literal
 * duration dumps: tuning a number must not break a test.
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
	COMPOSER_MORPH_MS,
	DROPDOWN_FADE_MS,
	FLIP_MS,
	MEDIA_CLOSE_MS,
	MEDIA_SWAP_MS,
	MENU_MS,
	PRESS_MS,
	SETTLE_MS,
	SHEET_MS,
	prefersReducedMotion
} from './motion';

const env = globalThis as unknown as { window?: unknown; document?: unknown };

/** Pretend to be a browser with (or without) each reduced-motion source. */
function stubBrowser({ os, app }: { os: boolean; app: boolean }): void {
	env.window = {
		matchMedia: (query: string) => ({ matches: os && query.includes('reduce'), media: query })
	};
	env.document = {
		documentElement: { classList: { contains: (name: string) => app && name === 'reduce-motion' } }
	};
}

afterEach(() => {
	delete env.window;
	delete env.document;
});

describe('prefersReducedMotion', () => {
	it('is true from the OS query alone', () => {
		stubBrowser({ os: true, app: false });
		expect(prefersReducedMotion()).toBe(true);
	});

	it('is true from the app setting alone', () => {
		stubBrowser({ os: false, app: true });
		expect(prefersReducedMotion()).toBe(true);
	});

	it('is true when both are on', () => {
		stubBrowser({ os: true, app: true });
		expect(prefersReducedMotion()).toBe(true);
	});

	it('is false when neither is on', () => {
		stubBrowser({ os: false, app: false });
		expect(prefersReducedMotion()).toBe(false);
	});

	it('is false outside a browser (SSR)', () => {
		expect(prefersReducedMotion()).toBe(false);
	});
});

describe('the stamp ladder', () => {
	it('grows with the distance travelled', () => {
		expect(PRESS_MS).toBeLessThan(MENU_MS);
		expect(MENU_MS).toBeLessThan(SHEET_MS);
	});

	it('leaves faster than it arrives', () => {
		expect(MEDIA_CLOSE_MS).toBeLessThan(SHEET_MS);
		expect(MEDIA_SWAP_MS).toBeLessThan(MEDIA_CLOSE_MS);
	});

	it('acknowledges a press within the press step', () => {
		expect(SETTLE_MS).toBeGreaterThan(PRESS_MS);
		expect(SETTLE_MS).toBeLessThanOrEqual(MENU_MS * 2);
	});

	it('names the measured dropdown fade as the menu step', () => {
		expect(MENU_MS).toBe(DROPDOWN_FADE_MS);
	});

	it('stays below the measured sharebox morph and card flip', () => {
		expect(SHEET_MS).toBeLessThan(COMPOSER_MORPH_MS);
		expect(SHEET_MS).toBeLessThan(FLIP_MS);
	});
});
