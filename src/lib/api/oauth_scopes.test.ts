// Manual harness (vitest not yet wired per AGENTS.md). Exported for future runner.
import {
	BASE_SCOPES,
	FULL_SCOPES,
	ScopeRejectedError,
	clearSupportedScopesCache,
	fetchSupportedScopes,
	hasAdminOAuthScope,
	isScopeRejectionError,
	scopesForMode,
	testOauthScopePlanning
} from './oauth_scopes';

export async function testOauthScopes(): Promise<void> {
	await testOauthScopePlanning();
	clearSupportedScopesCache();
	void BASE_SCOPES;
	void FULL_SCOPES;
	void ScopeRejectedError;
	void isScopeRejectionError;
	void scopesForMode;
	void hasAdminOAuthScope;
	void fetchSupportedScopes;
}
