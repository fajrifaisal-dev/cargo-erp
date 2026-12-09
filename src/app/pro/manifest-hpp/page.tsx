import { redirect } from 'next/navigation';
import { getAuthContext } from '@/lib/auth';
import { getManifestHppOverview } from '@/app/actions/pro-manifest-hpp';
import { ManifestHppClient } from '@/components/pro/ManifestHppClient';

export const revalidate = 0;

export default async function ProManifestHppPage() {
  const auth = await getAuthContext();
  if (!auth) redirect('/login');
  if (auth.needsMfaVerification) redirect('/login?mfa=1');
  if (!auth.isProPlan) redirect('/');

  const rows = await getManifestHppOverview();

  return <ManifestHppClient rows={rows} />;
}
