/**
 * Parser seam.
 *
 * Table-driven: input string in, parsed meaning out, plus the exact text that
 * would be sent. No network, no DOM, no locale.
 */
import { describe, expect, it } from 'vitest';
import { blockingProblems, isSendable, isValidDateValue, parseQuery } from './query';
import { ALL_PREFIXES } from './types';

/** Prefix clauses of one parse result. Assert on the parse under test, never a re-parse. */
function prefixClauses(parsed: ReturnType<typeof parseQuery>) {
	return parsed.clauses.filter((clause) => clause.type === 'prefix');
}

describe('parseQuery: prefixes', () => {
	it('understands and forwards all eight Mastodon prefixes', () => {
		const parsed = parseQuery(
			'cats has:media is:reply language:de from:me before:2026-01-31 after:2025-01-01 during:2026-01 in:library'
		);

		expect(prefixClauses(parsed)).toHaveLength(8);
		expect(parsed.text).toBe(
			'cats has:media is:reply language:de from:me before:2026-01-31 after:2025-01-01 during:2026-01 in:library'
		);
		expect(parsed.problems).toHaveLength(0);
	});

	it('keeps a negated prefix while forwarding it', () => {
		const parsed = parseQuery('cats -has:media');
		expect(parsed.clauses).toContainEqual({ type: 'prefix', name: 'has', value: 'media', negated: true });
		expect(parsed.text).toBe('cats -has:media');
	});

	it('accepts a single + as the explicit include form and drops the plus', () => {
		const parsed = parseQuery('+cats');
		expect(parsed.clauses).toContainEqual({ type: 'term', value: 'cats', negated: false });
		expect(parsed.text).toBe('cats');
	});

	it('strips a prefix this server does not parse instead of sending it as words', () => {
		const parsed = parseQuery('cats has:media', { forwardedPrefixes: [] });
		expect(parsed.text).toBe('cats');
		// The parse under test still UNDERSTANDS `has:media`; what changed is that
		// it is not forwarded, and it must not come back as a term the server
		// would search for as literal text.
		expect(parsed.clauses).toEqual([
			{ type: 'term', value: 'cats', negated: false },
			{ type: 'prefix', name: 'has', value: 'media', negated: false }
		]);
		expect(parsed.problems).toHaveLength(0);
	});

	it('keeps from: on GoToSocial and drops everything else', () => {
		const parsed = parseQuery('cats has:media from:me', { forwardedPrefixes: ['from'] });
		expect(parsed.text).toBe('cats from:me');
		expect(prefixClauses(parsed)).toEqual([
			{ type: 'prefix', name: 'has', value: 'media', negated: false },
			{ type: 'prefix', name: 'from', value: 'me', negated: false }
		]);
	});
});

describe('parseQuery: shapes', () => {
	it('keeps a quoted phrase quoted', () => {
		const parsed = parseQuery('"exact phrase" cats');
		expect(parsed.clauses).toContainEqual({ type: 'phrase', value: 'exact phrase', negated: false });
		expect(parsed.text).toBe('"exact phrase" cats');
	});

	it('reads hashtags, handles and urls as their own clauses', () => {
		const parsed = parseQuery('#cats @syd@example.social https://example.social/@syd/1');
		expect(parsed.clauses).toContainEqual({ type: 'tag', value: 'cats' });
		expect(parsed.clauses).toContainEqual({ type: 'account', acct: 'syd@example.social' });
		expect(parsed.clauses).toContainEqual({
			type: 'url',
			value: 'https://example.social/@syd/1'
		});
		expect(parsed.text).toBe('#cats @syd@example.social https://example.social/@syd/1');
	});

	it('leaves a :shortcode: as a word', () => {
		const parsed = parseQuery(':cat:');
		expect(parsed.clauses).toContainEqual({ type: 'term', value: ':cat:', negated: false });
	});
});

