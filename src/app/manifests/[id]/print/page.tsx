import { notFound } from 'next/navigation';
import { getManifestById } from '@/app/actions/manifests';
import { getCompanySettings } from '@/app/actions/companies';
import { formatDateIndo } from '@/lib/utils';
import { PrintButton } from '@/components/print/PrintButton';

export const revalidate = 0;

interface PrintManifestPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function PrintManifestPage({
  params,
}: PrintManifestPageProps) {
  const { id } = await params;
  const [manifest, company] = await Promise.all([
    getManifestById(id),
    getCompanySettings(),
  ]);

  if (!manifest) notFound();

  const shipments = manifest.shipments || [];

  let totalKoli = 0;
  let totalWeight = 0;
  let totalCBM = 0;

  shipments.forEach((s) => {
    if (s.chargeable_type === 'Borongan') {
      totalKoli += Number(s.borongan_koli || 0);
      totalWeight += Number(s.borongan_kg || 0);
    } else {
      (s.items || []).forEach((item) => {
        totalKoli += 1;
        totalWeight += Number(item.actual_kg || 0);
        totalCBM += Number(item.volume_cbm || 0);
      });
    }
  });

  return (
    <div className="bg-white text-black min-h-screen p-4 sm:p-6 print:p-0 font-mono text-[10px] leading-tight">
      <style>{`
        @page {
          margin: 7mm 8mm;
        }
        @media print {
          body {
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .dm-print-sheet {
            max-width: none !important;
            border-width: 1.5px !important;
            padding: 10px !important;
          }
          .dm-table thead {
            display: table-header-group;
          }
          .dm-table tr {
            break-inside: avoid;
            page-break-inside: avoid;
          }
          .dm-sig-block {
            break-inside: avoid;
            page-break-inside: avoid;
          }
        }
      `}</style>

      {/* Print bar */}
      <div className="no-print font-sans max-w-5xl mx-auto mb-5 p-4 rounded-3xl bg-white border border-slate-200 text-gray-900 flex items-center justify-between shadow-sm">
        <div>
          <div className="font-bold text-sm text-brand">
            Cetak Daftar Muat (DM) / Manifest Pelayaran
          </div>
          <div className="text-xs text-slate-500">
            Format rapat: 25–30 STT muat 1 lembar A4/F4; otomatis lanjut halaman 2 jika lebih banyak.
          </div>
        </div>
        <PrintButton label="Cetak Dokumen (Ctrl + P)" />
      </div>

      <div className="dm-print-sheet max-w-5xl mx-auto border-2 border-black p-4 space-y-2.5">
        {/* Header */}
        <div className="flex items-start justify-between border-b-2 border-black pb-2">
          <div className="flex items-start gap-2.5">
            {company?.logo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={company.logo_url}
                alt={company.name}
                className="w-12 h-12 object-contain border border-black/20 p-0.5 flex-shrink-0"
              />
            )}
            <div className="space-y-0.5">
              <div className="text-sm font-black uppercase leading-tight">
                {company?.name || 'PT. DUTA SARANA TRANSPORTASI'}
              </div>
              <div className="text-[8.5px] font-bold">
                Ekspedisi Lintasan Kalimantan &amp; Sulawesi Via Kapal Ferry dan Kontainer
              </div>
              <div className="text-[8.5px]">
                Kantor Surabaya : Jl. Pesapen Kali No. 31 Surabaya. Tlp. 031 3503 741. Hp. 0811 3232 444
              </div>
              <div className="text-[8.5px]">
                Kantor Makassar : Jl. Salodong No. 219-A Makassar Hp. 0811 3089 550 · Email : dst.sby@gmail.com
              </div>
            </div>
          </div>

          <div className="text-right flex-shrink-0">
            <div className="text-xs font-black border border-black px-2 py-0.5">
              DAFTAR MUAT KAPAL (MANIFEST)
            </div>
            <div className="text-[11px] font-bold mt-1">NO: {manifest.manifest_number}</div>
            <div className="text-[9px]">Tgl Cetak: {formatDateIndo(new Date().toISOString())}</div>
          </div>
        </div>

        {/* Voyage Info */}
        <div className="grid grid-cols-2 gap-3 border-b border-black pb-2 text-[9.5px]">
          <div className="space-y-0.5">
            <div>
              <span className="font-bold">PELAYARAN (VENDOR): </span>
              {manifest.vendor_name}
            </div>
            <div>
              <span className="font-bold">KAPAL &amp; VOYAGE: </span>
              {manifest.vessel_name || '-'}
            </div>
            <div>
              <span className="font-bold">TGL BERANGKAT (ETD): </span>
              {formatDateIndo(manifest.departure_date)}
            </div>
            <div>
              <span className="font-bold">NO. POLISI (TRUK): </span>
              {manifest.plate_number || '-'}
            </div>
          </div>

          <div className="space-y-0.5 text-right">
            <div>
              <span className="font-bold">PELABUHAN ASAL: </span>
              Tanjung Perak / Kalimas Surabaya
            </div>
            <div>
              <span className="font-bold">PELABUHAN TUJUAN: </span>
              <span className="font-extrabold text-[11px]">{manifest.destination_city}</span>
            </div>
            <div>
              <span className="font-bold">SUPIR / KENEK: </span>
              {manifest.driver_name || '-'} / {manifest.helper_name || '-'}
            </div>
            <div>
              <span className="font-bold">STATUS VOYAGE: </span>
              {manifest.status.toUpperCase()}
            </div>
          </div>
        </div>

        {/* Tabel Resi (Rapat 25-30 baris/halaman) */}
        <table className="dm-table w-full text-left border border-black text-[9px] leading-tight">
          <thead>
            <tr className="border-b border-black bg-gray-100 font-bold">
              <th className="py-1 px-1 border-r border-black w-7 text-center">No</th>
              <th className="py-1 px-1.5 border-r border-black w-20">No. STT</th>
              <th className="py-1 px-1.5 border-r border-black w-32">Pengirim (Shipper)</th>
              <th className="py-1 px-1.5 border-r border-black w-32">Penerima (Consignee)</th>
              <th className="py-1 px-1.5 border-r border-black">Jenis Barang</th>
              <th className="py-1 px-1.5 border-r border-black w-24">Keterangan</th>
              <th className="py-1 px-1 border-r border-black w-11 text-center">Koli</th>
              <th className="py-1 px-1 border-r border-black w-14 text-right">Berat</th>
              <th className="py-1 px-1 w-14 text-right">CBM</th>
            </tr>
          </thead>
          <tbody>
            {shipments.map((s, idx) => {
              const isBorongan = s.chargeable_type === 'Borongan';
              const sItems = s.items || [];
              const sKoli = isBorongan
                ? Number(s.borongan_koli || 0)
                : sItems.length;
              const sKg = isBorongan
                ? Number(s.borongan_kg || 0)
                : sItems.reduce((acc, it) => acc + Number(it.actual_kg || 0), 0);
              const sCBM = isBorongan
                ? 0
                : sItems.reduce((acc, it) => acc + Number(it.volume_cbm || 0), 0);

              return (
                <tr key={s.id} className="border-b border-black">
                  <td className="py-0.5 px-1 border-r border-black text-center">{idx + 1}</td>
                  <td className="py-0.5 px-1.5 border-r border-black font-bold whitespace-nowrap">{s.receipt_number}</td>
                  <td className="py-0.5 px-1.5 border-r border-black truncate max-w-[130px]">{s.sender_name}</td>
                  <td className="py-0.5 px-1.5 border-r border-black truncate max-w-[130px]">{s.receiver_name}</td>
                  <td className="py-0.5 px-1.5 border-r border-black">
                    {s.dm_goods_description || s.goods_description}
                  </td>
                  <td className="py-0.5 px-1.5 border-r border-black">{s.dm_notes || '-'}</td>
                  <td className="py-0.5 px-1 border-r border-black text-center font-bold">{sKoli}</td>
                  <td className="py-0.5 px-1 border-r border-black text-right">{sKg}</td>
                  <td className="py-0.5 px-1 text-right">{sCBM.toFixed(3)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-black font-bold bg-gray-100">
              <td colSpan={6} className="py-1 px-1.5 border-r border-black text-right">
                TOTAL MUATAN ({shipments.length} RESI):
              </td>
              <td className="py-1 px-1 border-r border-black text-center">{totalKoli}</td>
              <td className="py-1 px-1 border-r border-black text-right">{totalWeight.toFixed(1)} Kg</td>
              <td className="py-1 px-1 text-right">{totalCBM.toFixed(3)}</td>
            </tr>
          </tfoot>
        </table>

        {/* Tanda Tangan Serah Terima */}
        <div className="dm-sig-block grid grid-cols-3 gap-4 border-t border-black pt-2.5 text-center text-[9.5px]">
          <div>
            <div>Yang Menyerahkan ({company?.name || 'Pihak Ekspedisi'}),</div>
            <div className="h-12"></div>
            <div className="border-t border-dotted border-black pt-0.5">
              ( Bagian Gudang / Operasional )
            </div>
          </div>
          <div>
            <div>Mualim I / Pihak Pelayaran,</div>
            <div className="h-12"></div>
            <div className="border-t border-dotted border-black pt-0.5">
              ( {manifest.vendor_name} )
            </div>
          </div>
          <div>
            <div>Cabang / Penerima Pelabuhan,</div>
            <div className="h-12"></div>
            <div className="border-t border-dotted border-black pt-0.5">
              ( Agen {manifest.destination_city} )
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
