/**
 * The search query language.
 *
 * One table, one parser. The catalogue in `operators.ts` is the single source
 * for every list any surface renders (the sheet, the rail, the wiki page and
 * the tests), so the documented operators cannot drift from the implemented
 * ones. Mastodon's own eight prefixes are supported verbatim; folklore
 * operators (`is:favourite`, `type:`) are deliberately absent, so nothing can
 * offer them.
 *
 * Local validation is the point of parsing at all: an operator-only query, an
 * impossible date or an out-of-set value is refused here with a reason, before
 * a request exists. Nothing in this module touches the network or a store.
 */
import { SEARCH_KINDS, type PrefixName, type SearchKind } from './types';
import { isKnownPrefix, operatorValueAllowed } from './operators';
import { I18nTags } from '$lib/i18n/tags';

export type Clause =
	| { type: 'term'; value: string; negated: boolean }
	| { type: 'phrase'; value: string; negated: boolean }
	| { type: 'prefix'; name: PrefixName; value: string; negated: boolean }
	| { type: 'sigil'; kind: SearchKind }
	| { type: 'tag'; value: string }
	| { type: 'account'; acct: string }
	| { type: 'url'; value: string };

/** Why a query needs fixing, and how loudly. `blocking` never reaches a server. */
export interface QueryProblem {
	kind:
		| 'operator-only'
		| 'invalid-date'
		| 'unknown-prefix'
		| 'invalid-language'
		| 'unknown-value'
		| 'unknown-sigil';
	severity: 'blocking' | 'hint';
	/** The offending token, quoted back to the user. */
	token?: string;
	/** i18n tag explaining what to change. */
	hintTag: string;
}

export interface ParsedQuery {
	clauses: Clause[];
	/** Kinds the query narrowed to; empty means every kind. */
	kinds: SearchKind[];
	/** What would be sent: sigils and unsupported prefixes removed. */
	text: string;
	problems: QueryProblem[];
}

export interface ParseOptions {
	/**
	 * Prefixes this server actually understands (from the capability profile).
	 * A prefix outside the list is stripped from the text instead of being sent
	 * as literal words; omitted means every prefix is forwarded.
	 */
	forwardedPrefixes?: readonly PrefixName[];
}

const SIGILS = new Set<string>(SEARCH_KINDS);

const DATE_RE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const LANGUAGE_RE = /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i;
const URL_RE = /^https?:\/\/\S+$/i;

/** Split on whitespace, keeping "quoted phrases" (and their `-` prefix) intact. */
function tokenize(raw: string): string[] {
	const tokens: string[] = [];
	const re = /(-?)"([^"]*)"|(\S+)/g;
	let match: RegExpExecArray | null;
	while ((match = re.exec(raw)) !== null) {
		if (match[2] !== undefined) tokens.push(`${match[1] ?? ''}"${match[2]}"`);
		else if (match[3] !== undefined) tokens.push(match[3]);
	}
	return tokens;
}

/**
 * True when the token is a real calendar date: a year, a year-month or a day.
 *
 * No range form: the server parses these values with `DateTime.iso8601`, which
 * cannot read a slash, so `before:2026-01-01/2026-02-01` is answered with a 422.
 * A range is refused here, with a reason, instead of being sent.
 */
export function isValidDateValue(value: string): boolean {
	if (!DATE_RE.test(value)) return false;
	const [year, month, day] = value.split('-').map(Number);
	if (year === undefined || Number.isNaN(year)) return false;
	if (month !== undefined && (month < 1 || month > 12)) return false;
	if (day !== undefined) {
		if (month === undefined) return false;
		const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
		if (day < 1 || day > daysInMonth) return false;
	}
	return true;
}

function stripNegation(token: string): { negated: boolean; rest: string } {
	if (token.startsWith('-') && token.length > 1) return { negated: true, rest: token.slice(1) };
	// A bare `+` is the explicit include form; the server does not need it.
	if (token.startsWith('+') && token.length > 1) return { negated: false, rest: token.slice(1) };
	return { negated: false, rest: token };
}

/**
 * Parse a raw query string into what it means, what to send, and what the rail
 * should complain about. Pure: same input, same output, no locale, no server.
 */
