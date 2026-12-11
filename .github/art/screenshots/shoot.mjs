// Take the wiki screenshots: the built app, signed in to an invented server whose API is answered
// from fixtures.mjs. Nothing leaves the machine.
//
//   bun run build && PORT=4173 node build/index.js &     (from the repo root)
//   cd .github/art/screenshots && bun install && bun shoot.mjs [name ...]
//
// Output: .github/screenshots/<name>.png. CHROME overrides the browser (default: chromium on PATH).
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as fx from './fixtures.mjs';

const APP = process.env.APP ?? 'http://127.0.0.1:4173';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'screenshots');
mkdirSync(OUT, { recursive: true });
const unhandled = new Set();
// The year report's state for the shot being taken: eligible | generating | available | ineligible.
let wrappedState = 'available';

const json = (route, body, status = 200) =>
	route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });

function api(path, params) {
	const limit = Number(params.get('limit') ?? 20);
	const page = (rows) => rows.slice(0, limit);
	const acct = (id) => fx.accounts.find((a) => a.id === id) ?? fx.me;
	const routes = [
		[/^\/api\/v[12]\/instance$/, () => ({ wrapstodon: 2026, uri: fx.HOME, domain: fx.HOME, title: 'Harbor', version: '4.3.2', description: 'An invented server for screenshots.', short_description: '', email: '', urls: { streaming_api: `wss://${fx.HOME}` }, configuration: { statuses: { max_characters: 500, max_media_attachments: 4 }, urls: { streaming: `wss://${fx.HOME}` } }, stats: { user_count: 812, status_count: 40210, domain_count: 2300 }, languages: ['en'], registrations: true, contact_account: fx.accounts[1], rules: [] })],
		[/^\/\.well-known\/nodeinfo$/, () => ({ links: [{ rel: 'http://nodeinfo.diaspora.software/ns/schema/2.0', href: `${fx.ORIGIN}/nodeinfo/2.0` }] })],
		[/^\/nodeinfo\/2\.0$/, () => ({ version: '2.0', software: { name: 'mastodon', version: '4.3.2' }, protocols: ['activitypub'], usage: { users: { total: 812 } }, openRegistrations: true })],
		[/^\/api\/v1\/accounts\/verify_credentials$/, () => fx.me],
		[/^\/api\/v1\/accounts\/relationships$/, () => params.getAll('id[]').concat(params.getAll('id')).map((id) => ({ id, following: Number(id) <= 1011, followed_by: id === '1003' || id === '1005', blocking: false, muting: false, requested: false, domain_blocking: false, showing_reblogs: true, endorsed: false, notifying: false, note: '' }))],
		[/^\/api\/v1\/accounts\/familiar_followers$/, () => []],
		[/^\/api\/v1\/accounts\/(\d+)\/statuses$/, (m) => page(fx.statuses.filter((s) => (s.reblog ?? s).account.id === m[1]))],
		[/^\/api\/v1\/accounts\/(\d+)\/(followers|following)$/, (m) => (m[1] === fx.me.id ? fx.accounts.slice(1, m[2] === 'following' ? 12 : 9) : fx.accounts.slice(6, 15))],
		[/^\/api\/v1\/accounts\/(\d+)\/lists$/, () => fx.lists.slice(0, 1)],
		[/^\/api\/v1\/accounts\/(\d+)$/, (m) => acct(m[1])],
		[/^\/api\/v1\/timelines\/(home|public)$/, () => (params.get('max_id') ? [] : page(fx.statuses))],
		[/^\/api\/v1\/timelines\/list\/(\w+)$/, (m) => (params.get('max_id') ? [] : page(fx.statuses.filter((s) => fx.listMembers[m[1]]?.some((a) => a.id === (s.reblog ?? s).account.id))))],
		[/^\/api\/v1\/timelines\/tag\/(\w+)$/, (m) => page(fx.statuses.filter((s) => s.tags.some((t) => t.name === m[1])))],
		[/^\/api\/v1\/trends\/statuses$/, () => page(fx.statuses.filter((s) => !s.reblog))],
		[/^\/api\/v1\/trends(\/tags)?$/, () => fx.trendTags],
		[/^\/api\/v1\/trends\/links$/, () => fx.trendLinks],
		[/^\/api\/v1\/tags\/(\w+)$/, (m) => fx.trendTags.find((t) => t.name === m[1]) ?? { name: m[1], url: `${fx.ORIGIN}/tags/${m[1]}`, history: [], following: false }],
		[/^\/api\/v1\/followed_tags$/, () => fx.trendTags.slice(0, 2).map((t) => ({ ...t, following: true }))],
		[/^\/api\/v1\/suggestions$/, () => fx.accounts.slice(15, 18)],
		[/^\/api\/v2\/suggestions$/, () => fx.accounts.slice(15, 18).map((account) => ({ source: 'global', sources: ['featured'], account }))],
		[/^\/api\/v1\/directory$/, () => fx.accounts.slice(15, 18)],
		[/^\/api\/v1\/favourites$/, () => fx.statuses.slice(0, 6)],
		[/^\/api\/v1\/lists$/, () => fx.lists],
		[/^\/api\/v1\/lists\/(\w+)\/accounts$/, (m) => fx.listMembers[m[1]] ?? []],
		[/^\/api\/v1\/lists\/(\w+)$/, (m) => fx.lists.find((l) => l.id === m[1])],
		[/^\/api\/v1\/notifications$/, () => page(fx.notifications)],
		[/^\/api\/v1\/markers$/, () => ({ notifications: { last_read_id: 'n5', version: 3, updated_at: new Date().toISOString() } })],
		[/^\/api\/v2\/search$/, () => {
			const q = (params.get('q') ?? '').toLowerCase();
			const words = q.split(/\s+/).filter((w) => w && !w.includes(':') && !w.startsWith('!'));
			const hit = (s) => words.every((w) => s.content.toLowerCase().includes(w));
			const from = /from:@?(\w+)/.exec(q)?.[1];
			const statuses = fx.statuses.filter((s) => !s.reblog && hit(s) && (!from || s.account.username === from));
			return { accounts: fx.accounts.filter((a) => words.some((w) => a.display_name.toLowerCase().includes(w))), statuses, hashtags: fx.trendTags.filter((t) => words.some((w) => t.name.includes(w))) };
		}],
		[/^\/api\/v1\/(preferences|conversations|blocks|mutes|domain_blocks|filters|featured_tags|endorsements|announcements|custom_emojis|follow_requests|bookmarks)$/, () => (path.endsWith('preferences') ? { 'posting:default:visibility': 'public' } : [])],
		[/^\/api\/v2\/filters$/, () => []],
		[/^\/api\/v1\/statuses\/(\w+)\/context$/, () => ({ ancestors: [], descendants: [] })],
		[/^\/api\/v1\/statuses\/(\w+)\/(reblogged|favourited)_by$/, () => fx.accounts.slice(3, 6)],
		[/^\/api\/v1\/annual_reports\/(\d+)\/state$/, () => ({ state: wrappedState })],
		[/^\/api\/v1\/annual_reports\/(\d+)\/(generate|read)$/, () => ({})],
		[/^\/api\/v1\/annual_reports(?:\/(\d+))?$/, () => fx.annualReport],
		[/^\/api\/v1\/push\/subscription$/, () => null],
	];
	for (const [re, fn] of routes) {
		const m = re.exec(path);
		if (m) return fn(m);
	}
	unhandled.add(path);
	return [];
}

