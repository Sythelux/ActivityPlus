// Manual harness (vitest not yet wired). Exported for future runner.
//
// Covers the DOM-free surface of the Lemmy peer enrichment.
// `lemmyPostToStatus` content mapping needs DOMPurify (browser) and is
// reviewer-verified; the removed/deleted/missing-id null filter runs
// before sanitizing, so it is covered here.
import { parseAcct, isLemmySourcedId, LEMMY_STATUS_PREFIX, lemmyPostToStatus } from './groups';

export async function testLemmyPeerEnrichment(): Promise<void> {
	if (LEMMY_STATUS_PREFIX !== 'lemmy:') throw new Error('prefix must be lemmy:');
	if (!isLemmySourcedId('lemmy:lemmy.world:123')) throw new Error('prefixed id must match');
	if (isLemmySourcedId('109482375643219')) throw new Error('bare numeric id must not match');
	if (isLemmySourcedId('')) throw new Error('empty id must not match');

	const parsed = parseAcct('test@lemmy.world');
	if (parsed.name !== 'test' || parsed.domain !== 'lemmy.world') {
		throw new Error(`parseAcct split wrong: ${JSON.stringify(parsed)}`);
	}

	// Null filter: removed / deleted / missing id never become statuses.
	const domain = 'lemmy.world';
	if (lemmyPostToStatus({ post: { id: 1, removed: true } }, domain) !== null) {
		throw new Error('removed post must map to null');
	}
	if (lemmyPostToStatus({ post: { id: 2, deleted: true } }, domain) !== null) {
		throw new Error('deleted post must map to null');
	}
	if (lemmyPostToStatus({ post: {} }, domain) !== null) {
		throw new Error('post without id must map to null');
	}
	if (lemmyPostToStatus({}, domain) !== null) throw new Error('empty view must map to null');
}
