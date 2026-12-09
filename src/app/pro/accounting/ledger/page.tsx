import { redirect } from 'next/navigation';
import { getAuthContext } from '@/lib/auth';
import { getLedgerPageData } from '@/app/actions/pro-accounting';
import { LedgerClient } from '@/components/pro/LedgerClient';

export const revalidate = 0;

interface LedgerPageProps {
  searchParams: Promise<{
    tab?: string;
    account?: string;
    dateFrom?: string;
    dateTo?: string;
    search?: string;
  }>;
}

export default async function ProLedgerPage({ searchParams }: LedgerPageProps) {
  const auth = await getAuthContext();
  if (!auth) redirect('/login');
  if (auth.needsMfaVerification) redirect('/login?mfa=1');
  if (!auth.isProPlan) redirect('/');

  const params = await searchParams;
  const bundle = await getLedgerPageData({
    accountCode: params.account,
    dateFrom: params.dateFrom,
    dateTo: params.dateTo,
    search: params.search,
  });

  const initialTab =
    params.tab === 'journal'
      ? 'journal'
      : params.tab === 'memorial'
      ? 'memorial'
      : 'ledger';

  return <LedgerClient bundle={bundle} initialTab={initialTab} />;
}
