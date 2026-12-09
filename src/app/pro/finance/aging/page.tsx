import { redirect } from 'next/navigation';
import { Clock, AlertTriangle } from 'lucide-react';
import { getAuthContext } from '@/lib/auth';
import { getAgingReport } from '@/app/actions/pro-finance';
import { AgingReportClient } from '@/components/pro/AgingReportClient';
import { formatRupiah } from '@/lib/utils';

export const revalidate = 0;

export default async function ProAgingReportPage() {
  const auth = await getAuthContext();
  if (!auth) redirect('/login');
  if (auth.needsMfaVerification) redirect('/login?mfa=1');
  if (!auth.isProPlan) redirect('/');

  const report = await getAgingReport();

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      <div className="border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-amber-600" />
          <h1 className="text-base font-extrabold text-gray-900">
            Laporan Umur Piutang (AR Aging Report)
          </h1>
          <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-400 text-[10px] font-extrabold">
            PRO 4
          </span>
        </div>
        <p className="text-xs text-slate-500 mt-0.5">
          Monitoring piutang member berdasarkan tanggal jatuh tempo invoice (Belum Jatuh Tempo, 1–30, 31–60, 61–90, hingga &gt;90 hari).
        </p>
      </div>

      {/* Summary Buckets */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-slate-900 text-white rounded-lg p-3">
          <div className="text-[10px] text-slate-300 uppercase font-bold">
            Total Piutang
          </div>
          <div className="text-sm font-extrabold font-mono mt-1">
            {formatRupiah(report.totals.grandTotal)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[10px] text-emerald-700 font-bold">Belum Jatuh Tempo</div>
          <div className="text-sm font-extrabold font-mono text-gray-900 mt-1">
            {formatRupiah(report.totals.current)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[10px] text-amber-700 font-bold">1–30 Hari</div>
          <div className="text-sm font-extrabold font-mono text-gray-900 mt-1">
            {formatRupiah(report.totals['1_30'])}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[10px] text-orange-700 font-bold">31–60 Hari</div>
          <div className="text-sm font-extrabold font-mono text-gray-900 mt-1">
            {formatRupiah(report.totals['31_60'])}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[10px] text-rose-700 font-bold">61–90 Hari</div>
          <div className="text-sm font-extrabold font-mono text-gray-900 mt-1">
            {formatRupiah(report.totals['61_90'])}
          </div>
        </div>
        <div className="bg-white border border-rose-200 rounded-lg p-3">
          <div className="text-[10px] text-rose-800 font-bold flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" /> &gt; 90 Hari
          </div>
          <div className="text-sm font-extrabold font-mono text-rose-700 mt-1">
            {formatRupiah(report.totals.over_90)}
          </div>
        </div>
      </div>

      <AgingReportClient rows={report.rows} />
    </div>
  );
}
