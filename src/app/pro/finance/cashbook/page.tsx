import { redirect } from 'next/navigation';
import { getAuthContext } from '@/lib/auth';
import { getCashbookData } from '@/app/actions/pro-finance';
import { CashbookClient } from '@/components/pro/CashbookClient';

export const revalidate = 0;

export default async function ProCashbookPage() {
  const auth = await getAuthContext();
  if (!auth) redirect('/login');
  if (auth.needsMfaVerification) redirect('/login?mfa=1');
  if (!auth.isProPlan) redirect('/');

  const data = await getCashbookData();

  return (
    <CashbookClient
      transactions={data.transactions}
      accounts={data.accounts}
      canManageFinance={data.canManageFinance}
    />
  );
}
