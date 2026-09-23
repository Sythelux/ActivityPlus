// Manual harness (vitest not yet wired). Covers GoToSocial admin detection.
import { hasAdminRole } from './admin';

export async function testGotosocialAdmin(): Promise<void> {
	const admin1 = { role: 'admin' } as unknown as import('megalodon').Entity.Account;
	if (!hasAdminRole(admin1)) throw new Error('string role admin should be true');
	const admin2 = { role: { name: 'admin' } } as unknown as import('megalodon').Entity.Account;
	if (!hasAdminRole(admin2)) throw new Error('object role admin should be true');
	const gts = { role: { name: 'Admin', permissions: '65535' } } as unknown as import('megalodon').Entity.Account;
	if (!hasAdminRole(gts)) throw new Error('GTS uppercase Admin should be true');
	const isAdminFlag = { is_admin: true } as unknown as import('megalodon').Entity.Account;
	if (!hasAdminRole(isAdminFlag)) throw new Error('is_admin true should be true');
	const normal = { role: { name: 'user' } } as unknown as import('megalodon').Entity.Account;
	if (hasAdminRole(normal)) throw new Error('user should not be admin');
}
