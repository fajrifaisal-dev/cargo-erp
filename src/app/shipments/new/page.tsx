import { getMembers } from '@/app/actions/members';
import { getCompanySettings } from '@/app/actions/companies';
import { getActiveRegions } from '@/app/actions/regions';
import { getAuthContext } from '@/lib/auth';
import { getTenantPrefix } from '@/lib/utils';
import { CreateShipmentForm } from '@/components/shipments/CreateShipmentForm';

export const revalidate = 0;

export default async function NewShipmentPage() {
  const [members, company, regions, auth] = await Promise.all([
    getMembers(),
    getCompanySettings(),
    getActiveRegions(),
    getAuthContext(),
  ]);

  return (
    <div className="p-3.5 sm:p-6 max-w-6xl mx-auto">
      <CreateShipmentForm
        members={members}
        regions={regions}
        tenantPrefix={getTenantPrefix(company)}
        isProPlan={Boolean(auth?.isProPlan)}
      />
    </div>
  );
}
