// Manual harness (vitest not yet wired per AGENTS.md). Exported for future runner.
import {
	peerTubeChannelFromAcct,
	absolutePeerTubeUrl,
	formatDuration,
	formatViews,
	fetchChannelVideos,
	isPeerTubeInstance,
	clearPeerTubeCache
} from './peertube';

function assert(condition: boolean, message: string): void {
	if (!condition) throw new Error(message);
}

function jsonResponse(body: unknown, ok = true): Response {
	return {
		ok,
		status: ok ? 200 : 500,
		json: async () => body,
		headers: { get: () => null }
	} as unknown as Response;
}

export function testPeerTubePure(): void {
	assert(peerTubeChannelFromAcct('chan@tube.example', null)?.host === 'tube.example', 'host from acct');
	assert(peerTubeChannelFromAcct('chan@tube.example', null)?.name === 'chan', 'name from acct');
	assert(peerTubeChannelFromAcct('@chan@tube.example', null)?.name === 'chan', 'leading @ stripped');
	assert(peerTubeChannelFromAcct('chan', 'home.social')?.host === 'home.social', 'local host falls back');
	assert(peerTubeChannelFromAcct('', null) === null, 'empty acct -> null');
	assert(peerTubeChannelFromAcct('chan@nodot', null) === null, 'dotless host -> null');

	assert(
		absolutePeerTubeUrl('tube.example', '/lazy-static/x.jpg') === 'https://tube.example/lazy-static/x.jpg',
		'relative path prefixed'
	);
	assert(
		absolutePeerTubeUrl('tube.example', 'https://cdn.example/x.jpg') === 'https://cdn.example/x.jpg',
		'absolute path passed through'
	);
	assert(absolutePeerTubeUrl('tube.example', '') === '', 'empty path -> empty');

	assert(formatDuration(0) === '0:00', 'zero seconds');
	assert(formatDuration(65) === '1:05', 'minutes:seconds');
	assert(formatDuration(3661) === '1:01:01', 'hours:minutes:seconds');
	assert(formatDuration(-4) === '0:00', 'negative clamped');
	assert(formatDuration(Number.NaN) === '0:00', 'NaN clamped');
	assert(typeof formatViews(18204) === 'string', 'views formats to a string');
}

export async function testPeerTubeDetectionAndVideos(): Promise<void> {
	clearPeerTubeCache();
	const origFetch = globalThis.fetch;
	try {
		const calls: string[] = [];
		(globalThis as unknown as Record<string, unknown>).fetch = async (input: string | URL) => {
			const url = String(input);
			calls.push(url);
			if (url.endsWith('/.well-known/nodeinfo')) {
				if (url.includes('mastodon.example')) {
					return jsonResponse({
						links: [{ rel: 'http://nodeinfo.diaspora.software/ns/schema/2.0', href: 'https://mastodon.example/nodeinfo/2.0' }]
					});
				}
				return jsonResponse({
					links: [{ rel: 'http://nodeinfo.diaspora.software/ns/schema/2.0', href: 'https://tube.example/nodeinfo/2.0' }]
				});
			}
			if (url === 'https://tube.example/nodeinfo/2.0') {
				return jsonResponse({ software: { name: 'peertube', version: '6.0.0' } });
			}
			if (url === 'https://mastodon.example/nodeinfo/2.0') {
				return jsonResponse({ software: { name: 'mastodon', version: '4.3.0' } });
			}
			if (url.startsWith('https://tube.example/api/v1/video-channels/chan/videos')) {
				return jsonResponse({
					total: 30,
					data: [
						{
							uuid: 'u1',
							name: 'A clip',
							duration: 72,
							views: 5,
							publishedAt: '2026-01-01T00:00:00Z',
							url: 'https://tube.example/videos/watch/u1',
							embedPath: '/videos/embed/su1',
							previewPath: '/lazy-static/thumb1.jpg',
							isLive: false
						},
						{ name: 'entry with no uuid is skipped' }
					]
				});
			}
			return jsonResponse({}, false);
		};

		assert((await isPeerTubeInstance('tube.example')) === true, 'nodeinfo peertube -> true');
		assert((await isPeerTubeInstance('mastodon.example')) === false, 'nodeinfo mastodon -> false');

		// Memoized: a second call for an already-settled host makes no request.
		const before = calls.length;
		await isPeerTubeInstance('tube.example');
		assert(calls.length === before, 'host verdict memoized');

		const page = await fetchChannelVideos({ host: 'tube.example', name: 'chan' });
		assert(page.videos.length === 1, 'one usable video (uuid-less entry dropped)');
		assert(page.fetched === 2, 'raw fetched count keeps API offset aligned');
		assert(page.hasMore === true, 'hasMore from total (2 < 30)');

		const video = page.videos[0];
		assert(video.id === 'u1', 'uuid used as id');
		assert(video.title === 'A clip', 'title from name');
		assert(video.thumbnail === 'https://tube.example/lazy-static/thumb1.jpg', 'thumbnail made absolute');
		assert(video.embedUrl === 'https://tube.example/videos/embed/su1', 'embed made absolute');
		assert(video.durationSeconds === 72, 'duration passed through');
		assert(video.views === 5, 'views passed through');

		let threw = false;
		try {
			await fetchChannelVideos({ host: 'tube.example', name: 'missing' });
		} catch {
			threw = true;
		}
		assert(threw, 'a non-2xx channel request throws');
	} finally {
		globalThis.fetch = origFetch as typeof fetch;
		clearPeerTubeCache();
	}
}
