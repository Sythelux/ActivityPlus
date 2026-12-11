import { I18nTags } from '$lib/i18n/tags';

/**
 * The five archetypes a Mastodon server can put in a report, mapped to the
 * i18n tags that hold Mastodon's own name and one-line description. No
 * component builds a key from a string: it asks here, and an unknown value
 * from a future server yields `null`, so no archetype is drawn.
 */
export type ArchetypeValue = 'lurker' | 'booster' | 'pollster' | 'replier' | 'oracle';

export interface Archetype {
	value: ArchetypeValue;
	nameTag: string;
	descTag: string;
}

const W = I18nTags.wrapped;

const ARCHETYPES: Record<ArchetypeValue, Archetype> = {
	lurker: { value: 'lurker', nameTag: W.archetype_lurker_name, descTag: W.archetype_lurker_desc },
	booster: { value: 'booster', nameTag: W.archetype_booster_name, descTag: W.archetype_booster_desc },
	pollster: { value: 'pollster', nameTag: W.archetype_pollster_name, descTag: W.archetype_pollster_desc },
	replier: { value: 'replier', nameTag: W.archetype_replier_name, descTag: W.archetype_replier_desc },
	oracle: { value: 'oracle', nameTag: W.archetype_oracle_name, descTag: W.archetype_oracle_desc }
};

export function resolveArchetype(value: unknown): Archetype | null {
	return typeof value === 'string' && Object.hasOwn(ARCHETYPES, value) ? ARCHETYPES[value as ArchetypeValue] : null;
}

/**
 * The ring colour of each archetype's badge: an existing area colour token,
 * so the badge follows the theme. Real illustrations can replace the badge
 * later; the colour stays the archetype's identity.
 */
export const ARCHETYPE_COLOR: Record<ArchetypeValue, string> = {
	lurker: 'var(--area-gatherings)',
	booster: 'var(--area-groups)',
	pollster: 'var(--area-events)',
	replier: 'var(--area-people)',
	oracle: 'var(--area-whats-hot)'
};
