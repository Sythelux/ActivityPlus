/**
 * Gatherings spec, uses the vitest-compatible shim until a runner lands.
 */
import { describe, it, expect } from '$lib/i18n/test-helpers';
import type { Entity } from 'megalodon';
import {
	activeStreamLink,
	activeVideoProvider,
	callRoute,
	normalizeStreamLink,
	parseStreamLink,
	parseVideoProvider
} from './gatherings';
import { groupByParticipants } from './conversations';

describe('parseVideoProvider', () => {
	it('normalizes URLs and rejects junk', () => {
		expect(parseVideoProvider(' https://Meet.Jit.si/room ')).toBe('meet.jit.si');
		expect(parseVideoProvider('localhost')).toBe(null);
		expect(parseVideoProvider('bad domain.org')).toBe(null);
	});
});

describe('jitsi rooms', () => {
	it('creates unguessable https room URLs on the first usable provider', () => {
		expect(activeVideoProvider([])).toBe(null);
		const provider = activeVideoProvider(['nope', 'meet.example.org']);
		const room = provider!.createRoom();
		expect(room.url.startsWith('https://meet.example.org/ActivityPlus-')).toBe(true);
		expect(room.roomName.length > 20).toBe(true);
		expect(provider!.createRoom().roomName === room.roomName).toBe(false);
		expect(callRoute(room)).toContain(encodeURIComponent(room.url));
	});
});

describe('groupByParticipants', () => {
	const account = (acct: string) => ({ acct }) as Entity.Account;
	const conversation = (id: string, accts: string[], at: string, unread = false) =>
		({
			id,
			accounts: accts.map(account),
			unread,
			last_status: { id: `s${id}`, created_at: at }
		}) as unknown as Entity.Conversation;

	it('merges threads with the same people, newest chat first', () => {
		const chats = groupByParticipants([
			conversation('1', ['alice@a.org'], '2026-01-01T00:00:00Z'),
			conversation('2', ['bob@b.org'], '2026-01-02T00:00:00Z'),
			conversation('3', ['Alice@a.org'], '2026-01-03T00:00:00Z', true)
		]);
		expect(chats.length).toBe(2);
		expect(chats[0].key).toBe('alice@a.org');
		expect(chats[0].conversations.length).toBe(2);
		expect(chats[0].unread).toBe(true);
		expect(chats[0].lastStatus?.id).toBe('s3');
	});
});

describe('stream links', () => {
	it('normalizes channel links and labels known platforms', () => {
		expect(normalizeStreamLink('twitch.tv/creator')).toBe('https://twitch.tv/creator');
		expect(normalizeStreamLink('http://www.Picarto.tv/Artist/')).toBe('https://picarto.tv/Artist');
		expect(normalizeStreamLink('twitch.tv')).toBe(null);
		expect(normalizeStreamLink('live.example.org')).toBe('https://live.example.org');
		expect(normalizeStreamLink('localhost')).toBe(null);
		expect(parseStreamLink('https://twitch.tv/creator')?.platform).toBe('twitch');
		expect(parseStreamLink('owncast.example.org/live')?.platform).toBe('other');
		expect(activeStreamLink([])).toBe(null);
	});
});
