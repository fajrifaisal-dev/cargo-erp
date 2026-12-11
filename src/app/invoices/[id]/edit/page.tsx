import { notFound, redirect } from 'next/navigation';
import { getAuthContext } from '@/lib/auth';
import { getInvoiceById } from '@/app/actions/invoices';
import { getMembers } from '@/app/actions/members';
import { getShipments } from '@/app/actions/shipments';
import { CreateInvoiceForm } from '@/components/invoices/CreateInvoiceForm';

export const revalidate = 0;

interface EditInvoicePageProps {
  params: Promise<{
    id: string;
  }>;
}

/* Halaman Edit Invoice (/invoices/[id]/edit): hanya terbuka untuk Finance/Admin saat Invoice masih berstatus Unpaid (belum terkunci pembayaran). */
export default async function EditInvoicePage({ params }: EditInvoicePageProps) {
  const { id } = await params;
  const auth = await getAuthContext();
  if (!auth) redirect('/login');
  if (!auth.canManageInvoices) {
    redirect(`/invoices/${id}`);
  }

  const [invoice, members, shipments] = await Promise.all([
    getInvoiceById(id),
    getMembers(),
    getShipments({ paymentStatus: 'all' }),
  ]);

  if (!invoice) notFound();

  // Jika sudah ada pembayaran, dikunci manual, atau dibatalkan -> kembali ke detail
  if (
    invoice.status !== 'Unpaid' ||
    Number(invoice.paid_amount || 0) > 0 ||
    invoice.is_locked
  ) {
    redirect(`/invoices/${id}`);
  }

  return (
    <div className="p-3.5 sm:p-6">
      <CreateInvoiceForm
        members={members}
        unbilledShipments={shipments}
        initialInvoice={invoice}
      />
    </div>
  );
}
