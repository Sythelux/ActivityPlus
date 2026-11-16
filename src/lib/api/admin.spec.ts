/**
 * The admin adapter per server family. Fixtures are the shapes the
 * servers' own source produces (GoToSocial `AdminAccountInfo`, Mastodon
 * `REST::Admin::AccountSerializer`, Akkoma `AdminAPI.AccountView`), plus
 * the live GoToSocial 0.22.1 instance reply that exposed the form bug.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const state = vi.hoisted(() => ({ sns: 'gotosocial', calls: [] as { url: string; init: RequestInit }[], replies: [] as unknown[], link: null as string | null }));

vi.mock('svelte/store', async (orig) => {
	const real = await orig<typeof import('svelte/store')>();
	return { ...real, get: (store: unknown) => (store as { __v?: unknown }).__v ?? real.get(store as never) };
});
vi.mock('$lib/stores/auth', () => ({
	auth: { __v: { mastodonServerUri: 'https://gts.example.org', accessToken: 'tok', currentUserAccount: null }, subscribe: () => () => {} }
}));
vi.mock('./index', () => ({ appCall: vi.fn() }));
vi.mock('./detect', async () => {
	const real = await vi.importActual<typeof import('./detect')>('./detect').catch(() => null);
	return {
		getSNSSync: () => state.sns,
		supportsAdmin: (sns: string) => sns !== 'pixelfed',
		...(real ? {} : {})
	};
});
vi.mock('./http', () => ({
	noteBudgetHeaders: () => {},
	gateFetch: async (url: string, init: RequestInit) => {
		state.calls.push({ url, init });
		const body = state.replies.shift();
		if (body instanceof Error) return new Response(body.message, { status: 500 });
		return new Response(body === undefined ? null : JSON.stringify(body), {
			status: body === undefined ? 204 : 200,
			headers: state.link ? { Link: state.link } : {}
		});
	}
}));

import {
	accountMatches,
	adminCapabilities,
	adminFamilyOf,
	buildAccountsRequest,
	buildInstancePatch,
	listAdminAccounts,
	loadInstanceSettings,
	nextCursorFromLink,
	nextFromLinkPage,
	roleFromMastodon,
	setAccountRole,
	setAccountSuspended,
	toAdminAccount,
	toInstanceSettings,
	updateInstance,
	type AdminAccount
} from './admin';

beforeEach(() => {
	state.sns = 'gotosocial';
	state.calls = [];
	state.replies = [];
	state.link = null;
});

const gtsAdminRow = {
	id: '01H',
	username: 'syd',
	domain: null,
	email: 'syd@example.org',
	role: { id: 'admin', name: 'admin', color: '', permissions: '65535', highlighted: true },
	confirmed: true,
	approved: true,
	disabled: false,
	silenced: false,
	suspended: false,
	account: { id: '01H', acct: 'syd', display_name: 'Syd', avatar: 'https://gts.example.org/a.png', locked: true, bot: false }
};

const mastodonModeratorRow = {
	id: '7',
	username: 'mod',
	domain: null,
	role: { id: 3, name: 'Moderator', color: '', permissions: '1308', highlighted: true },
	suspended: false,
	account: { id: '7', acct: 'mod', display_name: '', avatar: 'https://m.example/m.png', locked: false }
};

const mastodonEveryoneRow = {
	id: '8',
	username: 'plain',
	domain: null,
	role: { id: -99, name: '', color: '', permissions: '0', highlighted: false },
	account: { id: '8', acct: 'plain', display_name: 'Plain', avatar: 'u', locked: false }
};

const remoteRow = {
	id: 'r1',
	username: 'bob',
	domain: 'other.social',
	role: { id: 'user', name: 'user', permissions: '0' },
	suspended: false,
	account: { id: 'r1', acct: 'bob@other.social', display_name: 'Bob', avatar: 'b', locked: false }
};

const pleromaRow = {
	id: 'AbC',
	nickname: 'alice',
	display_name: 'Alice',
	avatar: 'https://p.example/a.png',
	local: true,
	is_active: true,
	roles: { admin: false, moderator: true },
	actor_type: 'Person',
	url: 'https://p.example/users/alice'
};

describe('toAdminAccount', () => {
	it('reads the GoToSocial/Mastodon admin shape, not a flat account', () => {
		const row = toAdminAccount(gtsAdminRow, 'gotosocial', 'gts.example.org');
		expect(row).toMatchObject({
			id: '01H',
			username: 'syd',
			domain: null,
			handle: '@syd',
			displayName: 'Syd',
			avatar: 'https://gts.example.org/a.png',
			role: 'admin',
			locked: true,
			suspended: false,
			system: false
		});
		// Never an object where text is expected.
		expect(typeof row.role).toBe('string');
	});

	it('names a remote account @user@domain and gives it no staff role', () => {
		const row = toAdminAccount(remoteRow, 'mastodon');
		expect(row.handle).toBe('@bob@other.social');
		expect(row.domain).toBe('other.social');
		expect(row.role).toBe('user');
	});

	it('maps a Mastodon moderator role by permission bits and falls back to the username for a blank name', () => {
		const row = toAdminAccount(mastodonModeratorRow, 'mastodon');
		expect(row.role).toBe('moderator');
		expect(row.displayName).toBe('mod');
		expect(toAdminAccount(mastodonEveryoneRow, 'mastodon').role).toBe('user');
	});

	it('reads the Pleroma/Akkoma users shape', () => {
		const row = toAdminAccount(pleromaRow, 'pleroma');
		expect(row).toMatchObject({ id: 'AbC', key: 'alice', handle: '@alice', role: 'moderator', suspended: false, domain: null });
		const remote = toAdminAccount({ ...pleromaRow, nickname: 'bob@other.social', local: false, roles: { admin: false, moderator: false } }, 'pleroma');
		expect(remote.handle).toBe('@bob@other.social');
		expect(remote.domain).toBe('other.social');
		expect(remote.role).toBe('user');
		expect(toAdminAccount({ ...pleromaRow, is_active: false }, 'pleroma').suspended).toBe(true);
		expect(toAdminAccount({ ...pleromaRow, roles: { admin: true, moderator: true } }, 'pleroma').role).toBe('admin');
	});

	it('marks server plumbing instead of dropping it', () => {
		const actor = (username: string, domain: string | null) => toAdminAccount({ ...remoteRow, username, domain }, 'gotosocial', 'gts.example.org');
		expect(actor('instance.actor', 'lemmy.world').system).toBe(true);
		expect(actor('internal.fetch', 'pleroma.site').system).toBe(true);
		expect(actor('gts.example.org', null).system).toBe(true);
		expect(actor('gts.example.org', 'elsewhere.net').system).toBe(false);
		expect(toAdminAccount({ ...pleromaRow, nickname: 'relay', actor_type: 'Application' }, 'pleroma').system).toBe(true);
	});

	it('survives an empty or odd row without throwing', () => {
		expect(toAdminAccount(null, 'mastodon').handle).toBe('@');
		expect(toAdminAccount(undefined, 'pleroma').role).toBe('user');
	});
});

describe('roleFromMastodon', () => {
	it('uses the administrator bit, then staff bits, whatever the role is called', () => {
		expect(roleFromMastodon({ name: 'Owner', permissions: '1048575' })).toBe('admin');
		expect(roleFromMastodon({ name: 'Trust and safety', permissions: '1308' })).toBe('moderator');
		expect(roleFromMastodon({ name: 'Inviter', permissions: String(1 << 16) })).toBe('user');
	});

	it('uses the name only when the server sends no permissions', () => {
		expect(roleFromMastodon({ name: 'Admin' })).toBe('admin');
		expect(roleFromMastodon({ name: 'moderator', permissions: '0' })).toBe('moderator');
		expect(roleFromMastodon('admin')).toBe('admin');
		expect(roleFromMastodon(undefined)).toBe('user');
	});
});

describe('the account request per family', () => {
	it('never sends the q= parameter neither Mastodon nor GoToSocial has', () => {
		for (const family of ['mastodon', 'gotosocial', 'pleroma'] as const) {
			const url = buildAccountsRequest(family, { q: 'ali', origin: 'local' });
			expect(new URL(url, 'http://x').searchParams.has('q'), family).toBe(false);
		}
	});

	it('Mastodon: local/remote flags, prefix filters, max_id cursor', () => {
		const p = (o: Parameters<typeof buildAccountsRequest>[1]) => new URL(buildAccountsRequest('mastodon', o), 'http://x');
		expect(p({ origin: 'local' }).pathname).toBe('/api/v1/admin/accounts');
		expect(p({ origin: 'local' }).searchParams.get('local')).toBe('true');
		expect(p({ origin: 'remote' }).searchParams.get('remote')).toBe('true');
		expect(p({ origin: 'remote' }).searchParams.has('local')).toBe(false);
		expect(p({ origin: 'local', q: 'ali' }).searchParams.get('username')).toBe('ali');
		expect(p({ origin: 'local', q: '@bob@other.social' }).searchParams.get('by_domain')).toBe('other.social');
		expect(p({ origin: 'local', q: 'Alice Smith' }).searchParams.get('display_name')).toBe('Alice Smith');
		expect(p({ origin: 'local', cursor: '42' }).searchParams.get('max_id')).toBe('42');
	});

	it('GoToSocial: exact filters only, so plain text is left to the client', () => {
		const p = (o: Parameters<typeof buildAccountsRequest>[1]) => new URL(buildAccountsRequest('gotosocial', o), 'http://x');
		const plain = p({ origin: 'local', q: 'ali' });
		expect(plain.searchParams.has('username')).toBe(false);
		expect(plain.searchParams.has('display_name')).toBe(false);
		expect(plain.search).toBe(p({ origin: 'local' }).search);
		const full = p({ origin: 'remote', q: 'bob@other.social' });
		expect(full.searchParams.get('username')).toBe('bob');
		expect(full.searchParams.get('by_domain')).toBe('other.social');
		expect(full.searchParams.get('remote')).toBe('true');
		expect(p({ origin: 'local', cursor: 'a.b/@c' }).searchParams.get('max_id')).toBe('a.b/@c');
	});

	it('Pleroma/Akkoma: its own users endpoint, page numbers, filters and query', () => {
		const url = new URL(buildAccountsRequest('pleroma', { origin: 'remote', q: 'ali', cursor: '3' }), 'http://x');
		expect(url.pathname).toBe('/api/v1/pleroma/admin/users');
		expect(url.searchParams.get('filters')).toBe('external');
		expect(url.searchParams.get('query')).toBe('ali');
		expect(url.searchParams.get('page')).toBe('3');
		expect(new URL(buildAccountsRequest('pleroma', { origin: 'local' }), 'http://x').searchParams.get('filters')).toBe('local');
	});
});

describe('paging', () => {
	it('reads max_id off the rel="next" Link entry', () => {
		const link = '<https://x/api/v1/admin/accounts?limit=40&max_id=99>; rel="next", <https://x/api/v1/admin/accounts?limit=40&min_id=100>; rel="prev"';
		expect(nextCursorFromLink(link)).toBe('99');
		expect(nextCursorFromLink('<https://x/?min_id=1>; rel="prev"')).toBeNull();
		expect(nextCursorFromLink(null)).toBeNull();
	});

	it('returns a cursor while the server says there is more, and none on the last page', async () => {
		state.link = '<https://gts.example.org/api/v1/admin/accounts?max_id=zz>; rel="next"';
		state.replies = [[gtsAdminRow]];
		// A full page (1 of 1) with a next link: there is more.
		const first = await listAdminAccounts({ origin: 'local', limit: 1 });
		expect(first.next).toBe('zz');
		expect(first.accounts[0].handle).toBe('@syd');
		state.link = null;
		state.replies = [[gtsAdminRow]];
		expect((await listAdminAccounts({ origin: 'local', cursor: 'zz' })).next).toBeNull();
		expect(new URL(state.calls[1].url).searchParams.get('max_id')).toBe('zz');
	});

	it('pages Pleroma by number against its count', async () => {
		state.sns = 'pleroma';
		state.replies = [{ users: [pleromaRow], count: 90, page_size: 40 }];
		expect((await listAdminAccounts({ origin: 'local' })).next).toBe('2');
		state.replies = [{ users: [pleromaRow], count: 90, page_size: 40 }];
		expect((await listAdminAccounts({ origin: 'local', cursor: '3' })).next).toBeNull();
	});

	it('asks for the origin it was given', async () => {
		state.replies = [[remoteRow]];
		const page = await listAdminAccounts({ origin: 'remote' });
		expect(new URL(state.calls[0].url).searchParams.get('remote')).toBe('true');
		expect(page.accounts[0].handle).toBe('@bob@other.social');
	});
});

describe('accountMatches', () => {
	const acct = (o: Partial<AdminAccount>): AdminAccount => ({ ...toAdminAccount(remoteRow, 'mastodon'), ...o });
	it('narrows by display name, username, handle and domain, ignoring case and a leading @', () => {
		const bob = acct({});
		expect(accountMatches(bob, 'BOB')).toBe(true);
		expect(accountMatches(bob, '@bob')).toBe(true);
		expect(accountMatches(bob, 'other.s')).toBe(true);
		expect(accountMatches(bob, 'bob@other')).toBe(true);
		expect(accountMatches(bob, 'carol')).toBe(false);
		expect(accountMatches(bob, '  ')).toBe(true);
	});
});

describe('what an admin may change', () => {
	it('knows the family of every detected server', () => {
		expect(adminFamilyOf('gotosocial')).toBe('gotosocial');
		expect(adminFamilyOf('pleroma')).toBe('pleroma');
		for (const sns of ['mastodon', 'friendica', 'firefish'] as const) expect(adminFamilyOf(sns)).toBe('mastodon');
	});

	it('refuses a role change on Mastodon and GoToSocial without touching the network', async () => {
		const acct = toAdminAccount(gtsAdminRow, 'gotosocial');
		for (const sns of ['gotosocial', 'mastodon']) {
			state.sns = sns;
			await expect(setAccountRole(acct, 'user')).rejects.toThrow(/cannot change roles/);
		}
		expect(state.calls).toHaveLength(0);
		expect(adminCapabilities('gotosocial').canSetRole).toBe(false);
		expect(adminCapabilities('mastodon').canSetRole).toBe(false);
		expect(adminCapabilities('pleroma').canSetRole).toBe(true);
	});

	it('changes a Pleroma role with permission_group calls, granting before revoking', async () => {
		state.sns = 'pleroma';
		const acct = toAdminAccount(pleromaRow, 'pleroma'); // moderator
		state.replies = [{}, {}];
		await setAccountRole(acct, 'admin');
		expect(state.calls.map((c) => `${c.init.method} ${new URL(c.url).pathname}`)).toEqual([
			'POST /api/v1/pleroma/admin/users/alice/permission_group/admin',
			'DELETE /api/v1/pleroma/admin/users/alice/permission_group/moderator'
		]);
		state.calls = [];
		state.replies = [{}];
		await setAccountRole(acct, 'user');
		expect(state.calls.map((c) => `${c.init.method} ${new URL(c.url).pathname.split('/').pop()}`)).toEqual(['DELETE moderator']);
		state.calls = [];
		await setAccountRole(acct, 'moderator');
		expect(state.calls).toHaveLength(0);
	});

	it('suspends and lifts per family', async () => {
		const acct = toAdminAccount(gtsAdminRow, 'gotosocial');
		state.replies = [undefined];
		await setAccountSuspended(acct, true);
		expect(state.calls[0].url).toBe('https://gts.example.org/api/v1/admin/accounts/01H/action');
		expect(state.calls[0].init.body).toBe('{"type":"suspend"}');
		await expect(setAccountSuspended(acct, false)).rejects.toThrow(/cannot lift/);

		state.sns = 'mastodon';
		state.calls = [];
		state.replies = [undefined];
		await setAccountSuspended(acct, false);
		expect(state.calls[0].url).toBe('https://gts.example.org/api/v1/admin/accounts/01H/unsuspend');

		state.sns = 'pleroma';
		state.calls = [];
		state.replies = [{}];
		await setAccountSuspended(toAdminAccount(pleromaRow, 'pleroma'), true);
		expect(state.calls[0].url).toBe('https://gts.example.org/api/v1/pleroma/admin/users/deactivate');
		expect(state.calls[0].init.body).toBe('{"nicknames":["alice"]}');
	});
});

/** The live GoToSocial 0.22.1 replies: closed registrations, approval required. */
const gtsV1 = {
	title: 'tiny',
	short_description: '<p>This is a tiny instance for very private data.</p>',
	short_description_text: 'This is a tiny instance for very private data.',
	description: '',
	description_text: '',
	registrations: false,
	approval_required: true
};
const gtsV2 = {
	title: 'tiny',
	description: '<p>This is a tiny instance for very private data.</p>',
	registrations: { enabled: false, approval_required: true, message: null }
};

