'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { AgingInvoiceRow } from '@/app/actions/pro-finance';
import { TablePagination } from '@/components/ui/TablePagination';
import { formatDateIndo, formatRupiah } from '@/lib/utils';

const BUCKET_LABELS: Record<string, { label: string; badge: string }> = {
  current: { label: 'Belum Jatuh Tempo', badge: 'bg-emerald-100 text-emerald-800' },
  '1_30': { label: '1–30 Hari', badge: 'bg-amber-100 text-amber-800' },
  '31_60': { label: '31–60 Hari', badge: 'bg-orange-100 text-orange-800' },
  '61_90': { label: '61–90 Hari', badge: 'bg-rose-100 text-rose-800' },
  over_90: { label: '> 90 Hari', badge: 'bg-rose-200 text-rose-900' },
};

/* Komponen tabel interaktif Aging Piutang dengan pencarian, filter kategori umur, scroll vertikal, dan paginasi. */
export function AgingReportClient({ rows }: { rows: AgingInvoiceRow[] }) {
  const [search, setSearch] = useState('');
  const [bucketFilter, setBucketFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (bucketFilter !== 'ALL' && r.bucket !== bucketFilter) return false;
      if (!q) return true;
      return (
        r.invoice.invoice_number.toLowerCase().includes(q) ||
        r.memberName.toLowerCase().includes(q)
      );
    });
  }, [rows, search, bucketFilter]);

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold text-gray-900">
          Rincian Invoice Belum Lunas ({filtered.length} faktur)
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={bucketFilter}
            onChange={(e) => {
              setBucketFilter(e.target.value);
              setPage(1);
            }}
            className="h-8 px-2 text-xs bg-white border border-slate-300 rounded-md"
          >
            <option value="ALL">Semua Kategori Umur</option>
            <option value="current">Belum Jatuh Tempo</option>
            <option value="1_30">1–30 Hari</option>
            <option value="31_60">31–60 Hari</option>
            <option value="61_90">61–90 Hari</option>
            <option value="over_90">&gt; 90 Hari</option>
          </select>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari no. invoice / member..."
              className="h-8 pl-8 pr-2.5 text-xs border border-slate-300 rounded-md w-52"
            />
          </div>
        </div>
      </div>

      <div className="max-h-[560px] overflow-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0 z-10">
            <tr>
              <th className="px-3 py-2 text-left font-bold">No. Invoice</th>
              <th className="px-3 py-2 text-left font-bold">Member / Customer</th>
              <th className="px-3 py-2 text-left font-bold">Tgl Invoice</th>
              <th className="px-3 py-2 text-left font-bold">Jatuh Tempo</th>
              <th className="px-3 py-2 text-right font-bold">Total Tagihan</th>
              <th className="px-3 py-2 text-right font-bold">Sudah Dibayar</th>
              <th className="px-3 py-2 text-right font-bold">Sisa Piutang</th>
              <th className="px-3 py-2 text-center font-bold">Kategori Umur</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {paginated.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                  Tidak ada piutang invoice yang belum lunas pada filter ini.
                </td>
              </tr>
            ) : (
              paginated.map((r) => {
                const meta = BUCKET_LABELS[r.bucket];
                return (
                  <tr key={r.invoice.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-mono font-bold text-indigo-700 whitespace-nowrap">
                      <Link
                        href={`/invoices/${r.invoice.id}`}
                        className="hover:underline"
                      >
                        {r.invoice.invoice_number}
                      </Link>
                    </td>
                    <td className="px-3 py-2 font-semibold text-gray-900">
                      {r.memberName}
                    </td>
                    <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                      {formatDateIndo(r.invoice.invoice_date)}
                    </td>
                    <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                      {r.invoice.due_date ? formatDateIndo(r.invoice.due_date) : '-'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-slate-700 whitespace-nowrap">
                      {formatRupiah(r.invoice.total_amount)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-emerald-700 whitespace-nowrap">
                      {formatRupiah(r.invoice.paid_amount)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-extrabold text-rose-700 whitespace-nowrap">
                      {formatRupiah(r.outstanding)}
                    </td>
                    <td className="px-3 py-2 text-center whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${meta.badge}`}
                      >
                        {meta.label}
                        {r.overdueDays > 0 ? ` (${r.overdueDays} hr)` : ''}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <TablePagination
        page={page}
        pageSize={pageSize}
        totalItems={filtered.length}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />
    </div>
  );
}
