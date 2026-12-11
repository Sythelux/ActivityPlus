/**
 * The app card.
 *
 * One seam: the built server's HTTP response, which is exactly what a link
 * crawler reads (none of them run JavaScript). Every URL answers with the same
 * card, and `og:image` follows the runtime PUBLIC_ORIGIN.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

const BUILD = new URL('../../build/index.js', import.meta.url).pathname;

function freePort(): Promise<number> {
	return new Promise((resolve, reject) => {
		const srv = createServer();
		srv.listen(0, () => {
			const address = srv.address();
			srv.close(() => (typeof address === 'object' && address ? resolve(address.port) : reject()));
		});
	});
}

async function boot(env: Record<string, string>): Promise<{ base: string; proc: ChildProcess }> {
	if (!existsSync(BUILD)) throw new Error('No build/: run `bun run build` before `bun run test:server`.');
	const port = await freePort();
	const childEnv: NodeJS.ProcessEnv = { ...process.env, PORT: String(port), HOST: '127.0.0.1', ...env };
	if (!('PUBLIC_ORIGIN' in env)) delete childEnv.PUBLIC_ORIGIN;
	const proc = spawn(process.execPath, [BUILD], { env: childEnv, stdio: 'ignore' });
	const base = `http://127.0.0.1:${port}`;
	for (let i = 0; i < 100; i++) {
		try {
			await fetch(base + '/');
			return { base, proc };
		} catch {
			await new Promise((r) => setTimeout(r, 100));
		}
	}
	proc.kill();
	throw new Error('built server did not start');
}

/** `property="og:x"` content, double-quoted form only (what Signal Android matches). */
function og(html: string, property: string): string | undefined {
	const re = new RegExp(`<meta property="${property.replace(/[.:]/g, '\\$&')}" content="([^"]*)"`);
	return html.match(re)?.[1];
}

const DESCRIPTION = 'The social network+ you knew in 2013, now on the Fediverse.';

function expectCard(html: string): void {
	expect(html).toContain('<title>Activity+</title>');
	expect(html).toContain(`<meta name="description" content="${DESCRIPTION}"`);
	expect(og(html, 'og:type')).toBe('website');
	expect(og(html, 'og:site_name')).toBe('Activity+');
	expect(og(html, 'og:title')).toBe('Activity+');
	expect(og(html, 'og:description')).toBe(DESCRIPTION);
	expect(og(html, 'og:image:width')).toBe('1200');
	expect(og(html, 'og:image:height')).toBe('630');
	expect(og(html, 'og:image:alt')).toBeTruthy();
	expect(html).not.toMatch(/<meta[^>]+og:url/);
	expect(html).not.toMatch(/<meta[^>]+twitter:/);
}

describe('with PUBLIC_ORIGIN set', () => {
	let server: { base: string; proc: ChildProcess };
	beforeAll(async () => {
		server = await boot({ PUBLIC_ORIGIN: 'https://plus.example.org' });
	});
	afterAll(() => server?.proc.kill());

	test.each(['/', '/statuses/1', '/settings'])('%s answers with the app card and an absolute image', async (path) => {
		const res = await fetch(server.base + path);
		expect(res.status).toBe(200);
		const html = await res.text();
		expectCard(html);
		expect(og(html, 'og:image')).toBe('https://plus.example.org/og-image.png');
	});

	test('the image is a 1200x630 PNG', async () => {
		const res = await fetch(server.base + '/og-image.png');
		expect(res.status).toBe(200);
		const bytes = new Uint8Array(await res.arrayBuffer());
		expect([...bytes.slice(1, 4)].map((b) => String.fromCharCode(b)).join('')).toBe('PNG');
		const view = new DataView(bytes.buffer);
		expect(view.getUint32(16)).toBe(1200);
		expect(view.getUint32(20)).toBe(630);
	});
});

describe('with PUBLIC_ORIGIN unset', () => {
	let server: { base: string; proc: ChildProcess };
	beforeAll(async () => {
		server = await boot({});
	});
	afterAll(() => server?.proc.kill());

	test('the page still serves the card, with a root-relative image', async () => {
		const res = await fetch(server.base + '/');
		expect(res.status).toBe(200);
		const html = await res.text();
		expectCard(html);
		expect(og(html, 'og:image')).toBe('/og-image.png');
	});
});
