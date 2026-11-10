import { describe, expect, test } from 'vitest';
import type { Entity } from 'megalodon';
import { spanColumns } from './spans';

function status(content: string, ratios: number[] = [], reblog = false): Entity.Status {
	const inner = {
		content,
		reblog: null,
		media_attachments: ratios.map((r) => ({ type: 'image', meta: { original: { width: r * 100, height: 100 } } }))
	};
	return (reblog ? { content: '', media_attachments: [], reblog: inner } : inner) as unknown as Entity.Status;
}
const text = (n: number) => `<p>${'a'.repeat(n)}</p>`;

describe('spanColumns', () => {
	test('short plain text is 1 wide', () => expect(spanColumns(status(text(499)))).toBe(1));
	test('500 chars is 2 wide, markup not counted', () => expect(spanColumns(status(text(500)))).toBe(2));
	test('3000 chars is 3 wide', () => expect(spanColumns(status(text(3000)))).toBe(3));
	test('one 3:1 image is 3 wide', () => expect(spanColumns(status('', [3]))).toBe(3));
	test('one 2:1 image alone stays 1 wide', () => expect(spanColumns(status('', [2]))).toBe(1));
	test('two images with a 2:1 one are 2 wide', () => expect(spanColumns(status('', [2, 1]))).toBe(2));
	test('a boost is measured by the boosted post', () => expect(spanColumns(status(text(600), [], true))).toBe(2));
});
