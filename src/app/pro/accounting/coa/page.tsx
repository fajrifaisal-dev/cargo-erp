import { redirect } from 'next/navigation';
import { getAuthContext } from '@/lib/auth';
import { getCoaAndMappings } from '@/app/actions/pro-accounting';
import { CoaMappingClient } from '@/components/pro/CoaMappingClient';

export const revalidate = 0;

export default async function ProCoaPage() {
  const auth = await getAuthContext();
  if (!auth) redirect('/login');
  if (auth.needsMfaVerification) redirect('/login?mfa=1');
  if (!auth.isProPlan) redirect('/');

  const data = await getCoaAndMappings();

  return (
    <CoaMappingClient
      accounts={data.accounts}
      mappings={data.mappings}
      balanceByCode={data.balanceByCode}
      canManageFinance={data.canManageFinance}
    />
  );
}