export function parseQuery(raw: string, options: ParseOptions = {}): ParsedQuery {
	const forwarded = options.forwardedPrefixes ?? null;
	const clauses: Clause[] = [];
	const kinds = new Set<SearchKind>();
	const problems: QueryProblem[] = [];
	/** Tokens that should reach the server, in the order the user typed them. */
	const sent: string[] = [];

	for (const rawToken of tokenize(raw)) {
		const { negated, rest } = stripNegation(rawToken);
		if (!rest) continue;
		/** The token as it should reach the server: `+` dropped, `-` kept. */
		const forwardToken = rawToken.startsWith('+') ? rest : rawToken;

		// A URL first: `https://…` would otherwise read as an unknown prefix.
		if (URL_RE.test(rest)) {
			clauses.push({ type: 'url', value: rest });
			sent.push(forwardToken);
			continue;
		}

		// !sigil narrows the kinds and is never forwarded.
		if (rest.startsWith('!')) {
			const name = rest.slice(1).toLowerCase();
			if (SIGILS.has(name)) {
				kinds.add(name as SearchKind);
				clauses.push({ type: 'sigil', kind: name as SearchKind });
			} else {
				problems.push({
					kind: 'unknown-sigil',
					severity: 'hint',
					token: rest,
					hintTag: I18nTags.search.fix_unknown_sigil
				});
				sent.push(forwardToken);
			}
			continue;
		}

		// A quoted phrase keeps its quotes: the server parses them itself.
		if (rest.startsWith('"') && rest.endsWith('"') && rest.length > 2) {
			clauses.push({ type: 'phrase', value: rest.slice(1, -1), negated });
			sent.push(forwardToken);
			continue;
		}

		const prefixMatch = /^([a-z]+):(.*)$/i.exec(rest);
		if (prefixMatch) {
			const name = prefixMatch[1]!.toLowerCase();
			const value = prefixMatch[2]!.trim();
			if (isKnownPrefix(name)) {
				const problem = validatePrefixValue(name, value, rest);
				if (problem) {
					problems.push(problem);
					// A hint-level problem degrades to a plain term, the way the
					// server itself treats an unrecognised value; a blocking one
					// must never be sent.
					if (problem.severity === 'hint') {
						clauses.push({ type: 'term', value: rest, negated });
						// Keep the token exactly as typed (`-` included): the server
						// would read the bare word as an include.
						sent.push(forwardToken);
					}
					continue;
				}
				clauses.push({ type: 'prefix', name, value, negated });
				// A prefix this server does not parse would arrive as literal text
				// ("has media") and pollute the results, so it is dropped instead.
				if (!forwarded || forwarded.includes(name)) sent.push(forwardToken);
				continue;
			}
			// An unrecognised prefix degrades to a plain term, the way a server
			// treats it, with a hint so the user is not left guessing.
			problems.push({
				kind: 'unknown-prefix',
				severity: 'hint',
				token: rest,
				hintTag: I18nTags.search.fix_unknown_prefix
			});
			clauses.push({ type: 'term', value: rest, negated });
			sent.push(forwardToken);
			continue;
		}

		if (rest.startsWith('#')) {
			clauses.push({ type: 'tag', value: rest.slice(1) });
			sent.push(forwardToken);
			continue;
		}

		if (rest.startsWith('@') && rest.length > 1) {
			clauses.push({ type: 'account', acct: rest.slice(1) });
			sent.push(forwardToken);
			continue;
		}

		clauses.push({ type: 'term', value: rest, negated });
		sent.push(forwardToken);
	}

	// A query that is only operators (`in:library`, `from:me`) has nothing to
	// search for; the two self-scoped forms are the exception.
	const hasTerm = clauses.some(
		(clause) => clause.type === 'term' || clause.type === 'phrase' || clause.type === 'tag' || clause.type === 'account' || clause.type === 'url'
	);
	// A bare sigil means "browse this kind", not "search for the word"; it is a
	// complete instruction on its own.
	const onlySigils = clauses.length > 0 && clauses.every((clause) => clause.type === 'sigil');
	const selfScoped = clauses.some(
		(clause) =>
			clause.type === 'prefix' &&
			((clause.name === 'in' && clause.value === 'library') ||
				(clause.name === 'from' && clause.value === 'me'))
	);
	if (!hasTerm && clauses.length > 0 && !selfScoped && !onlySigils) {
		problems.push({
			kind: 'operator-only',
			severity: 'blocking',
			hintTag: I18nTags.search.fix_operator_only
		});
	}

	return { clauses, kinds: SEARCH_KINDS.filter((kind) => kinds.has(kind)), text: sent.join(' '), problems };
}

/** Validate one prefix's value; returns a problem when it cannot be sent. */
function validatePrefixValue(name: PrefixName, value: string, token: string): QueryProblem | null {
	if (!value) {
		return { kind: 'unknown-value', severity: 'blocking', token, hintTag: I18nTags.search.fix_operator_only };
	}
	if (name === 'before' || name === 'after' || name === 'during') {
		if (!isValidDateValue(value)) {
			return { kind: 'invalid-date', severity: 'blocking', token, hintTag: I18nTags.search.fix_invalid_date };
		}
		return null;
	}
	if (name === 'language') {
		if (!LANGUAGE_RE.test(value)) {
			// The server treats an unrecognised value as a term, so do we.
			return {
				kind: 'invalid-language',
				severity: 'hint',
				token,
				hintTag: I18nTags.search.fix_invalid_language
			};
		}
		return null;
	}
	if (!operatorValueAllowed(name, value)) {
		return { kind: 'unknown-value', severity: 'blocking', token, hintTag: I18nTags.search.fix_unknown_value };
	}
	return null;
}

const HANDLE_RE = /^@?[\p{L}\p{N}_.-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}$/u;

/**
 * True when the term is a full handle (`name@server.tld`, leading `@` optional).
 * Only a full handle is worth a remote resolution; a bare word is not, which is
 * what keeps typing from fanning out lookups.
 */
export function looksLikeHandle(term: string): boolean {
	return HANDLE_RE.test(term.trim());
}

/** Blocking problems only: a query with one of these must never be sent. */
export function blockingProblems(problems: readonly QueryProblem[]): QueryProblem[] {
	return problems.filter((problem) => problem.severity === 'blocking');
}

/** True when the query can be sent as it stands. */
export function isSendable(parsed: ParsedQuery, minimumLength = 2): boolean {
	if (blockingProblems(parsed.problems).length > 0) return false;
	return parsed.text.trim().length >= minimumLength;
}
