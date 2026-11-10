/**
 * How many columns a status wants to cover.
 *
 * 3: >= 3000 chars plain text OR any image >= 3:1 aspect ratio
 * 2: >= 500 chars plain text OR (>= 2 images AND any >= 2:1 aspect ratio)
 * 1: everything else
 *
 * Answers in the packer's unit (columns); the plan clamps it to the grid.
 */
import type { Entity } from 'megalodon';

function stripHtml(html: string): string {
	return html.replace(/<[^>]*>/g, '');
}

export function spanColumns(status: Entity.Status): number {
	const target = status.reblog ?? status;
	const textLen = stripHtml(target.content).length;
	const images = target.media_attachments.filter((m) => m.type === 'image');
	const ratioAtLeast = (r: number) =>
		images.some((m) => {
			const o = m.meta?.original;
			return o?.width != null && o.height != null && o.width / o.height >= r;
		});

	if (textLen >= 3000 || ratioAtLeast(3)) return 3;
	if (textLen >= 500 || (images.length >= 2 && ratioAtLeast(2))) return 2;
	return 1;
}
