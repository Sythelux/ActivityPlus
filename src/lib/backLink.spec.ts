import { describe, expect, it } from 'vitest';
import { safeBackPath, withBack } from './backLink';

describe('safeBackPath', () => {
	it('keeps an in-app path with its query', () => {
		expect(safeBackPath('/lists/7?catch-up=1h', '/lists')).toBe('/lists/7?catch-up=1h');
	});
	it('falls back when absent', () => {
		expect(safeBackPath(null, '/lists')).toBe('/lists');
		expect(safeBackPath('', '/lists')).toBe('/lists');
	});
	it('refuses anything that could leave the app', () => {
		for (const bad of ['//evil.example', 'https://evil.example', 'javascript:alert(1)', '/\\evil', 'lists']) {
			expect(safeBackPath(bad, '/lists')).toBe('/lists');
		}
	});
});

describe('withBack', () => {
	it('round-trips through the query string', () => {
		const href = withBack('/lists/7/manage', '/lists/7?catch-up=1h');
		const back = new URL(href, 'http://app.test').searchParams.get('back');
		expect(safeBackPath(back, '/lists')).toBe('/lists/7?catch-up=1h');
	});
	it('appends to an existing query', () => {
		expect(withBack('/x?a=1', '/y')).toBe('/x?a=1&back=%2Fy');
	});
});