describe('the Instance form per family', () => {
	it('GoToSocial: shows the real registration state and the short description', () => {
		const s = toInstanceSettings('gotosocial', gtsV1, gtsV2);
		expect(s.registrations).toBe(false);
		expect(s.approvalRequired).toBe(true);
		expect(s.shortDescription).toBe('This is a tiny instance for very private data.');
		expect(s.description).toBe('');
		expect(s.title).toBe('tiny');
	});

	it('reads v1-only (flat booleans) and v2-only (nested) replies alike', () => {
		expect(toInstanceSettings('pleroma', { title: 'p', registrations: true, approval_required: false, short_description: 'hi &amp; bye', description: '<b>long</b>' }, null)).toMatchObject({
			registrations: true,
			approvalRequired: false,
			shortDescription: 'hi & bye',
			description: 'long'
		});
		expect(toInstanceSettings('mastodon', null, { title: 'm', description: 'Short', registrations: { enabled: true, approval_required: true } })).toMatchObject({
			registrations: true,
			approvalRequired: true,
			shortDescription: 'Short'
		});
	});

	it('says unknown (null) rather than inventing a state', () => {
		const s = toInstanceSettings('mastodon', {}, {});
		expect(s.registrations).toBeNull();
		expect(s.approvalRequired).toBeNull();
	});

	it('loads the replies each family needs', async () => {
		state.replies = [gtsV2, gtsV1];
		await loadInstanceSettings();
		expect(state.calls.map((c) => new URL(c.url).pathname)).toEqual(['/api/v2/instance', '/api/v1/instance']);

		state.sns = 'pleroma';
		state.calls = [];
		state.replies = [gtsV1];
		await loadInstanceSettings();
		expect(state.calls.map((c) => new URL(c.url).pathname)).toEqual(['/api/v1/instance']);

		state.sns = 'mastodon';
		state.calls = [];
		state.replies = [gtsV2];
		await loadInstanceSettings();
		expect(state.calls.map((c) => new URL(c.url).pathname)).toEqual(['/api/v2/instance']);
	});

	it('maps the form to the one update endpoint that exists, GoToSocial PATCH /api/v1/instance', async () => {
		expect(buildInstancePatch({ title: 'T', shortDescription: 'S', description: 'D' })).toEqual({
			title: 'T',
			short_description: 'S',
			description: 'D'
		});
		state.replies = [{}];
		await updateInstance({ title: 'T', shortDescription: 'S', description: 'D' });
		expect(state.calls).toHaveLength(1);
		expect(state.calls[0].init.method).toBe('PATCH');
		expect(new URL(state.calls[0].url).pathname).toBe('/api/v1/instance');
	});

	it('refuses to guess at an update endpoint on Mastodon and Pleroma/Akkoma', async () => {
		for (const sns of ['mastodon', 'pleroma']) {
			state.sns = sns;
			await expect(updateInstance({ title: 'x' })).rejects.toThrow(/cannot change instance settings/);
		}
		expect(state.calls).toHaveLength(0);
		expect(adminCapabilities('gotosocial').canEditInstance).toBe(true);
		expect(adminCapabilities('mastodon').canEditInstance).toBe(false);
		expect(adminCapabilities('pleroma').canEditInstance).toBe(false);
	});
});

