import { redirect } from 'next/navigation';
import { getAuthContext } from '@/lib/auth';
import { getTariffs } from '@/app/actions/pro-tariffs';
import { getMembers } from '@/app/actions/members';
import { getActiveRegions } from '@/app/actions/regions';
import { TariffManagerClient } from '@/components/pro/TariffManagerClient';

export const revalidate = 0;

export default async function ProTariffsPage() {
  const auth = await getAuthContext();
  if (!auth) redirect('/login');
  if (auth.needsMfaVerification) redirect('/login?mfa=1');
  if (!auth.isProPlan) redirect('/');

  const [tariffs, members, regions] = await Promise.all([
    getTariffs(),
    getMembers(),
    getActiveRegions(),
  ]);

  return (
    <TariffManagerClient
      initialTariffs={tariffs}
      members={members}
      regions={regions}
    />
  );
}
