import { redirect } from 'next/navigation';
import { getAuthContext } from '@/lib/auth';
import { getFinancialReports } from '@/app/actions/pro-finance';
import { FinancialReportsClient } from '@/components/pro/FinancialReportsClient';

export const revalidate = 0;

interface ProFinancialReportsPageProps {
  searchParams: Promise<{ tab?: string; dateFrom?: string; dateTo?: string }>;
}

export default async function ProFinancialReportsPage({
  searchParams,
}: ProFinancialReportsPageProps) {
  const auth = await getAuthContext();
  if (!auth) redirect('/login');
  if (auth.needsMfaVerification) redirect('/login?mfa=1');
  if (!auth.isProPlan) redirect('/');

  const params = await searchParams;
  const bundle = await getFinancialReports({
    dateFrom: params.dateFrom,
    dateTo: params.dateTo,
  });

  const initialTab =
    params.tab === 'balance'
      ? 'balance'
      : params.tab === 'cashflow'
      ? 'cashflow'
      : params.tab === 'closing'
      ? 'closing'
      : 'pnl';

  return <FinancialReportsClient bundle={bundle} initialTab={initialTab} />;
}
