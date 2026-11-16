import { describe, expect, it } from 'vitest';
import {
	ANCHORED_VIEWPORT_MARGIN as M,
	computeAnchoredPosition,
	type AnchoredPlacement,
	type AnchoredRect
} from './anchored';

const VIEW = { viewportWidth: 1000, viewportHeight: 800 };
const SIZE = { width: 320, height: 200 };

function place(rect: AnchoredRect, placement: AnchoredPlacement, size = SIZE, view = VIEW) {
	return computeAnchoredPosition(rect, size, { placement, gap: 8, ...view });
}

describe('computeAnchoredPosition', () => {
	const trigger: AnchoredRect = { top: 100, left: 20, bottom: 140, right: 220 };

	it('opens below, flush to the chosen edge', () => {
		expect(place(trigger, 'bottom-left')).toEqual({ top: 148, left: 20 });
		expect(place({ ...trigger, left: 400, right: 600 }, 'bottom-right')).toEqual({ top: 148, left: 280 });
	});

	it('flips above when the bottom would overflow', () => {
		const low = { top: 700, left: 20, bottom: 740, right: 220 };
		expect(place(low, 'bottom-left').top).toBe(700 - 8 - SIZE.height);
	});

	it('pins inside the viewport when neither side fits', () => {
		expect(place(trigger, 'bottom-left', SIZE, { ...VIEW, viewportHeight: 300 }).top).toBe(300 - SIZE.height - M);
	});

	it('clamps horizontally on both edges', () => {
		expect(place({ ...trigger, left: 1, right: 100 }, 'bottom-right').left).toBe(M);
		expect(place({ ...trigger, left: 900, right: 990 }, 'bottom-left').left).toBe(1000 - SIZE.width - M);
	});

	describe('overlay-left (list picker over the profile cover)', () => {
		it('sits on the trigger corner when there is room', () => {
			expect(place(trigger, 'overlay-left')).toEqual({ top: 100, left: 20 });
		});

		it('grows upward from the trigger bottom near the viewport bottom', () => {
			const low = { top: 700, left: 20, bottom: 740, right: 220 };
			const tall = { width: 220, height: 300 };
			expect(place(low, 'overlay-left', tall).top).toBe(740 - 300);
		});

		it('never leaves the viewport even for a tall overlay', () => {
			const low = { top: 700, left: 20, bottom: 740, right: 220 };
			const top = place(low, 'overlay-left', { width: 220, height: 790 }).top;
			expect(top).toBeGreaterThanOrEqual(M);
		});
	});
});