const SHOTS = {
	'wrapped-tile': { path: '/', state: 'available' },
	'wrapped-tile-build': { path: '/', state: 'eligible' },
	wrapped: { path: '/wrapped', state: 'available' },
	'wrapped-revealed': { path: '/wrapped', state: 'available', revealed: 2026 },
	'catch-up': { path: '/?catch-up=6h' },
	'catch-up-sorted': {
		path: '/?catch-up=6h',
		act: async (page) => {
			const menus = page.locator('button[aria-haspopup="listbox"]');
			await menus.nth(0).click();
			await page.getByRole('option', { name: 'Density' }).click();
			await page.waitForTimeout(300);
			await menus.nth(1).click();
			await page.getByRole('option', { name: 'Authors' }).click();
		},
	},
	'whats-hot': { path: '/explore/hot' },
	people: { path: '/explore/suggestions' },
	lists: { path: '/lists' },
	search: { path: '/search?q=' + encodeURIComponent('kiln from:noor') },
	notifications: { path: '/notifications' },
	hashtags: {
		path: '/',
		act: async (page) => {
			const tab = page.locator('[class*="bandage"], [class*="tag-tab"]').first();
			await tab.hover().catch(() => {});
			await page.locator('a[href^="/explore/tags/"], button:has-text("#")').first().click().catch(() => {});
		},
	},
};

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium' });
const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1, locale: 'en-GB', timezoneId: 'Europe/Berlin' });
await context.addInitScript(({ origin, me }) => {
	if (localStorage.getItem('accessToken')) return;
	localStorage.setItem('mastodonServerUri', origin);
	localStorage.setItem('clientId', 'screenshot');
	localStorage.setItem('clientSecret', 'screenshot');
	localStorage.setItem('accessToken', 'screenshot');
	localStorage.setItem('code', 'screenshot');
	localStorage.setItem('currentUserAccount', JSON.stringify(me));
	localStorage.setItem('activityLocale', 'en');
}, { origin: fx.ORIGIN, me: fx.me });

