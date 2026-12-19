import { notFound } from 'next/navigation';
import QRCode from 'qrcode';
import { getShipmentById } from '@/app/actions/shipments';
import { getCompanySettings } from '@/app/actions/companies';
import {
  formatRupiah,
  formatDateIndo,
  calculateVolumetricKg,
} from '@/lib/utils';
import { PrintButton } from '@/components/print/PrintButton';

export const revalidate = 0;

interface PrintShipmentPageProps {
  params: Promise<{
    id: string;
  }>;
}

/* Halaman Cetak STT (Format Setengah A4 / Half-A4 — Kompatibel Dot Matrix Epson LX-310 & Printer Biasa, Tanpa Lampiran, Kubikasi Tanpa Berat Kg, & Kotak Note). */
export default async function PrintShipmentPage({
  params,
}: PrintShipmentPageProps) {
  const { id } = await params;
  const [shipment, activeCompany] = await Promise.all([
    getShipmentById(id),
    getCompanySettings(),
  ]);

  if (!shipment) notFound();

  const company = shipment.company || activeCompany;
  const companyName = company?.name || 'EKSPEDISI CARGO';
  const companySub = company?.slug
    ? `( ${company.slug.toUpperCase()} )`
    : '';
  const items = shipment.items || [];
  const isBorongan = shipment.chargeable_type === 'Borongan';
  const isVolume = shipment.chargeable_type === 'Volume';

  const totalKoli = isBorongan
    ? Number(shipment.borongan_koli || 0)
    : items.length;
  const totalActualKg = isBorongan
    ? Number(shipment.borongan_kg || 0)
    : items.reduce((sum, it) => sum + Number(it.actual_kg || 0), 0);
  const totalVolumetricKg = items.reduce(
    (sum, it) =>
      sum +
      calculateVolumetricKg(
        Number(it.dim_p),
        Number(it.dim_l),
        Number(it.dim_t)
      ),
    0
  );
  const totalCBM = items.reduce((sum, it) => sum + Number(it.volume_cbm || 0), 0);
  const chargeableWeight = isBorongan
    ? totalActualKg
    : Math.max(totalActualKg, totalVolumetricKg);

  const uniqueDimSummary = Array.from(
    new Set(items.map((it) => `${it.dim_p}x${it.dim_l}x${it.dim_t} cm`))
  ).slice(0, 3);

  const qrSvg = await QRCode.toString(
    `STT:${shipment.receipt_number}|${shipment.origin_city}-${shipment.destination_city}|KOLI:${totalKoli}`,
    { type: 'svg', margin: 0, width: 56 }
  );

  return (
    <div className="bg-white text-black min-h-screen p-4 sm:p-6 font-sans text-[10.5px] leading-snug">
      {/* CSS Khusus Half-F4 / Dot Matrix Epson LX-310 — Tanpa @page size agar Chrome tidak auto-rotate 90 derajat (landscape) */}
      <style>{`
        @media print {
          @page {
            margin: 5mm 7mm;
          }
          body {
            background: #ffffff !important;
            color: #000000 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .no-print {
            display: none !important;
          }
          .dot-matrix-sheet {
            width: 100% !important;
            max-width: 201mm !important;
            margin: 0 auto !important;
            padding: 0 !important;
            font-family: Arial, Helvetica, sans-serif !important;
            font-size: 11px !important;
            font-weight: 600 !important;
            color: #000000 !important;
            -webkit-font-smoothing: none !important;
          }
          .dot-matrix-sheet * {
            color: #000000 !important;
            border-color: #000000 !important;
          }
          .dot-matrix-sheet .font-bold,
          .dot-matrix-sheet .font-extrabold,
          .dot-matrix-sheet .font-black {
            font-weight: 800 !important;
          }
          .dot-bg {
            background: transparent !important;
          }
        }
      `}</style>

      {/* Print Controls (Hidden on Print) */}
      <div className="no-print max-w-4xl mx-auto mb-5 p-4 rounded-2xl bg-white border border-slate-200 text-gray-900 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div>
          <div className="font-bold text-sm text-brand">
            Cetak Surat Tanda Terima (Resi #{shipment.receipt_number})
          </div>
          <div className="text-[11px] text-slate-500">
            Format kertas: Setengah F4 (215 × 165 mm) — support Dot Matrix Epson LX-310 &amp; printer biasa.
          </div>
        </div>
        <PrintButton label="Cetak Sekarang (Ctrl + P)" />
      </div>

      <div className="dot-matrix-sheet max-w-4xl mx-auto space-y-2">
        {/* Kop Surat Ringkas */}
        <div className="flex items-center justify-between gap-3 pb-1.5 border-b border-black">
          <div className="w-20 flex-shrink-0 flex items-center justify-start">
            {company?.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={company.logo_url}
                alt={companyName}
                className="w-16 h-16 object-contain"
              />
            ) : (
              <div className="w-14 h-14 border border-black flex items-center justify-center font-black text-base">
                {companyName.slice(0, 3).toUpperCase()}
              </div>
            )}
          </div>

          <div className="flex-1 text-center leading-snug">
            <div className="text-base font-black uppercase tracking-wide leading-tight">
              {companyName}
            </div>
            <div className="text-[9.5px] font-bold tracking-wide">
              {companySub ||
                'Ekspedisi Lintasan Kalimantan & Sulawesi Via Kapal Ferry dan Kontainer'}
            </div>
            <div className="text-[8.8px] text-black mt-0.5 space-y-0.5">
              <div>
                Kantor Surabaya : Jl. Pesapen Kali No. 31 Surabaya. Tlp. 031 3503 741. Hp. 0811 3232 444
              </div>
              <div>
                Kantor Makassar : Jl. Salodong No. 219-A Makassar Hp. 0811 3089 550
              </div>
              <div>Email : dst.sby@gmail.com</div>
            </div>
          </div>

          <div
            className="w-14 h-14 flex-shrink-0 flex items-center justify-end"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
        </div>

        {/* Title Row */}
        <div className="flex items-end justify-between px-0.5">
          <div className="text-sm font-black tracking-wide uppercase">
            SURAT TANDA TERIMA
          </div>
          <div className="text-sm font-black tracking-wide uppercase font-mono">
            NO. {shipment.receipt_number}
          </div>
        </div>

        {/* Main Framed Grid (Dot Matrix Friendly — High Contrast Borders) */}
        <div className="border-2 border-black">
          {/* Upper 3 Columns */}
          <div className="grid grid-cols-12 border-b border-black">
            {/* PENGIRIM */}
            <div className="col-span-4 border-r border-black flex flex-col">
              <div className="dot-bg text-center font-bold border-b border-black py-0.5 uppercase bg-gray-50 text-[10px]">
                PENGIRIM
              </div>
              <div className="p-1.5 space-y-1 flex-1 flex flex-col justify-between text-[10px]">
                <div className="space-y-1">
                  <div>
                    <span className="font-bold">Nama : </span>
                    <span className="font-semibold">{shipment.sender_name}</span>
                  </div>
                  <div className="border-t border-dotted border-black pt-1">
                    <span className="font-bold">Alamat : </span>
                    <span>{shipment.sender_address || shipment.origin_city}</span>
                  </div>
                </div>
                <div className="border-t border-dotted border-black pt-0.5">
                  <span className="font-bold">Tlp : </span>
                  <span>{shipment.sender_phone || '-'}</span>
                </div>
              </div>
            </div>

            {/* PENERIMA */}
            <div className="col-span-4 border-r border-black flex flex-col">
              <div className="dot-bg text-center font-bold border-b border-black py-0.5 uppercase bg-gray-50 text-[10px]">
                PENERIMA
              </div>
              <div className="p-1.5 space-y-1 flex-1 flex flex-col justify-between text-[10px]">
                <div className="space-y-1">
                  <div>
                    <span className="font-bold">Nama : </span>
                    <span className="font-semibold">{shipment.receiver_name}</span>
                  </div>
                  <div className="border-t border-dotted border-black pt-1">
                    <span className="font-bold">Alamat : </span>
                    <span>
                      {shipment.receiver_address || shipment.destination_city}
                      {shipment.delivery_province
                        ? `, ${shipment.delivery_province}`
                        : ''}
                    </span>
                  </div>
                </div>
                <div className="border-t border-dotted border-black pt-0.5">
                  <span className="font-bold">Tlp : </span>
                  <span>{shipment.receiver_phone || '-'}</span>
                </div>
              </div>
            </div>

            {/* META INFO STACK */}
            <div className="col-span-4 flex flex-col text-[9.5px]">
              <div className="px-1.5 py-0.5 border-b border-black flex justify-between gap-1">
                <span>
                  <span className="font-bold">TGL: </span>
                  {formatDateIndo(shipment.booking_date)}
                </span>
              </div>

              <div className="grid grid-cols-2 border-b border-black text-center">
                <div className="border-r border-black p-0.5">
                  <div className="font-bold uppercase text-[8.5px]">ASAL</div>
                  <div className="font-extrabold text-[10.5px]">{shipment.origin_city}</div>
                </div>
                <div className="p-0.5">
                  <div className="font-bold uppercase text-[8.5px]">TUJUAN</div>
                  <div className="font-extrabold text-[10.5px]">
                    {shipment.destination_city}
                  </div>
                </div>
              </div>

              <div className="px-1.5 py-0.5 border-b border-black">
                <span className="font-bold">Surat Jalan / REF : </span>
                <span>{shipment.ref_number || '-'}</span>
              </div>
              <div className="px-1.5 py-0.5 border-b border-black">
                <span className="font-bold">Isi Barang : </span>
                <span>{shipment.goods_description}</span>
              </div>
              <div className="px-1.5 py-0.5 border-b border-black">
                <span className="font-bold">Packing / Catatan : </span>
                <span>{shipment.handling_instructions || '-'}</span>
              </div>

              {/* Koli & Berat/Volume — Kubikasi (Volume) TIDAK menampilkan Berat Kg */}
              <div className="grid grid-cols-2 border-b border-black text-center">
                <div className="border-r border-black p-1">
                  <div className="text-[8.5px] font-bold uppercase">Jumlah Koli</div>
                  <div className="text-sm font-black leading-tight">{totalKoli}</div>
                </div>
                {isVolume ? (
                  <div className="p-1">
                    <div className="text-[8.5px] font-bold uppercase">Volume (Kubikasi)</div>
                    <div className="text-sm font-black leading-tight">
                      {totalCBM.toFixed(3)} CBM
                    </div>
                  </div>
                ) : (
                  <div className="p-1">
                    <div className="text-[8.5px] font-bold uppercase">
                      {isBorongan ? 'Berat (Borongan)' : 'Berat'}
                    </div>
                    <div className="text-sm font-black leading-tight">
                      {chargeableWeight.toFixed(1)} Kg
                    </div>
                  </div>
                )}
              </div>

              {!isBorongan && (
                <div className="px-1.5 py-0.5 text-center">
                  <span className="font-bold text-[8.5px]">Dimensi (Cm): </span>
                  <span className="font-mono text-[9px]">
                    {uniqueDimSummary.length > 0
                      ? uniqueDimSummary.join(', ')
                      : '-'}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Middle Row: Service, Insurance, Payment & Pricing Detail */}
          <div className="grid grid-cols-12 border-b border-black">
            <div className="col-span-8 border-r border-black flex flex-col">
              <div className="dot-bg text-center font-bold border-b border-black py-0.5 uppercase text-[9.5px] bg-gray-50">
                SERVICE, ASURANSI &amp; PEMBAYARAN
              </div>
              <div className="p-1.5 space-y-1 flex-1 text-[9.5px]">
                <div className="font-semibold">
                  LAYANAN: <span className="font-bold">{shipment.service_type}</span> | VIA:{' '}
                  <span className="font-bold">{shipment.transport_via}</span> | ASURANSI:{' '}
                  <span className="font-bold">
                    {Number(shipment.insurance_cost) > 0 ? 'Ya' : 'Tidak'}
                  </span>{' '}
                  | BAYAR:{' '}
                  <span className="font-bold uppercase">
                    {shipment.payment_type} ({shipment.payment_status})
                  </span>
                </div>
                {company?.bank_account && (
                  <div>
                    <span className="font-bold">Rekening Resmi: </span>
                    <span className="font-mono">{company.bank_account}</span>
                  </div>
                )}
                <div className="text-[8.5px] pt-0.5 border-t border-dotted border-black">
                  Syarat: Barang tunduk pada ketentuan ekspedisi yang berlaku. Klaim kekurangan/kerusakan maksimal 1×24 jam saat serah terima barang.
                </div>
              </div>
            </div>

            <div className="col-span-4 flex flex-col">
              <div className="dot-bg grid grid-cols-2 text-center font-bold border-b border-black py-0.5 text-[9.5px] bg-gray-50">
                <span className="border-r border-black">Rincian Biaya</span>
                <span>Nominal</span>
              </div>
              <div className="p-1.5 space-y-0.5 text-[9.5px] tabular-nums">
                <div className="flex justify-between">
                  <span>
                    {isBorongan
                      ? 'Ongkir (Borongan):'
                      : `Ongkir (${shipment.chargeable_type} @ ${formatRupiah(shipment.rate_per_unit)}):`}
                  </span>
                  <span className="font-semibold">
                    {formatRupiah(shipment.shipping_cost)}
                  </span>
                </div>
                {Number(shipment.packing_cost) > 0 && (
                  <div className="flex justify-between">
                    <span>Biaya Packing:</span>
                    <span>{formatRupiah(shipment.packing_cost)}</span>
                  </div>
                )}
                {Number(shipment.insurance_cost) > 0 && (
                  <div className="flex justify-between">
                    <span>Premi Asuransi:</span>
                    <span>{formatRupiah(shipment.insurance_cost)}</span>
                  </div>
                )}
                {Number(shipment.other_cost) > 0 && (
                  <div className="flex justify-between">
                    <span>
                      Biaya Handling{shipment.handling_notes ? ` (${shipment.handling_notes})` : ''}:
                    </span>
                    <span>{formatRupiah(shipment.other_cost)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold border-t border-dotted border-black pt-0.5 mt-0.5">
                  <span>{Number(shipment.tax_amount || 0) > 0 ? 'Subtotal (DPP):' : 'Subtotal:'}</span>
                  <span>
                    {formatRupiah(
                      Number(shipment.shipping_cost || 0) +
                        Number(shipment.packing_cost || 0) +
                        Number(shipment.insurance_cost || 0) +
                        Number(shipment.other_cost || 0)
                    )}
                  </span>
                </div>
                {Number(shipment.tax_amount || 0) > 0 && (
                  <div className="flex justify-between">
                    <span>PPN ({Number(shipment.tax_rate || 0)}%):</span>
                    <span>{formatRupiah(Number(shipment.tax_amount || 0))}</span>
                  </div>
                )}
                <div className="flex justify-between font-black text-[11px] border-t border-black pt-0.5 mt-0.5">
                  <span>TOTAL TAGIHAN:</span>
                  <span>{formatRupiah(shipment.total_bill)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Kotak Note / Keterangan di Bawah STT (Reff, Nopol Truk, Armada Kapal) */}
          <div className="px-2 py-1 border-b border-black text-[9.5px] min-h-[26px]">
            <span className="font-bold uppercase">Note / Keterangan : </span>
            <span>{shipment.stt_notes || '-'}</span>
          </div>

          {/* Signature Footer (3 Columns) */}
          <div className="grid grid-cols-3 text-center text-[9.5px]">
            <div className="border-r border-black p-1.5">
              <div className="font-bold uppercase">PETUGAS</div>
              <div className="h-10" />
              <div className="border-t border-dotted border-black pt-0.5">
                Cap &amp; Nama Jelas ({companyName.slice(0, 22)})
              </div>
            </div>
            <div className="border-r border-black p-1.5">
              <div className="font-bold uppercase">PENGIRIM</div>
              <div className="h-10" />
              <div className="border-t border-dotted border-black pt-0.5">
                Cap &amp; Nama Jelas ({shipment.sender_name.slice(0, 22)})
              </div>
            </div>
            <div className="p-1.5">
              <div className="font-bold uppercase">PENERIMA</div>
              <div className="h-10" />
              <div className="border-t border-dotted border-black pt-0.5">
                Cap &amp; Nama Jelas ({shipment.receiver_name.slice(0, 22)})
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
