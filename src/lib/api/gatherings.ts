/**
 * Gathering video calls. A call provider turns a configured Settings entry
 * into a joinable room. Only Jitsi exists today: a room is just a URL on the
 * provider's domain, so no API call or account is needed. A Matrix
 * (tuwunel + LiveKit) provider can implement the same interface later.
 */
export interface CallRoom {
	roomName: string;
	url: string;
}

export interface CallProvider {
	kind: 'jitsi';
	domain: string;
	createRoom(): CallRoom;
	roomUrl(roomName: string): string;
}

const ROOM_PREFIX = 'ActivityPlus-';

/** Normalize a Settings entry to a bare domain, or null when unusable. */
export function parseVideoProvider(entry: string): string | null {
	const domain = entry
		.trim()
		.replace(/^https?:\/\//i, '')
		.replace(/\/.*$/, '')
		.toLowerCase();
	return /^[a-z0-9.-]+(:\d+)?$/.test(domain) && domain.includes('.') ? domain : null;
}

/** Unguessable room slug, since anyone with the URL can join a Jitsi room. */
export function randomRoomName(): string {
	const bytes = new Uint8Array(9);
	crypto.getRandomValues(bytes);
	const slug = Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('');
	return ROOM_PREFIX + slug;
}

export function jitsiProvider(domain: string): CallProvider {
	const roomUrl = (roomName: string) => `https://${domain}/${encodeURIComponent(roomName)}`;
	return {
		kind: 'jitsi',
		domain,
		roomUrl,
		createRoom() {
			const roomName = randomRoomName();
			return { roomName, url: roomUrl(roomName) };
		}
	};
}

/** The first usable provider, or null when calls are not set up. */
export function activeVideoProvider(entries: readonly string[]): CallProvider | null {
	for (const entry of entries) {
		const domain = parseVideoProvider(entry);
		if (domain) return jitsiProvider(domain);
	}
	return null;
}

/** In-app route that embeds a call. */
export function callRoute(room: CallRoom): string {
	return `/gatherings/call/${encodeURIComponent(room.roomName)}?url=${encodeURIComponent(room.url)}`;
}

/**
 * Creator livestreams. Instead of a call, a creator announces their channel.
 * Owncast comes first: it is self-hosted and ActivityPub-native, so it runs
 * on its own domain (often at the root) and has no fixed host to detect.
 * Twitch and Picarto are labeled by host and need a channel path.
 * PeerTube lives need a per-video URL and come later (like Mobilizon, BookWyrm).
 */
export type StreamPlatform = 'twitch' | 'picarto' | 'other';

export interface StreamLink {
	platform: StreamPlatform;
	url: string;
}

const STREAM_PLATFORMS: Record<string, StreamPlatform> = {
	'twitch.tv': 'twitch',
	'picarto.tv': 'picarto'
};

/** Accepts `twitch.tv/name`, full URLs etc.; returns a clean https URL or null. */
export function normalizeStreamLink(entry: string): string | null {
	const raw = entry.trim();
	if (!raw) return null;
	try {
		const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
		if (!url.hostname.includes('.')) return null;
		url.protocol = 'https:';
		url.hostname = url.hostname.replace(/^www\./, '').toLowerCase();
		// A bare twitch.tv / picarto.tv is not a channel; a bare Owncast domain is.
		if (STREAM_PLATFORMS[url.hostname] && url.pathname.replace(/\//g, '') === '') return null;
		url.hash = '';
		return url.toString().replace(/\/$/, '');
	} catch {
		return null;
	}
}

export function parseStreamLink(entry: string): StreamLink | null {
	const url = normalizeStreamLink(entry);
	if (!url) return null;
	const host = new URL(url).hostname;
	return { platform: STREAM_PLATFORMS[host] ?? 'other', url };
}

/** The first usable stream channel, or null when none is set. */
export function activeStreamLink(entries: readonly string[]): StreamLink | null {
	for (const entry of entries) {
		const link = parseStreamLink(entry);
		if (link) return link;
	}
	return null;
}
