/**
 * PeerTube facade.
 *
 * A fediverse Group whose remote actor is backed by a PeerTube channel should
 * render as a video *channel page*, not a generic post feed. This module is the
 * thin adapter for that:
 *
 * - `resolvePeerTubeChannel()` classifies a resolved Group actor by asking its
 *   home server NodeInfo for `software.name === "peertube"` (same fail-closed
 *   spirit as `detect.ts`: an unknown host is *not* a PeerTube channel).
 * - `fetchChannelVideos()` lists the channel's videos straight from the
 *   instance's own REST API (`GET /api/v1/video-channels/{handle}/videos`),
 *   which is where thumbnails/titles/durations actually live (decided during the PeerTube work).
 *
 * Everything is best-effort and read-only: a Group that is not PeerTube-backed,
 * or whose instance is unreachable, simply gets no channel page.
 */
import { gateFetch } from './http';
import { parseAcct } from './groups';

/** A PeerTube video channel: its instance host and local `name` (handle part). */
export interface PeerTubeChannel {
	host: string;
	name: string;
}

/** One video tile's worth of data, normalized from the PeerTube API. */
export interface PeerTubeVideo {
	/** `uuid` from the API (stable id). */
	id: string;
	title: string;
	/** Absolute thumbnail URL; `''` when the instance returned none. */
	thumbnail: string;
	durationSeconds: number;
	/** `null` when the API did not report a count (never faked as 0). */
	views: number | null;
	publishedAt: string;
	/** The watch page URL. */
	url: string;
	/** The embed URL, for the inline `<iframe>` player. */
	embedUrl: string;
	isLive: boolean;
}

/** How many videos one channel page loads. */
export const CHANNEL_VIDEO_PAGE = 24;

/** `host → isPeerTube`, memoized. Only settled answers are cached. */
const nodeInfoCache = new Map<string, boolean>();

/**
 * The channel coordinates a Group actor implies: the instance is the acct's
 * domain (falling back to the home host for a local actor), the channel name is
 * the acct's local part. `null` when either is unusable (`new URL`-safe host).
 */
export function peerTubeChannelFromAcct(
	acct: string | null | undefined,
	homeHost: string | null
): PeerTubeChannel | null {
	const { name, domain } = parseAcct(acct ?? '');
	const host = (domain ?? homeHost ?? '').toLowerCase();
	if (!name || !host || !host.includes('.')) return null;
	return { host, name };
}

interface NodeInfoJrd {
	links?: Array<{ rel?: string; href?: string }>;
}

/**
 * Ask a host's NodeInfo what software it runs. `null` on any non-2xx, missing
 * link, or unparsable body; throws only on a genuine transport failure (so the
 * caller can distinguish "not PeerTube" from "could not tell").
 */
export async function fetchNodeInfoSoftware(
	host: string,
	signal?: AbortSignal
): Promise<string | null> {
	const res = await gateFetch(`https://${host}/.well-known/nodeinfo`, {
		priority: 'background',
		headers: { Accept: 'application/json' },
		signal
	});
	if (!res.ok) return null;
	const jrd = (await res.json()) as NodeInfoJrd;
	const link = (jrd.links ?? []).find(
		(l) => typeof l?.href === 'string' && /nodeinfo/i.test(l.rel ?? '')
	);
	if (!link?.href) return null;
	const infoRes = await gateFetch(link.href, {
		priority: 'background',
		headers: { Accept: 'application/json' },
		signal
	});
	if (!infoRes.ok) return null;
	const info = (await infoRes.json()) as { software?: { name?: string } };
	const name = info.software?.name;
	return typeof name === 'string' ? name : null;
}

/**
 * Whether a host runs PeerTube. Memoized per host. A transport failure is
 * **not** cached (a flaky probe must not permanently brand a host non-PeerTube).
 */
export async function isPeerTubeInstance(host: string, signal?: AbortSignal): Promise<boolean> {
	const key = host.toLowerCase();
	const cached = nodeInfoCache.get(key);
	if (cached !== undefined) return cached;
	try {
		const software = await fetchNodeInfoSoftware(key, signal);
		const yes = software?.toLowerCase() === 'peertube';
		nodeInfoCache.set(key, yes);
		return yes;
	} catch {
		return false;
	}
}

/** Test seam: forget memoized host verdicts. */
export function clearPeerTubeCache(): void {
	nodeInfoCache.clear();
}