describe('parseQuery: sigils', () => {
	it('unions kinds and never forwards the sigil', () => {
		const parsed = parseQuery('climate !event !place');
		expect(parsed.kinds).toEqual(['event', 'place']);
		expect(parsed.text).toBe('climate');
	});

	it('treats a bare sigil as a browse with no keyword', () => {
		const parsed = parseQuery('!event');
		expect(parsed.kinds).toEqual(['event']);
		expect(parsed.text).toBe('');
		expect(parsed.problems).toHaveLength(0);
	});

	it('reports an unknown sigil as a hint and searches it as a word', () => {
		const parsed = parseQuery('!nope cats');
		expect(parsed.problems.map((problem) => problem.kind)).toContain('unknown-sigil');
		expect(parsed.text).toBe('!nope cats');
	});
});

describe('parseQuery: local refusals', () => {
	it('refuses an operator-only query but allows in:library and from:me', () => {
		const only = parseQuery('has:media');
		expect(blockingProblems(only.problems).map((problem) => problem.kind)).toEqual(['operator-only']);
		expect(isSendable(only)).toBe(false);

		expect(isSendable(parseQuery('in:library'))).toBe(true);
		expect(isSendable(parseQuery('from:me'))).toBe(true);
	});

	it('refuses an impossible date and does not send it', () => {
		const parsed = parseQuery('cats before:2026-02-31');
		expect(blockingProblems(parsed.problems).map((problem) => problem.kind)).toEqual(['invalid-date']);
		expect(parsed.text).toBe('cats');
	});

	it('refuses a value the protocol does not support', () => {
		for (const raw of ['cats is:favourite', 'cats has:imagegallery', 'cats in:favourites']) {
			expect(blockingProblems(parseQuery(raw).problems).map((problem) => problem.kind)).toEqual([
				'unknown-value'
			]);
		}
	});

	it('degrades an unknown prefix to a term with a hint', () => {
		const parsed = parseQuery('cats type:post');
		expect(parsed.clauses).toContainEqual({ type: 'term', value: 'type:post', negated: false });
		expect(parsed.text).toBe('cats type:post');
		expect(parsed.problems.map((problem) => problem.kind)).toContain('unknown-prefix');
	});

	it('degrades a bad language code to a term with a hint', () => {
		const parsed = parseQuery('cats language:german');
		expect(parsed.text).toBe('cats language:german');
		expect(parsed.problems.map((problem) => problem.kind)).toContain('invalid-language');
	});
});

describe('isValidDateValue', () => {
	it('accepts a year, a month and a day', () => {
		for (const value of ['2026', '2026-01', '2026-01-31']) {
			expect(isValidDateValue(value), value).toBe(true);
		}
	});

	it('rejects a nonexistent day, month or an unparseable value', () => {
		for (const value of ['2026-13', '2025-02-29', '31-01-2026', 'yesterday', '2026-01-01/']) {
			expect(isValidDateValue(value), value).toBe(false);
		}
	});

	it('rejects a range, which the server cannot parse', () => {
		for (const value of ['2025-12-01/2026-01-31', '2026/2027']) {
			expect(isValidDateValue(value), value).toBe(false);
		}
	});
});

describe('parseQuery: date values', () => {
	it('refuses a range on before, after and during and never sends it', () => {
		for (const prefix of ['before', 'after', 'during']) {
			const parsed = parseQuery(`cats ${prefix}:2026-01-01/2026-02-01`);
			expect(blockingProblems(parsed.problems).map((problem) => problem.kind), prefix).toEqual([
				'invalid-date'
			]);
			expect(parsed.text, prefix).toBe('cats');
			expect(isSendable(parsed), prefix).toBe(false);
		}
	});
});

describe('parseQuery: forwarded prefix list', () => {
	it('forwards every prefix when the server is unknown', () => {
		const parsed = parseQuery('cats during:2026-01', { forwardedPrefixes: ALL_PREFIXES });
		expect(parsed.text).toBe('cats during:2026-01');
	});
});
