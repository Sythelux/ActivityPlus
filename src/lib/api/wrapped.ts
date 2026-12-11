import { get } from 'svelte/store';
import type { Entity } from 'megalodon';
import { auth } from '$lib/stores/auth';
import { gateFetch, type RequestPriority } from './http';

/**
 * The year report a Mastodon server builds for its own users, read with raw
 * requests because megalodon wraps none of it. Same shape as `accountExtras.ts`:
 * `gateFetch`, a bearer token, and `null` on any failure, so a server without
 * the feature simply yields nothing.
 */

export interface AnnualReportTopHashtag {
	name: string;
	count: number;
}

export interface AnnualReportTimeSeries {
	month: number;
	statuses: number;
	followers: number;
}

/** The current report shape: totals only, one hashtag, one highlighted post. */
export interface AnnualReportData2 {
	archetype: string;
	time_series: AnnualReportTimeSeries[];
	top_hashtags: AnnualReportTopHashtag[];
	top_statuses: {
		by_reblogs?: string | null;
		by_replies?: string | null;
		by_favourites?: string | null;
	};
}

interface AnnualReportBase {
	year: number;
	share_url: string | null;
	account_id: string;
}

export interface AnnualReportSchema2 extends AnnualReportBase {
	schema_version: 2;
	data: AnnualReportData2;
}

/** Older servers (4.3 to 4.5) hold a richer but different shape; only the archetype is read. */
export interface AnnualReportSchema1 extends AnnualReportBase {
	schema_version: 1;
	data: { archetype?: string } & Record<string, unknown>;
}

export type AnnualReport = AnnualReportSchema1 | AnnualReportSchema2;

export interface AnnualReportResponse {
	report: AnnualReport;
	accounts: Entity.Account[];
	statuses: Entity.Status[];
}

export type WrappedState = 'eligible' | 'generating' | 'available' | 'ineligible';

export interface GenerateResult {
	accepted: boolean;
	/** Seconds until the next state poll, when the server sent a hint. */
	retry: number | null;
}

/** Seconds to wait between state polls when the server gave no hint. */
export const DEFAULT_RETRY_SECONDS = 2;

/** `id="x", retry=2` to `2`. `null` when the header is absent or carries no usable retry. */
export function parseAsyncRefresh(value: string | null | undefined): number | null {
	if (!value) return null;
	const m = /(?:^|[\s,;])retry\s*=\s*"?(\d+(?:\.\d+)?)"?/i.exec(value);
	if (!m) return null;
	const n = Number(m[1]);
	return Number.isFinite(n) && n > 0 ? n : null;
}

export function server(): string | null {
	const { mastodonServerUri } = get(auth);
	return mastodonServerUri ? mastodonServerUri.replace(/\/+$/, '') : null;
}

/** A raw request against the signed-in server. `null` when there is no server or the request throws. */
export async function rawRequest(
	path: string,
	opts: { method?: 'GET' | 'POST'; priority?: RequestPriority } = {}
): Promise<Response | null> {
	const { accessToken } = get(auth);
	const base = server();
	if (!base) return null;
	try {
		return await gateFetch(`${base}${path}`, {
			method: opts.method ?? 'GET',
			priority: opts.priority ?? 'background',
			headers: {
				Accept: 'application/json',
				...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {})
			}
		});
	} catch {
		return null;
	}
}

function validYear(year: number): boolean {
	return Number.isInteger(year) && year > 0;
}

interface ReportBody {
	annual_reports?: AnnualReport[];
	accounts?: Entity.Account[];
	statuses?: Entity.Status[];
}

function usable(report: AnnualReport | undefined): report is AnnualReport {
	return Boolean(report) && (report!.schema_version === 1 || report!.schema_version === 2);
}

async function readReports(path: string, pick: (reports: AnnualReport[]) => AnnualReport | undefined): Promise<AnnualReportResponse | null> {
	const res = await rawRequest(path, { priority: 'view' });
	if (!res || !res.ok) return null;
	try {
		const body = (await res.json()) as ReportBody;
		const report = pick((body.annual_reports ?? []).filter(usable));
		if (!report) return null;
		return {
			report,
			accounts: Array.isArray(body.accounts) ? body.accounts : [],
			statuses: Array.isArray(body.statuses) ? body.statuses : []
		};
	} catch {
		return null;
	}
}

/** Your report for `year`, with the accounts and statuses it points at. `null` on 404 or any failure. */
export async function getReport(year: number): Promise<AnnualReportResponse | null> {
	if (!validYear(year)) return null;
	return readReports(`/api/v1/annual_reports/${year}`, (reports) => reports.find((r) => r.year === year) ?? reports[0]);
}

/** The most recent report the server holds for you, whatever its year. `null` when there is none. */
export async function getLatestReport(): Promise<AnnualReportResponse | null> {
	return readReports('/api/v1/annual_reports', (reports) => [...reports].sort((a, b) => b.year - a.year)[0]);
}

/**
 * Ask the server to build the report. Only when `year` is the season year:
 * out of season the server answers a silent 200 that did nothing, so the
 * guard lives here and the caller never sees a false success.
 */
export async function generate(year: number, seasonYear: number | null): Promise<GenerateResult> {
	if (seasonYear === null || year !== seasonYear || !validYear(year)) return { accepted: false, retry: null };
	const res = await rawRequest(`/api/v1/annual_reports/${year}/generate`, { method: 'POST', priority: 'user' });
	if (!res || res.status !== 202) return { accepted: false, retry: null };
	return {
		accepted: true,
		retry: parseAsyncRefresh(res.headers.get('Mastodon-Async-Refresh')) ?? DEFAULT_RETRY_SECONDS
	};
}

/** Tell the server you looked at it. Fire and forget; never throws. */
export function markRead(year: number): void {
	if (!validYear(year)) return;
	void rawRequest(`/api/v1/annual_reports/${year}/read`, { method: 'POST' });
}
