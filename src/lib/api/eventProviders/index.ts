/**
 * The event-provider facade (issue #63 follow-up): one place that knows which
 * backend serves which software, so callers never branch on `EventSoftware`
 * themselves. See `./types.ts` for why this exists and what's tested.
 */
import { isMobilizon, type EventSoftware } from '../events';
import type { EventProviderBackend, PublicEventSummary } from './types';
import { mobilizonProvider } from './mobilizon';
import { gancioProvider } from './gancio';

export type { EventProviderBackend, PublicEventSummary, PublicEventPage } from './types';

const backends: Record<EventSoftware, EventProviderBackend> = {
	mobilizon: mobilizonProvider,
	gancio: gancioProvider
};

export function getEventProviderBackend(software: EventSoftware): EventProviderBackend {
	return backends[software];
}

export interface ProviderEventsResult {
	domain: string;
	events: PublicEventSummary[];
	/** Set when the domain isn't a supported event server, or listed nothing. */
	error: string | null;
	hasMore: boolean;
}

const EVENTS_PER_PROVIDER = 12;

/**
 * Turn the user's event-server providers (Settings → "Groups' events") into
 * public event listings, mirrors `discoverGroups` in `../groups.ts`. Only
 * Mobilizon is implemented (see `gancio.ts`): a non-Mobilizon domain gets an
 * honest "not supported yet" rather than a silent empty list, so the user
 * knows why nothing shows up.
 */
export async function discoverProviderEvents(
	domains: readonly string[],
	page = 1
): Promise<ProviderEventsResult[]> {
	return Promise.all(
		domains.map(async (domain): Promise<ProviderEventsResult> => {
			let software: EventSoftware | null = null;
			try {
				software = (await isMobilizon(`https://${domain}`)) ? 'mobilizon' : null;
			} catch {
				software = null;
			}
			if (!software) {
				return {
					domain,
					events: [],
					error: 'Not a supported event server yet (only Mobilizon is implemented).',
					hasMore: false
				};
			}
			const result = await getEventProviderBackend(software).listPublicEvents(domain, page, EVENTS_PER_PROVIDER);
			return {
				domain,
				events: result.events,
				error: result.events.length === 0 && page === 1 ? 'No public events listed.' : null,
				hasMore: result.events.length === EVENTS_PER_PROVIDER
			};
		})
	);
}
