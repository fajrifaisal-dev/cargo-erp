'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createManifest, updateManifest } from '@/app/actions/manifests';
import { ManifestShipment } from '@/types/database';
import { ArrowLeft, Ship, Save } from 'lucide-react';
import Link from 'next/link';
import { SearchableSelect } from '@/components/ui/SearchableSelect';

interface CreateManifestFormProps {
  regions?: Array<{ city: string; province?: string }>;
  initialManifest?: ManifestShipment;
}

export function CreateManifestForm({
  regions = [],
  initialManifest,
}: CreateManifestFormProps) {
  const isEdit = Boolean(initialManifest);
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [manifestNumber, setManifestNumber] = useState(
    initialManifest?.manifest_number || ''
  );
  const [vendorName, setVendorName] = useState(
    initialManifest?.vendor_name || 'PT. Meratus Line'
  );
  const [vesselName, setVesselName] = useState(
    initialManifest?.vessel_name || ''
  );
  const [destinationCity, setDestinationCity] = useState(
    initialManifest?.destination_city || 'Makassar'
  );
  const [departureDate, setDepartureDate] = useState(
    initialManifest?.departure_date
      ? initialManifest.departure_date.slice(0, 10)
      : new Date().toISOString().slice(0, 10)
  );
  const [vendorCost, setVendorCost] = useState<number>(
    Number(initialManifest?.vendor_cost || 0)
  );
  const [plateNumber, setPlateNumber] = useState(
    initialManifest?.plate_number || ''
  );
  const [driverName, setDriverName] = useState(
    initialManifest?.driver_name || ''
  );
  const [helperName, setHelperName] = useState(
    initialManifest?.helper_name || ''
  );

  const cityOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ value: string; label: string; subLabel?: string }> = [];
    for (const r of regions) {
      const city = r.city?.trim();
      if (!city) continue;
      const key = city.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({
        value: city,
        label: city,
        subLabel: r.province || undefined,
      });
    }
    return list;
  }, [regions]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!vendorName.trim() || !destinationCity.trim()) {
      setErrorMsg('Semua kolom bertanda * wajib diisi');
      return;
    }

    startTransition(async () => {
      try {
        if (isEdit && initialManifest) {
          await updateManifest(initialManifest.id, {
            manifest_number: manifestNumber.trim() || undefined,
            vendor_name: vendorName.trim(),
            vessel_name: vesselName.trim() || undefined,
            destination_city: destinationCity.trim(),
            departure_date: departureDate,
            vendor_cost: Number(vendorCost || 0),
            plate_number: plateNumber.trim() || undefined,
            driver_name: driverName.trim() || undefined,
            helper_name: helperName.trim() || undefined,
          });
          router.push(`/manifests/${initialManifest.id}`);
          router.refresh();
        } else {
          const created = await createManifest({
            manifest_number: manifestNumber.trim() || undefined,
            vendor_name: vendorName.trim(),
            vessel_name: vesselName.trim() || undefined,
            destination_city: destinationCity.trim(),
            departure_date: departureDate,
            vendor_cost: Number(vendorCost || 0),
            plate_number: plateNumber.trim() || undefined,
            driver_name: driverName.trim() || undefined,
            helper_name: helperName.trim() || undefined,
          });

          router.push(`/manifests/${created.id}`);
        }
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : isEdit
              ? 'Gagal memperbarui manifest'
              : 'Gagal membuat manifest'
        );
      }
    });
  };

  const inputCls =
    'w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl text-gray-900 focus:outline-none focus:bg-white focus:border-brand';

  return (
    <form onSubmit={handleSubmit} className="space-y-4 max-w-2xl mx-auto text-xs">
      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
          {errorMsg}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-3xl px-5 py-3.5 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-2.5">
          <Link
            href={isEdit && initialManifest ? `/manifests/${initialManifest.id}` : '/manifests'}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-gray-700 border border-slate-200"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <span className="font-bold text-sm text-gray-900 flex items-center gap-1.5">
            <Ship className="w-4 h-4 text-brand" />
            {isEdit
              ? `Edit Daftar Muat (${initialManifest?.manifest_number})`
              : 'Buat Daftar Muat (DM) Pelayaran Baru'}
          </span>
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="flex items-center gap-1.5 px-4 h-9 rounded-xl bg-brand font-bold transition-colors shadow-sm disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          <span>
            {isPending
              ? 'Menyimpan...'
              : isEdit
                ? 'Simpan Perubahan'
                : 'Simpan Manifest'}
          </span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-3xl p-6 space-y-4 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-slate-600 font-semibold mb-1">
              Nomor Manifest (DM){' '}
              <span className="text-[10px] font-normal text-slate-400">
                (Kosongkan untuk otomatis)
              </span>
            </label>
            <input
              type="text"
              value={manifestNumber}
              onChange={(e) => setManifestNumber(e.target.value)}
              placeholder="Auto: DM-DST-0001-11-12-2026"
              className={`${inputCls} font-mono`}
            />
          </div>

          <div>
            <label className="block text-slate-600 font-semibold mb-1">
              Tanggal Berangkat Kapal (ETD) *
            </label>
            <input
              type="date"
              value={departureDate}
              onChange={(e) => setDepartureDate(e.target.value)}
              className={inputCls}
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-slate-600 font-semibold mb-1">
              Vendor Pelayaran (Shipping Line) *
            </label>
            <input
              type="text"
              list="shipping-vendors"
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
              placeholder="PT. Meratus Line / Temas / SPIL"
              className={inputCls}
              required
            />
            <datalist id="shipping-vendors">
              <option value="PT. Meratus Line" />
              <option value="PT. Pelayaran Tempuran Emas (Temas)" />
              <option value="PT. Salam Pacific Indonesia Lines (SPIL)" />
              <option value="PT. Tanto Intim Line" />
              <option value="PT. Samudera Indonesia" />
            </datalist>
          </div>

          <div>
            <label className="block text-slate-600 font-semibold mb-1">
              Nama Kapal & No. Voyage
            </label>
            <input
              type="text"
              value={vesselName}
              onChange={(e) => setVesselName(e.target.value)}
              placeholder="Contoh: KM. Meratus Jayapura V.2410"
              className={inputCls}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-slate-600 font-semibold mb-1">
              Kota Pelabuhan Tujuan *
            </label>
            <SearchableSelect
              options={cityOptions}
              value={destinationCity}
              onChange={setDestinationCity}
              placeholder="-- Pilih Kota Pelabuhan Tujuan --"
              searchPlaceholder="Cari kota/provinsi atau ketik manual..."
              allowCustom
            />
          </div>

          <div>
            <label className="block text-slate-600 font-semibold mb-1">
              Biaya Freight ke Vendor Pelayaran (Rp)
            </label>
            <input
              type="number"
              value={vendorCost || ''}
              onChange={(e) => setVendorCost(parseFloat(e.target.value) || 0)}
              placeholder="0"
              className={`${inputCls} tabular-nums`}
            />
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2.5">
            Informasi Armada Truk &amp; Kru (Opsional)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-slate-600 font-semibold mb-1">
                Nomor Polisi (Nopol)
              </label>
              <input
                type="text"
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value)}
                placeholder="Contoh: L 9123 UX"
                className={`${inputCls} font-mono uppercase`}
              />
            </div>

            <div>
              <label className="block text-slate-600 font-semibold mb-1">
                Nama Supir
              </label>
              <input
                type="text"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder="Nama supir truk"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-slate-600 font-semibold mb-1">
                Nama Kenek
              </label>
              <input
                type="text"
                value={helperName}
                onChange={(e) => setHelperName(e.target.value)}
                placeholder="Nama kenek truk"
                className={inputCls}
              />
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