describe('the admin page', () => {
	const src = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
	const page = src('../../routes/admin/+page.svelte');

	it('has no Features pane, native checkboxes or lock switch', () => {
		expect(page).not.toMatch(/type="checkbox"/);
		expect(page).not.toMatch(/toggleLocked|locked_toggle|getFeatureToggles/);
	});

	it('loads the list from the request it would send, so any change of it reloads', () => {
		expect(page).toContain('buildAccountsRequest(family');
		expect(page).toMatch(/void accountsRequest/);
	});

	it('offers a role control only where the server has an API for it', () => {
		expect(page).toMatch(/caps\.canSetRole && !acct\.domain/);
	});
});

describe('nextFromLinkPage', () => {
	const link = '<https://x/api/v1/admin/accounts?max_id=99>; rel="next", <https://x/?min_id=1>; rel="prev"';
	it('follows the next link after a full page', () => {
		expect(nextFromLinkPage(40, 40, link)).toBe('99');
	});
	it('treats a short page as the last, even with a next link (GoToSocial)', () => {
		expect(nextFromLinkPage(2, 40, link)).toBeNull();
		expect(nextFromLinkPage(0, 40, link)).toBeNull();
	});
	it('stops without a next link', () => {
		expect(nextFromLinkPage(40, 40, null)).toBeNull();
	});
});
