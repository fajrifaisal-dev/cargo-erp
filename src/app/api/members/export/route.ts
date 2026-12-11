import { NextResponse } from 'next/server';
import { getMembers } from '@/app/actions/members';
import { getCompanySettings } from '@/app/actions/companies';
import { buildStyledExcelResponse } from '@/lib/excel-export';

/*
 * Endpoint Export Master Member ke Excel (.xlsx)
 * - Dilindungi oleh autentikasi & isolasi tenant dari `getMembers()` dan `getCompanySettings()`.
 * - Menggunakan `buildStyledExcelResponse` agar otomatis aman dari formula injection Excel.
 */
export async function GET() {
  let members;
  let company;

  try {
    [members, company] = await Promise.all([
      getMembers(),
      getCompanySettings(),
    ]);
  } catch {
    return NextResponse.json(
      { error: 'Sesi tidak valid. Silakan login terlebih dahulu.' },
      { status: 401 }
    );
  }

  let totalCreditLimit = 0;

  const rows = members.map((m, idx) => {
    const creditLimit = Number(m.credit_limit || 0);
    totalCreditLimit += creditLimit;

    return {
      no: idx + 1,
      name: m.name,
      phone: m.phone || '-',
      address: m.address || '-',
      payment_term_days: Number(m.payment_term_days || 0),
      credit_limit: creditLimit,
      created_at: m.created_at ? m.created_at.slice(0, 10) : '-',
    };
  });

  const stamp = new Date().toISOString().slice(0, 10);

  return buildStyledExcelResponse({
    fileName: `master-member-${stamp}.xlsx`,
    sheetName: 'Master Member',
    title: `${company?.name || 'CARGO ERP'} — MASTER MEMBER & SHIPPER LANGGANAN`,
    subtitle: `Total ${members.length} Member Terdaftar • Dicetak ${stamp}`,
    columns: [
      { header: 'No.', key: 'no', width: 7, numFmt: '#,##0', align: 'center' },
      { header: 'Nama Perusahaan', key: 'name', width: 32 },
      { header: 'No. HP / WhatsApp', key: 'phone', width: 20 },
      { header: 'Alamat', key: 'address', width: 40 },
      { header: 'TOP (Hari)', key: 'payment_term_days', width: 12, numFmt: '#,##0', align: 'center' },
      { header: 'Plafon Kredit (Rp)', key: 'credit_limit', width: 20, numFmt: '#,##0', align: 'right' },
      { header: 'Terdaftar Sejak', key: 'created_at', width: 15, align: 'center' },
    ],
    rows,
    summaryRow: {
      name: `TOTAL (${members.length} MEMBER)`,
      credit_limit: totalCreditLimit,
    },
  });
}
