// Manual harness (vitest not yet wired, see src/lib/api/tagInsights.test.ts).
// Covers the pure placement math behind the `anchored` portal action: the part
// that decides where the popover / card menu lands relative to its trigger.
import {
	computeAnchoredPosition,
	ANCHORED_VIEWPORT_MARGIN,
	type AnchoredRect,
	type AnchoredSize
} from './anchored';

/** Trigger spanning 400px down a 1000px-tall viewport, flush to the left edge. */
const TRIGGER: AnchoredRect = { top: 100, left: 20, bottom: 140, right: 220 };
const OVERLAY: AnchoredSize = { width: 320, height: 200 };
const VIEWPORT = { viewportWidth: 1000, viewportHeight: 1000 };

function place(overrides: Partial<typeof VIEWPORT> = {}, trigger = TRIGGER, size = OVERLAY) {
	return computeAnchoredPosition(trigger, size, {
		placement: 'bottom-left',
		gap: 8,
		...VIEWPORT,
		...overrides
	});
}

export async function testBelowTriggerByDefault(): Promise<void> {
	const bottomLeft = place();
	if (bottomLeft.top !== TRIGGER.bottom + 8) throw new Error('expected overlay below the trigger');
	if (bottomLeft.left !== TRIGGER.left) throw new Error('bottom-left must align to the trigger left edge');

	const bottomRight = computeAnchoredPosition(TRIGGER, OVERLAY, {
		placement: 'bottom-right',
		gap: 4,
		...VIEWPORT
	});
	if (bottomRight.left !== TRIGGER.right - OVERLAY.width) {
		throw new Error('bottom-right must align to the trigger right edge');
	}
	if (bottomRight.top !== TRIGGER.bottom + 4) throw new Error('gap must be honoured');
}

export async function testFlipsAboveWhenItWouldOverflowTheBottom(): Promise<void> {
	// Trigger near the bottom: below does not fit, above does.
	const lowTrigger: AnchoredRect = { top: 800, left: 20, bottom: 840, right: 220 };
	const flipped = place({}, lowTrigger);
	if (flipped.top !== lowTrigger.top - 8 - OVERLAY.height) {
		throw new Error('expected the overlay to flip above the trigger');
	}
}

export async function testPinsToBottomWhenNeitherSideFits(): Promise<void> {
	// A short viewport: neither below nor above the trigger fits, so the overlay
	// is pinned to the bottom edge instead of hanging out of the page.
	const pinned = place({ viewportHeight: 300 });
	if (pinned.top !== 300 - OVERLAY.height - ANCHORED_VIEWPORT_MARGIN) {
		throw new Error('expected the overlay pinned to the viewport bottom');
	}
}

export async function testClampsHorizontally(): Promise<void> {
	// Trigger starting 2px from the left edge.
	const offLeft = place({}, { top: 100, left: 2, bottom: 140, right: 202 });
	if (offLeft.left !== ANCHORED_VIEWPORT_MARGIN) throw new Error('expected left clamp');

	// Trigger flush to the right edge: the overlay would hang past it.
	const offRight = place({}, { top: 100, left: 780, bottom: 140, right: 980 });
	if (offRight.left !== 1000 - OVERLAY.width - ANCHORED_VIEWPORT_MARGIN) {
		throw new Error('expected right clamp');
	}
}

export async function testClampNeverPushesTheOverlayOffTheLeftEdge(): Promise<void> {
	// An overlay wider than the viewport still starts at the margin rather than
	// a negative left, so at least its first column stays visible.
	const wide = place({ viewportWidth: 200 }, TRIGGER, { width: 480, height: 200 });
	if (wide.left !== ANCHORED_VIEWPORT_MARGIN) throw new Error('expected margin, not a negative left');
}

export async function testCustomMargin(): Promise<void> {
	const custom = computeAnchoredPosition(
		{ top: 100, left: 2, bottom: 140, right: 202 },
		OVERLAY,
		{ placement: 'bottom-left', gap: 8, ...VIEWPORT, margin: 20 }
	);
	if (custom.left !== 20) throw new Error('expected the caller margin to be honoured');
}
