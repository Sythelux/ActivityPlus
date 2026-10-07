import type { Entity } from 'megalodon';
import { createClient, postStatus } from './index';

/**
 * Gatherings chat on top of Mastodon direct messages. Mastodon splits DMs into
 * one conversation per thread; Gatherings shows one chat per person (or set of
 * people), so threads with the same participants are merged.
 */
export interface ChatGroup {
	/** Sorted participant accts joined by ',', stable per person/set. */
	key: string;
	accounts: Entity.Account[];
	conversations: Entity.Conversation[];
	lastStatus: Entity.Status | null;
	unread: boolean;
}

function statusTime(status: Entity.Status | null | undefined): number {
	return status ? Date.parse(status.created_at) || 0 : 0;
}

export function participantKey(accounts: readonly Entity.Account[]): string {
	return accounts
		.map((account) => account.acct.toLowerCase())
		.sort()
		.join(',');
}

/** Merge conversations by participants, newest chat first. */
export function groupByParticipants(conversations: readonly Entity.Conversation[]): ChatGroup[] {
	const groups = new Map<string, ChatGroup>();
	for (const conversation of conversations) {
		const key = participantKey(conversation.accounts);
		const last = conversation.last_status ?? null;
		const group = groups.get(key);
		if (!group) {
			groups.set(key, {
				key,
				accounts: [...conversation.accounts],
				conversations: [conversation],
				lastStatus: last,
				unread: conversation.unread
			});
			continue;
		}
		group.conversations.push(conversation);
		group.unread ||= conversation.unread;
		if (statusTime(last) > statusTime(group.lastStatus)) group.lastStatus = last;
	}
	return [...groups.values()].sort((a, b) => statusTime(b.lastStatus) - statusTime(a.lastStatus));
}

export async function getConversations(): Promise<Entity.Conversation[]> {
	const client = createClient();
	const res = await client.getConversationTimeline({ limit: 40 });
	return res.data;
}

export async function markChatRead(group: ChatGroup): Promise<void> {
	const client = createClient();
	await Promise.all(
		group.conversations.filter((c) => c.unread).map((c) => client.readConversation(c.id))
	);
}

/** All statuses of every thread in the chat, oldest first, deduplicated. */
export async function loadChatMessages(group: ChatGroup): Promise<Entity.Status[]> {
	const client = createClient();
	const byId = new Map<string, Entity.Status>();
	await Promise.all(
		group.conversations.map(async (conversation) => {
			const last = conversation.last_status;
			if (!last) return;
			byId.set(last.id, last);
			const res = await client.getStatusContext(last.id);
			for (const status of [...res.data.ancestors, ...res.data.descendants]) {
				if (status.visibility === 'direct') byId.set(status.id, status);
			}
		})
	);
	return [...byId.values()].sort((a, b) => statusTime(a) - statusTime(b));
}

/** Send a DM to the chat's participants, threaded onto the latest message. */
export async function sendChatMessage(group: ChatGroup, text: string): Promise<Entity.Status> {
	const mentions = group.accounts.map((account) => `@${account.acct}`).join(' ');
	return postStatus({
		status: `${mentions} ${text}`,
		visibility: 'direct',
		in_reply_to_id: group.lastStatus?.id
	});
}