/**
 * Classify a resolved Group actor. Returns the channel coordinates when the
 * actor's home instance is PeerTube, else `null` (fail closed).
 */
export async function resolvePeerTubeChannel(
	account: { acct: string },
	homeHost: string | null,
	signal?: AbortSignal
): Promise<PeerTubeChannel | null> {
	const channel = peerTubeChannelFromAcct(account?.acct, homeHost);
	if (!channel) return null;
	return (await isPeerTubeInstance(channel.host, signal)) ? channel : null;
}

/** The API shape we read from `/api/v1/video-channels/{handle}/videos`. */
interface PeerTubeVideoApi {
	uuid?: string;
	name?: string;
	duration?: number;
	views?: number;
	publishedAt?: string;
	createdAt?: string;
	url?: string;
	thumbnailPath?: string;
	previewPath?: string;
	embedPath?: string;
	isLive?: boolean;
}

/** Prefix a PeerTube relative path (`/lazy-static/…`) with the instance origin. */
export function absolutePeerTubeUrl(host: string, path: string | null | undefined): string {
	if (!path) return '';
	if (/^https?:\/\//i.test(path)) return path;
	return `https://${host}${path.startsWith('/') ? '' : '/'}${path}`;
}

function toVideo(raw: PeerTubeVideoApi, host: string): PeerTubeVideo | null {
	if (!raw || typeof raw.uuid !== 'string' || !raw.uuid) return null;
	if (typeof raw.name !== 'string' || !raw.name) return null;
	return {
		id: raw.uuid,
		title: raw.name,
		thumbnail: absolutePeerTubeUrl(host, raw.previewPath || raw.thumbnailPath || ''),
		durationSeconds: typeof raw.duration === 'number' ? raw.duration : 0,
		views: typeof raw.views === 'number' ? raw.views : null,
		publishedAt: raw.publishedAt || raw.createdAt || '',
		url: raw.url || `https://${host}/videos/watch/${raw.uuid}`,
		embedUrl: absolutePeerTubeUrl(host, raw.embedPath || `/videos/embed/${raw.uuid}`),
		isLive: raw.isLive === true
	};
}

export interface ChannelVideosPage {
	videos: PeerTubeVideo[];
	/** Raw entries returned (may exceed `videos.length` if some were unusable). */
	fetched: number;
	/** A further page is available, by `start + fetched < total`. */
	hasMore: boolean;
}

/**
 * One page of a channel's videos, newest first. Throws on a non-2xx so the
 * caller can show an honest error instead of a silently empty channel.
 */
export async function fetchChannelVideos(
	channel: PeerTubeChannel,
	opts: { start?: number; count?: number; sort?: string; signal?: AbortSignal } = {}
): Promise<ChannelVideosPage> {
	const count = opts.count ?? CHANNEL_VIDEO_PAGE;
	const start = opts.start ?? 0;
	const sort = opts.sort ?? '-publishedAt';
	const url =
		`https://${channel.host}/api/v1/video-channels/${encodeURIComponent(channel.name)}/videos` +
		`?start=${start}&count=${count}&sort=${encodeURIComponent(sort)}`;
	const res = await gateFetch(url, {
		priority: 'view',
		headers: { Accept: 'application/json' },
		signal: opts.signal
	});
	if (!res.ok) throw new Error(`Channel videos request failed (${res.status}).`);
	const body = (await res.json()) as { total?: number; data?: PeerTubeVideoApi[] };
	const data = Array.isArray(body.data) ? body.data : [];
	const videos = data
		.map((v) => toVideo(v, channel.host))
		.filter((v): v is PeerTubeVideo => v !== null);
	const total = typeof body.total === 'number' ? body.total : start + data.length;
	return { videos, fetched: data.length, hasMore: start + data.length < total };
}

/** `H:MM:SS` above an hour, `M:SS` below. Clamped, never negative. */
export function formatDuration(totalSeconds: number): string {
	const total = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
	const hours = Math.floor(total / 3600);
	const minutes = Math.floor((total % 3600) / 60);
	const seconds = total % 60;
	const ss = String(seconds).padStart(2, '0');
	if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${ss}`;
	return `${minutes}:${ss}`;
}

/** Locale-aware compact view count (`18,204`, `1.2K`). */
export function formatViews(views: number): string {
	try {
		return new Intl.NumberFormat(undefined, { notation: 'compact' }).format(views);
	} catch {
		return String(views);
	}
}
