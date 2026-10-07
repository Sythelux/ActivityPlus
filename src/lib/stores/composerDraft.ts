import { writable } from 'svelte/store';

/**
 * Text to prefill the next time the composer opens (e.g. the Gathering button
 * drafting "Hanging out now: <url>"). The composer consumes and clears it.
 */
export const composerDraft = writable<string | null>(null);
