<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { browser } from '$app/environment';
	import { goto, afterNavigate } from '$app/navigation';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { searchSurface } from '$lib/stores/searchSurface';
	import { detectSNS } from '$lib/api/detect';
	import { serverBackends } from '$lib/search/backends';
	import { executeSearch, panelKinds } from '$lib/search/execute';
	import { blockingProblems, parseQuery } from '$lib/search/query';
	import { SEARCH_ENTRY_QUERY, searchEntryFor, type SearchEntry } from '$lib/search/entry';
	import { searchHref, searchPrefillHref } from '$lib/search/urlQuery';
	import { isKnownPrefix } from '$lib/search/operators';
	import { buildProfile, detectFullText } from '$lib/search/capabilities';
	import { recentSearches } from '$lib/search/recentSearches';
	import {
		optimisticProfile,
		type KindStatus,
		type PrefixName,
		type SearchKind,
		type SearchProfile,
		type SearchResult
	} from '$lib/search/types';
	import SearchPanel from '$lib/components/SearchPanel.svelte';
	import SearchField from '$lib/components/SearchField.svelte';

	/**
	 * The Topbar's "Search the Fediverse" box.
	 *
	 * The field owns what the user typed; the panel owns the presentation; this
	 * component owns the request rules:
	 *
	 * - one request per debounce, at most (typing is the expensive path),
	 * - the last response wins: every run takes a sequence number and a stale one
	 *   is dropped, so a slow earlier answer can never replace a newer,
	 * - two characters minimum, matching the server's own rule,
	 * - a query with a blocking problem is never sent; the rail says what to fix,
	 * - place search waits for Enter (the maps provider forbids typing load),
	 * - detection never blocks the box: an unknown profile searches everything.
	 */
	const DEBOUNCE_MS = 300;
	const MIN_LENGTH = 2;

	let query = $state($searchSurface.query);
	let caret = $state(0);
	let open = $state(false);
	let inputEl = $state<HTMLInputElement | null>(null);
	let wrapperEl = $state<HTMLDivElement | null>(null);
	/** The results surface itself: a press inside it is never a dismissal. */
	let panelEl = $state<HTMLElement | null>(null);
	/**
	 * Set when the panel was closed *by a dismissal* (a press outside the
	 * surface, Escape), cleared only by a deliberate focus of the field.
	 *
	 * The bug this latch fixes: `close()` set `open = false` while the
	 * caret stayed in the bar, so the next keystroke, or a focus the browser
	 * restored on the person's behalf, walked straight back into the panel and
	 * the search could only be left by completing it. Releasing the focus is the
	 * cause-level half of the fix; the latch is what keeps a focus the app
	 * produced from counting as intent to re-open.
	 */
	let dismissed = $state(false);

	/**
	 * Which entry this width gets. Below 481px the bar spends no
	 * width on search: the magnifier is a link to `/search`, whose first row is
	 * the field. Above it the field stays here and keeps opening the panel.
	 *
	 * Decided from the viewport rather than from CSS alone, so the split has one
	 * answer a test can hold; the stylesheet carries the same 480px and the
	 * helper builds the query from the same number. The width read is the root
	 * element's client width, the layout viewport a media query asks about,
	 * and not `innerWidth`, which adds the scrollbar: with one, a 490px window
	 * would call itself "field" while the stylesheet had already hidden the
	 * field, and the leftover button opens a panel with nowhere to type. The
	 * wide answer is the pre-hydration one, so a phone renders the slot's 40px
	 * magnifier and swaps it for the link without moving anything.
	 */
	let entry = $state<SearchEntry>('field');
	$effect(() => {
		if (!browser) return;
		const media = window.matchMedia(SEARCH_ENTRY_QUERY);
		const apply = () =>
			untrack(() => {
				const next = searchEntryFor(document.documentElement.clientWidth);
				if (next === entry) return;
				entry = next;
				// The panel is a surface the field opens. A window that narrows
				// with it open would leave results hanging over a slot that is now
				// only a link, so the split closes what it can no longer host
				//.
				if (next === 'page' && open) close();
			});
		apply();
		media.addEventListener('change', apply);
		return () => media.removeEventListener('change', apply);
	});

	let results = $state<SearchResult[]>([]);
	let loading = $state(false);
	/** Kinds the server had more of than the panel shows. */
	let truncated = $state<SearchKind[]>([]);
	let lastStatus = $state<Partial<Record<SearchKind, KindStatus>>>({});
	let lastKinds = $state<SearchKind[]>([]);
	/** Facts about this run the person should see (a filtered listing, say). */
	let notices = $state<string[]>([]);

	/** What this server can answer; optimistic until detection lands. */
	let profile = $state<SearchProfile>(optimisticProfile());

	/** Last-run id: only the response whose id still matches may write state. */
	let sequence = 0;

	const parsed = $derived(parseQuery(query, { forwardedPrefixes: profile.forwardedPrefixes }));
	const fixes = $derived(blockingProblems(parsed.problems));
	const text = $derived(parsed.text.trim());
	/** A bare sigil browses that kind instead of searching for the sigil word. */
	const browseOnly = $derived(text.length === 0 && parsed.kinds.length > 0);
	const ready = $derived((text.length >= MIN_LENGTH || browseOnly) && fixes.length === 0);

	/** The prefix the caret sits inside, so the rail can offer its values. */
	const activePrefix = $derived<PrefixName | null>(assertPrefix(tokenAt(query, caret).text));

	/** While typing, the kinds that answer without a deliberate submit. */
	const typingKinds = $derived<SearchKind[]>(panelKinds(parsed.kinds, false));

	const failedAll = $derived(
		ready &&
			!loading &&
			lastKinds.length > 0 &&
			lastKinds.every((kind) => {
				const status = lastStatus[kind];
				return status === 'error' || status === 'rate-limited';
			})
	);
	const count = $derived(results.length);

	function assertPrefix(tokenText: string): PrefixName | null {
		const name = /^([a-z]+):/i.exec(tokenText)?.[1]?.toLowerCase();
		return name && isKnownPrefix(name) ? name : null;
	}

	/** The whitespace-delimited token under the caret, for in-place insertion. */
	function tokenAt(value: string, at: number): { start: number; end: number; text: string } {
		let start = at;
		let end = at;
		while (start > 0 && !/\s/.test(value[start - 1]!)) start--;
		while (end < value.length && !/\s/.test(value[end]!)) end++;
		return { start, end, text: value.slice(start, end) };
	}

	// What this server can do. Detection is cached (a day per server) and never
	// awaited by the first keystroke: until it resolves, the optimistic profile
	// searches everything.
	$effect(() => {
		if (!browser) return;
		const server = $auth.mastodonServerUri ?? '';
		const loggedIn = Boolean($auth.accessToken);
		const providers = {
			eventProviders: $settings.eventProviders.length > 0,
			groupProviders: $settings.groupProviders.length > 0,
			mapsProvider: Boolean($settings.mapsSearchProvider)
		};
		let cancelled = false;
		Promise.all([
			server ? detectSNS(server).catch(() => 'mastodon') : Promise.resolve('mastodon'),
			server ? detectFullText(server, { loggedIn: Boolean($auth.accessToken) }) : Promise.resolve(null)
		]).then(([software, fullText]) => {
			if (cancelled) return;
			profile = buildProfile({ software, fullText, loggedIn, ...providers });
		});
		return () => {
			cancelled = true;
		};
	});

	// A programmatic open (Places' "search here", the waffle's Help entry) sets
	// the field's value and asks for focus; the token makes every open count.
	// Only the token is a dependency: the store's query changes on every
	// keystroke, and tracking it here would reset the caret to the end after
	// the first prefill.
	let lastFocusToken = 0;
	$effect(() => {
		const token = $searchSurface.focusToken;
		if (token === 0 || token === lastFocusToken) return;
		lastFocusToken = token;
		const prefill = untrack(() => $searchSurface.query);
		// On a phone this component's whole entry is the page, and the panel has
		// no field of its own, so opening it here would be exactly the
		// surface-without-a-field the rule forbids. Land on `/search`
		// instead, prefill intact, so the caller's query still reaches a field.
		if (entry === 'page') {
			void goto(searchPrefillHref(prefill));
			return;
		}
		query = prefill;
		// The caller asked for the field, so the caret belongs there: nothing
		// about a previous dismissal survives an explicit open.
		dismissed = false;
		open = true;
		void tick().then(() => {
			inputEl?.focus();
			const end = prefill.length;
			inputEl?.setSelectionRange(end, end);
			caret = end;
		});
	});

	// One request per debounce. A new keystroke clears the pending timer, bumps
	// the sequence (so a response already in flight is stale from that moment,
	// not only once the next request starts), and ABORTS the run it superseded,
	// so a dead query cannot keep spending the server's request budget.
	$effect(() => {
		if (!browser) return;
		// Reading `text` makes this effect re-run on every keystroke. Every run
		// supersedes what is still in flight, so a slow answer for the previous
		// query can never paint over a field that already holds a newer one.
		const wanted = text;
		sequence += 1;
		const controller = new AbortController();
		if (!wanted || !open || !ready || typingKinds.length === 0) {
			controller.abort();
			results = [];
			lastStatus = {};
			lastKinds = [];
			notices = [];
			truncated = [];
			loading = false;
			return;
		}
		const timer = setTimeout(() => void run(controller.signal), DEBOUNCE_MS);
		return () => {
			clearTimeout(timer);
			// Superseded by the next keystroke, or the panel closed.
			controller.abort();
		};
	});

	// Closing the panel (Escape, a click outside, a route change) must not leave
	// a response racing to paint over the timeline.
	//
	// The press is listened for in the CAPTURE phase: a target with its own
	// `pointerdown` handler (a status card's menu, a drag, a chevron) can stop
	// propagation on the way up, and a dismissal that only runs on the bubble
	// phase would simply never happen for those targets, the panel then stays
	// over the page it was meant to leave. Capture cannot be swallowed from below.
	$effect(() => {
		if (!browser || !open) return;
		function onPointerDown(event: PointerEvent) {
			if (insideSurface(event)) return;
			close(true);
		}
		document.addEventListener('pointerdown', onPointerDown, { capture: true });
		return () => document.removeEventListener('pointerdown', onPointerDown, { capture: true });
	});

	/**
	 * Is this press part of the search surface? Both halves count: the field's
	 * wrapper AND the results panel. The panel is `position: fixed`, so it reads
	 * as "outside" the field to anything that only knows the wrapper, a press on
	 * a result row would then dismiss the very results it was aimed at. Naming
	 * both is the inclusive test.
	 */
	function insideSurface(event: Event): boolean {
		const path = event.composedPath();
		return (wrapperEl !== null && path.includes(wrapperEl)) || (panelEl !== null && path.includes(panelEl));
	}

	// A result activation navigates: the panel it opened from must not survive the
	// route it selected. Nothing is released here, the person is on their way to
	// the destination, and pulling focus out from under a click is what makes the
	// next keystroke land nowhere.
	afterNavigate(({ from }) => {
		if (from && open) close();
	});

	async function run(signal: AbortSignal): Promise<void> {
		if (!ready || signal.aborted) return;
		const id = ++sequence;
		const kinds = typingKinds;
		loading = true;
		const collected: string[] = [];
		const backends = serverBackends({
			eventProviders: $settings.eventProviders,
			groupProviders: $settings.groupProviders,
			mapsProvider: $settings.mapsSearchProvider,
			signal,
			onNotice: (tag) => {
				if (!collected.includes(tag)) collected.push(tag);
			}
		});
		const outcome = await executeSearch({ text, kinds }, backends, { profile });
		if (id !== sequence || signal.aborted) return;
		notices = collected;
		results = outcome.results;
		lastStatus = outcome.status;
		lastKinds = kinds;
		truncated = outcome.truncated;
		loading = false;
	}

	function openPanel(): void {
		dismissed = false;
		open = true;
		if (!$searchSurface.open) searchSurface.open(query);
	}

	/**
	 * The one close. `dismiss` is the difference between "the person walked away
	 * from this surface" and "this surface did its job":
	 *
	 * - a dismissal releases the caret. Leaving it in the bar is what made the
	 *   panel come back on the next keystroke;
	 * - Enter (`submit`) and an activated result do **not** release it: the first
	 *   is on its way to the results page through the form the field belongs to,
	 *   and the second belongs to the control that was clicked.
	 */
	function close(dismiss = false): void {
		open = false;
		searchSurface.close();
		if (!dismiss) return;
		dismissed = true;
		inputEl?.blur();
	}

	/**
	 * Focus arriving in the field. After a dismissal this is either the focus the
	 * app produced (a programmatic open racing the release) or the caret the
	 * browser hand back, never the person asking for the panel. A deliberate one
	 * still opens it: a Tab (which is `:focus-visible`) or a click, which lands
	 * here through `onFieldClick`.
	 */
	function onFieldFocus(): void {
		if (dismissed) {
			if (!inputEl?.matches(':focus-visible')) return;
			dismissed = false;
		}
		openPanel();
	}

	function onFieldInput(): void {
		syncCaret();
		searchSurface.setQuery(query);
		// Typing straight after a dismissal must not resurrect the panel over the
		// page the person just went back to.
		if (dismissed) return;
		if (!open) openPanel();
	}

	/**
	 * A press in the field is unambiguous intent, so it clears the latch a
	 * dismissal set and opens the panel even where focus alone would not.
	 */
	function onFieldClick(): void {
		syncCaret();
		if (!open) openPanel();
	}

	function clear(): void {
		query = '';
		caret = 0;
		searchSurface.setQuery('');
		inputEl?.focus();
	}

	/** Put `replacement` where the caret's token is, then place the caret after it. */
	function replaceToken(replacement: string): void {
		const el = inputEl;
		if (!el) return;
		const at = el.selectionStart ?? query.length;
		const token = tokenAt(query, at);
		const next = query.slice(0, token.start) + replacement + query.slice(token.end);
		const nextCaret = token.start + replacement.length;
		query = next;
		caret = nextCaret;
		searchSurface.setQuery(next);
		if (!open) openPanel();
		void tick().then(() => {
			el.focus();
			el.setSelectionRange(nextCaret, nextCaret);
		});
	}

	/**
	 * Insert from the sheet/rail. A trailing `:` means "a prefix, the value comes
	 * next", so the caret lands where the value belongs; a bare value completes
	 * the prefix already under the caret; anything else is inserted as a token.
	 */
	function insert(entry: string): void {
		if (entry.endsWith(':')) {
			replaceToken(entry);
			return;
		}
		if (!entry.startsWith('!')) {
			// A value: complete the prefix the caret is inside (has: -> has:media).
			const token = tokenAt(query, inputEl?.selectionStart ?? caret);
			const name = assertPrefix(token.text);
			if (name) {
				replaceToken(`${name}:${entry}`);
				return;
			}
		}
		const token = tokenAt(query, inputEl?.selectionStart ?? caret);
		replaceToken(token.text.startsWith('!') ? entry : `${entry} `);
	}

	function recall(entry: string): void {
		query = entry;
		caret = entry.length;
		searchSurface.setQuery(entry);
		openPanel();
		void tick().then(() => {
			inputEl?.focus();
			inputEl?.setSelectionRange(caret, caret);
		});
	}

	/**
	 * Escape is the only key this placement adds. Enter is the control's own
	 * form submit, so the key, the magnifier and a phone keyboard's
	 * Search key all reach `submit` by one path instead of three.
	 */
	function onKeydown(event: KeyboardEvent): void {
		if (event.key !== 'Escape') return;
		event.preventDefault();
		if (query) clear();
		// Escape is a dismissal like a press on the page behind the panel, so the
		// caret leaves with the panel.
		else close(true);
	}

	/**
	 * Enter opens the full, shareable results page: the query lives
	 * in the URL, so the search can be bookmarked, shared and reloaded. The URL
	 * itself is `urlQuery.ts`'s, shared with `/search`'s own submission, so the
	 * two entries cannot encode a query differently.
	 */
	function submit(): void {
		recentSearches.remember(query);
		close();
		void goto(searchHref(query));
	}

	function syncCaret(): void {
		caret = inputEl?.selectionStart ?? query.length;
	}
</script>

<div class="search-surface" bind:this={wrapperEl}>
	<SearchField
		variant={entry === 'page' ? 'entry' : 'bar'}
		bind:value={query}
		bind:inputEl
		onfocus={onFieldFocus}
		oninput={onFieldInput}
		onclear={() => {
			syncCaret();
			searchSurface.setQuery('');
		}}
		onclick={onFieldClick}
		onkeyup={syncCaret}
		onkeydown={onKeydown}
		onsubmit={() => (ready ? submit() : openPanel())}
	/>

	{#if open}
		<SearchPanel
			bind:rootEl={panelEl}
			{results}
			{loading}
			failed={failedAll}
			{truncated}
			{ready}
			problems={parsed.problems}
			{profile}
			kinds={parsed.kinds}
			{query}
			{activePrefix}
			{notices}
			recent={$recentSearches}
			oninsert={insert}
			onrecall={recall}
			onclearrecent={() => recentSearches.clear()}
			reduceMotion={$settings.reduceMotion}
		/>
		<span class="sr-only" aria-live="polite">
			{#if ready && !loading}
				{$t(I18nTags.search.result_count, { count })}
			{/if}
		</span>
	{/if}
</div>

<style>
	.search-surface {
		width: 100%;
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}
</style>
