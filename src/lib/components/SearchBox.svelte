<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { t } from '$lib/i18n';
	import { I18nTags } from '$lib/i18n/tags';
	import { auth } from '$lib/stores/auth';
	import { settings } from '$lib/stores/settings';
	import { searchSurface } from '$lib/stores/searchSurface';
	import { detectSNS } from '$lib/api/detect';
	import { serverBackends } from '$lib/search/backends';
	import { executeSearch, panelKinds } from '$lib/search/execute';
	import { blockingProblems, parseQuery } from '$lib/search/query';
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

	/**
	 * The Topbar's "Search the Fediverse" box (issues #76, #78, #79, #80).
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

	let results = $state<SearchResult[]>([]);
	let loading = $state(false);
	/** Kinds the server had more of than the panel shows (#136). */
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
		query = prefill;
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
	// so a dead query cannot keep spending the server's request budget (#78).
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
	$effect(() => {
		if (!browser || !open) return;
		function onPointerDown(event: PointerEvent) {
			if (wrapperEl && !event.composedPath().includes(wrapperEl)) close();
		}
		document.addEventListener('pointerdown', onPointerDown);
		return () => document.removeEventListener('pointerdown', onPointerDown);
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
		open = true;
		if (!$searchSurface.open) searchSurface.open(query);
	}

	function close(): void {
		open = false;
		searchSurface.close();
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
		open = true;
		void tick().then(() => {
			inputEl?.focus();
			inputEl?.setSelectionRange(caret, caret);
		});
	}

	function onKeydown(event: KeyboardEvent): void {
		if (event.key === 'Escape') {
			event.preventDefault();
			if (query) clear();
			else {
				close();
				inputEl?.blur();
			}
			return;
		}
		if (event.key === 'Enter') {
			event.preventDefault();
			if (ready) submit();
		}
	}

	/**
	 * Enter opens the full, shareable results page (issue #84): the query lives
	 * in the URL, so the search can be bookmarked, shared and reloaded.
	 */
	function submit(): void {
		recentSearches.remember(query);
		close();
		void goto(`/search?q=${encodeURIComponent(query)}`);
	}

	function syncCaret(): void {
		caret = inputEl?.selectionStart ?? query.length;
	}
</script>

<div class="search-surface" bind:this={wrapperEl}>
	<div class="search-box">
		<input
			class="search-input"
			type="search"
			bind:this={inputEl}
			bind:value={query}
			placeholder={$t(I18nTags.drawer.search_placeholder)}
			aria-label={$t(I18nTags.drawer.search_placeholder)}
			onfocus={openPanel}
			oninput={() => {
				syncCaret();
				searchSurface.setQuery(query);
				if (!open) openPanel();
			}}
			onclick={syncCaret}
			onkeyup={syncCaret}
			onkeydown={onKeydown}
		/>
		<button
			class="search-btn"
			type="button"
			aria-label={$t(I18nTags.drawer.search_placeholder)}
			onclick={() => (ready ? submit() : openPanel())}
		>
			<span class="material-symbols-outlined search-btn-icon">search</span>
		</button>
	</div>

	{#if open}
		<SearchPanel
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
	.search-box {
		display: flex;
		width: 100%;
	}
	.search-input {
		flex: 1;
		min-width: 0;
		height: 32px;
		padding: 0 12px;
		background: var(--input-bg);
		border: 1px solid transparent;
		border-right: none;
		font-size: 13px;
		font-family: inherit;
		outline: none;
		color: var(--text);
	}
	.search-input:focus {
		background: var(--card-bg);
		border-color: var(--primary);
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
	}
	.search-input::placeholder {
		color: var(--secondary-text);
	}
	.search-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 40px;
		height: 32px;
		background: var(--primary);
		border: none;
		cursor: pointer;
		transition: filter 0.16s;
		flex-shrink: 0;
	}
	.search-btn:hover {
		filter: brightness(0.88);
	}
	.search-btn-icon {
		font-size: 16px;
		color: var(--alternate-text);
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
	/* Last rung, matched with the Topbar's `max-width: 480px` slot rule: below
	   it the bar has no room for a field beside five destinations and four
	   actions, so the box is its icon, the 40px button that opens the panel.
	   Every wider width keeps the field. */
	@media (max-width: 480px) {
		.search-input {
			display: none;
		}
		.search-btn {
			border-radius: 2px;
		}
	}
</style>
