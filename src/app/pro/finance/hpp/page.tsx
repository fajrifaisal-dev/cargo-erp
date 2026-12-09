import { redirect } from 'next/navigation';
import { getAuthContext } from '@/lib/auth';
import { getHppAndTaxData } from '@/app/actions/pro-finance';
import { HppTaxClient } from '@/components/pro/HppTaxClient';

export const revalidate = 0;

export default async function ProFinanceHppPage() {
  const auth = await getAuthContext();
  if (!auth) redirect('/login');
  if (auth.needsMfaVerification) redirect('/login?mfa=1');
  if (!auth.isProPlan) redirect('/');

  const data = await getHppAndTaxData();

  return (
    <HppTaxClient
      costs={data.costs}
      taxWithholdings={data.taxWithholdings}
      unpaidInvoices={data.unpaidInvoices}
      cashAccounts={data.cashAccounts}
      canManageFinance={data.canManageFinance}
    />
  );
}
