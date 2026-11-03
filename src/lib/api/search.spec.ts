/**
 * Cancelling a superseded search.
 *
 * The box debounces and numbers its runs, so a stale answer can never paint
 * over a newer one; what it never did was stop the stale REQUEST. A signal now
 * reaches this seam: a query cancelled before it starts sends nothing at all,
 * and one cancelled mid-flight stops the caller waiting on it.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { searchAbortedError, searchFediverse } from './search';

afterEach(() => vi.unstubAllGlobals());

describe('searchFediverse cancellation', () => {
	it('sends nothing when the signal is already aborted', async () => {
		const fetchMock = vi.fn();
		vi.stubGlobal('fetch', fetchMock);
		const controller = new AbortController();
		controller.abort();

		const outcome = searchFediverse('cats', { signal: controller.signal });

		await expect(outcome).rejects.toThrow(/superseded/);
		await expect(outcome).rejects.toHaveProperty('name', 'AbortError');
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('names the rejection so a caller can ignore it', () => {
		expect(searchAbortedError()).toHaveProperty('name', 'AbortError');
	});
});