await context.route(/^https:\/\/[^/]*\.example\//, (route) => {
	const url = new URL(route.request().url());
	if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
	if (`https://${url.hostname}` === fx.MEDIA && url.pathname.startsWith('/pic/')) {
		const n = Number(url.pathname.split('/').pop().replace('.svg', ''));
		return route.fulfill({ status: 200, contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: fx.picture(n) });
	}
	if (url.hostname !== fx.HOME) return json(route, [], 404);
	if (url.pathname.startsWith('/api/v1/admin/')) return json(route, { error: 'This action is not allowed' }, 403);
	// A full-text server rejects an operator-only status search; the app probes for exactly that.
	if (url.pathname === '/api/v2/search') {
		const q = url.searchParams.get('q') ?? '';
		if (q.trim() && q.trim().split(/\s+/).every((w) => w.includes(':'))) return json(route, { error: 'Validation failed' }, 422);
	}
	return json(route, api(url.pathname, url.searchParams));
});
// No live streaming in screenshots.
await context.routeWebSocket?.(/.*/, (ws) => ws.close());

const wanted = process.argv.slice(2);
for (const [name, shot] of Object.entries(SHOTS)) {
	if (wanted.length && !wanted.includes(name)) continue;
	wrappedState = shot.state ?? 'available';
	const page = await context.newPage();
	page.on('pageerror', (e) => console.error(`[${name}] page error: ${e.message}`));
	if (shot.revealed) {
		// The reveal is remembered per server, account and year (see wrappedReveal.ts).
		await page.addInitScript((key) => localStorage.setItem(key, '1'), `activityWrappedRevealed:${fx.ORIGIN}:${fx.me.id}:${shot.revealed}`);
	}
	await page.goto(APP + shot.path, { waitUntil: 'networkidle' });
	await page.waitForTimeout(1200);
	if (shot.act) {
		await shot.act(page);
		await page.waitForTimeout(900);
	}
	await page.screenshot({ path: join(OUT, `${name}.png`) });
	console.log(`wrote ${name}.png`);
	await page.close();
}
await browser.close();
if (unhandled.size) console.log('unhandled API paths:', [...unhandled].join(' '));
