import type { Action } from 'svelte/action';

/**
 * Anchored overlays: portal an overlay (popover / dropdown) to `document.body`
 * and pin it to its trigger with `position: fixed`.
 *
 * Why: a status card's `.flip-inner` uses `transform-style: preserve-3d` and
 * `.flip-front` a transform, so the whole card is a stacking context. Any
 * `z-index` inside it is therefore scoped to the card and can never rise above
 * the next masonry tile, which paints later in DOM order (masonry positions its
 * items absolutely with `z-index: auto`). Portalling to `<body>` removes the
 * card from the picture entirely.
 *
 * Position is recomputed on scroll (capture, so nested scroll containers count),
 * resize, anchor resize, and overlay resize (content that changes size after
 * mount, e.g. a confirm row appearing in a menu).
 */

/** Which horizontal edge of the trigger the overlay lines up with. */
export type AnchoredPlacement = 'bottom-left' | 'bottom-right';

/** Minimal `DOMRect` shape the math needs, keeps the helpers unit-testable. */
export interface AnchoredRect {
	top: number;
	left: number;
	bottom: number;
	right: number;
}

/** Minimal `offsetWidth`/`offsetHeight` pair. */
export interface AnchoredSize {
	width: number;
	height: number;
}

export interface AnchoredPosition {
	top: number;
	left: number;
}

export interface ComputeAnchoredOptions {
	placement: AnchoredPlacement;
	/** Vertical gap between the trigger and the overlay. */
	gap: number;
	viewportWidth: number;
	viewportHeight: number;
	/** Keep this much space from the viewport edges. */
	margin?: number;
}

export const ANCHORED_VIEWPORT_MARGIN = 8;

/**
 * Where to place a `size`-sized overlay relative to the trigger `rect`.
 *
 * Horizontally: flush to the trigger's left (`bottom-left`) or right edge
 * (`bottom-right`), then clamped into the viewport. Vertically: below the
 * trigger, flipped above it when that would overflow the bottom, and only then
 * squeezed back inside.
 */
export function computeAnchoredPosition(
	rect: AnchoredRect,
	size: AnchoredSize,
	options: ComputeAnchoredOptions
): AnchoredPosition {
	const margin = options.margin ?? ANCHORED_VIEWPORT_MARGIN;
	const minLeft = margin;
	const maxLeft = Math.max(minLeft, options.viewportWidth - size.width - margin);

	let left = options.placement === 'bottom-left' ? rect.left : rect.right - size.width;
	left = Math.min(Math.max(left, minLeft), maxLeft);

	let top = rect.bottom + options.gap;
	if (top + size.height > options.viewportHeight - margin) {
		const above = rect.top - options.gap - size.height;
		// Prefer flipping above the trigger; only if that does not fit either do
		// we pin it to the bottom of the viewport.
		top = above >= margin ? above : Math.max(margin, options.viewportHeight - size.height - margin);
	}

	return { top, left };
}

export interface AnchoredActionOptions {
	/** Trigger element getter, re-read on every reposition, so it stays live. */
	anchor: () => HTMLElement | null;
	placement?: AnchoredPlacement;
	gap?: number;
}

/**
 * Svelte action: move `node` to `document.body` and keep it anchored.
 *
 * While no anchor can be resolved the node is left untouched, so a component
 * that renders the overlay before its trigger degrades to its own CSS anchoring
 * instead of parking the overlay at 0,0.
 */
export const anchored: Action<HTMLElement, AnchoredActionOptions> = (node, initial) => {
	let options = initial;
	let active = false;
	let observerTarget: HTMLElement | null = null;

	function position() {
		const anchor = options.anchor();
		if (!anchor || !anchor.isConnected) return;

		if (!active) {
			document.body.appendChild(node);
			active = true;
		}

		const { top, left } = computeAnchoredPosition(
			anchor.getBoundingClientRect(),
			{ width: node.offsetWidth, height: node.offsetHeight },
			{
				placement: options.placement ?? 'bottom-left',
				gap: options.gap ?? 8,
				viewportWidth: window.innerWidth,
				viewportHeight: window.innerHeight
			}
		);

		// Inline styles beat the component's own absolute-anchoring rules.
		node.style.position = 'fixed';
		node.style.top = `${Math.round(top)}px`;
		node.style.left = `${Math.round(left)}px`;
		node.style.right = 'auto';
		node.style.bottom = 'auto';
	}

	// Sizes are read after the overlay renders, so the first placement waits a
	// frame; a zero-size measurement would clamp the overlay to the margin.
	let frame = 0;
	function schedule() {
		if (frame) return;
		frame = requestAnimationFrame(() => {
			frame = 0;
			position();
		});
	}

	const onViewportChange = () => schedule();
	window.addEventListener('resize', onViewportChange, { passive: true });
	// Capture: the page scrolls in nested containers, not just on window.
	window.addEventListener('scroll', onViewportChange, { passive: true, capture: true });

	// The overlay can change size after mount (a confirm row in the card menu)
	// and the anchor can move with it, so watch both.
	const observer = new ResizeObserver(() => schedule());
	observer.observe(node);

	function syncAnchor() {
		const anchor = options.anchor();
		if (anchor && anchor !== observerTarget) {
			observer.disconnect();
			observer.observe(node);
			if (anchor.isConnected) observer.observe(anchor);
			observerTarget = anchor;
		}
	}
	syncAnchor();
	schedule();

	return {
		update(next: AnchoredActionOptions) {
			options = next;
			syncAnchor();
			schedule();
		},
		destroy() {
			if (frame) cancelAnimationFrame(frame);
			observer.disconnect();
			window.removeEventListener('resize', onViewportChange);
			window.removeEventListener('scroll', onViewportChange, true);
			// The node was reparented out of Svelte's DOM range, so Svelte cannot
			// remove it for us.
			node.remove();
			active = false;
		}
	};
};
