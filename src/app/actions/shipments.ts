'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import {
  computeNextSequenceCode,
  formatRupiah,
  formatSupabaseError,
  getTenantPrefix,
  safeActionErrorMessage,
} from '@/lib/utils';
import {
  requireInvoiceManager,
  requireTenantAccess,
} from '@/lib/auth';
import {
  sanitizeNonNegativeAmount as sanitizeNonNegative,
  sanitizeNonNegativeFloat as sanitizePositiveOrZeroFloat,
} from '@/lib/security-rules';
import { getCompanyMappingLookup, insertIdempotentJournal } from './pro-accounting';
import { logShipmentStatusChange } from '@/lib/shipment-audit';
import { Shipment, ShipmentStatusLog } from '@/types/database';

/* Validasi keamanan nominal finansial & dimensi koli STT agar tidak ada nilai negatif atau NaN sebelum disimpan ke Supabase. */
function validateShipmentFinancials(payload: CreateShipmentPayload) {
  sanitizeNonNegative(payload.rate_per_unit, 'Tarif per unit');
  sanitizeNonNegative(payload.shipping_cost, 'Ongkir utama');
  sanitizeNonNegative(payload.packing_cost, 'Biaya packing');
  sanitizeNonNegative(payload.insurance_cost, 'Biaya asuransi');
  sanitizeNonNegative(payload.other_cost, 'Biaya lain-lain');

  for (let i = 0; i < (payload.items || []).length; i++) {
    const it = payload.items[i];
    sanitizePositiveOrZeroFloat(it.dim_p, `Panjang koli #${i + 1}`);
    sanitizePositiveOrZeroFloat(it.dim_l, `Lebar koli #${i + 1}`);
    sanitizePositiveOrZeroFloat(it.dim_t, `Tinggi koli #${i + 1}`);
    sanitizePositiveOrZeroFloat(it.actual_kg, `Berat koli #${i + 1}`);
  }
}

export interface CreateShipmentPayload {
  receipt_number?: string;
  member_id?: string | null;
  booking_date: string;
  pickup_date?: string;
  ref_number?: string;

  sender_name: string;
  sender_phone?: string;
  sender_address?: string;

  receiver_name: string;
  receiver_phone?: string;
  receiver_address?: string;

  origin_city: string;
  destination_city: string;
  delivery_province?: string;
  service_type: string;
  transport_via: string;

  goods_description: string;
  handling_instructions?: string;

  chargeable_type: 'Weight' | 'Volume' | 'Flat' | 'Borongan';
  borongan_koli?: number;
  borongan_kg?: number;
  rate_per_unit: number;
  shipping_cost: number;
  packing_cost?: number;
  insurance_cost?: number;
  other_cost?: number;
  tax_rate?: number;
  handling_notes?: string;
  stt_notes?: string;

  payment_type: 'Cash' | 'COD' | 'Invoice';
  payment_status: 'Unpaid' | 'Paid';
  auto_save_members?: boolean;

  items: Array<{
    package_type: string;
    dim_p: number;
    dim_l: number;
    dim_t: number;
    actual_kg: number;
  }>;
}

interface GetShipmentsOptions {
  search?: string;
  status?: string;
  paymentStatus?: string;
  dateFrom?: string;
  dateTo?: string;
  onlyDeleted?: boolean;
  limit?: number;
}

/* Builder query Supabase untuk tabel shipments + relasi (company, member, manifest, invoice, items) beserta filter status, tanggal, pencarian, dan soft-delete. */
function applyShipmentFilters(
  supabase: Awaited<ReturnType<typeof createClient>>,
  companyId: string,
  options: GetShipmentsOptions | undefined,
  useDeletedFilter: boolean
) {
  let query = supabase
    .from('shipments')
    .select(`
      *,
      company:companies(*),
      member:members(*),
      manifest:manifest_shipments(*),
      invoice:invoices(id, invoice_number),
      items:shipment_items(*)
    `)
    .eq('company_id', companyId)
    .order('created_at', { ascending: false });

  if (useDeletedFilter) {
    query = options?.onlyDeleted
      ? query.not('deleted_at', 'is', null)
      : query.is('deleted_at', null);
  }

  if (options?.status && options.status !== 'all') {
    query = query.eq('shipment_status', options.status);
  }

  if (options?.paymentStatus && options.paymentStatus !== 'all') {
    query = query.eq('payment_status', options.paymentStatus);
  }

  if (options?.dateFrom) {
    query = query.gte('booking_date', options.dateFrom);
  }

  if (options?.dateTo) {
    query = query.lte('booking_date', options.dateTo);
  }

  if (options?.search) {
    const s = options.search;
    query = query.or(
      `receipt_number.ilike.%${s}%,sender_name.ilike.%${s}%,receiver_name.ilike.%${s}%,destination_city.ilike.%${s}%`
    );
  }

  if (options?.limit) {
    query = query.limit(options.limit);
  }

  return query;
}

/* Server Action [GET]: Mengambil daftar resi STT milik tenant aktif untuk halaman /shipments & Dashboard, lengkap dengan fallback jika kolom deleted_at belum dimigrasi. */
export async function getShipments(options?: GetShipmentsOptions) {
  const auth = await requireTenantAccess();
  const supabase = await createClient();
  const companyId = auth.activeCompanyId;

  let { data, error } = await applyShipmentFilters(
    supabase,
    companyId,
    options,
    true
  );

  // Graceful fallback if `deleted_at` column has not been migrated in Supabase yet
  if (error && error.message?.includes('deleted_at')) {
    if (options?.onlyDeleted) {
      return [] as Shipment[];
    }
    const retry = await applyShipmentFilters(
      supabase,
      companyId,
      options,
      false
    );
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    console.warn('Warning fetching shipments:', formatSupabaseError(error));
    return [];
  }
  return data as Shipment[];
}

/* Server Action [GET]: Mengambil detail 1 resi STT beserta item koli & relasinya berdasarkan ID (terproteksi isolasi company_id) untuk halaman /shipments/[id] & cetak PDF. */
export async function getShipmentById(id: string) {
  const auth = await requireTenantAccess();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('shipments')
    .select(`
      *,
      company:companies(*),
      member:members(*),
      manifest:manifest_shipments(*),
      invoice:invoices(id, invoice_number),
      items:shipment_items(*)
    `)
    .eq('id', id)
    .eq('company_id', auth.activeCompanyId)
    .single();

  if (error) {
    console.warn('Warning fetching shipment by id:', formatSupabaseError(error));
    return null;
  }

  // Ambil riwayat audit perubahan status STT secara terpisah (graceful jika tabel belum dimigrasi)
  const { data: logsData } = await supabase
    .from('shipment_status_logs')
    .select('*')
    .eq('company_id', auth.activeCompanyId)
    .eq('shipment_id', id)
    .order('created_at', { ascending: false });

  return {
    ...(data as Shipment),
    status_logs: (logsData || []) as ShipmentStatusLog[],
  };
}

/* Menyusun objek record bersih untuk insert/update ke tabel shipments dengan sanitasi angka biaya, PPN opsional & default status bayar. */
function buildShipmentRecord(
  payload: CreateShipmentPayload,
  receiptNumber: string,
  includePickupDate: boolean,
  includeTaxColumns = true
) {
  const shippingCost = sanitizeNonNegative(payload.shipping_cost, 'Ongkir utama');
  const packingCost = sanitizeNonNegative(payload.packing_cost, 'Biaya packing');
  const insuranceCost = sanitizeNonNegative(payload.insurance_cost, 'Biaya asuransi');
  const otherCost = sanitizeNonNegative(payload.other_cost, 'Biaya handling / lain-lain');
  const rawTaxRate = Number(payload.tax_rate || 0);
  const safeTaxRate =
    Number.isFinite(rawTaxRate) && rawTaxRate > 0
      ? Math.min(100, Number(rawTaxRate.toFixed(2)))
      : 0;
  const subtotal = shippingCost + packingCost + insuranceCost + otherCost;
  const taxAmount =
    safeTaxRate > 0 ? Math.round((subtotal * safeTaxRate) / 100) : 0;

  return {
    member_id: payload.member_id || null,
    receipt_number: receiptNumber,
    booking_date: payload.booking_date,
    ...(includePickupDate && payload.pickup_date
      ? { pickup_date: payload.pickup_date }
      : {}),
    ref_number: payload.ref_number || null,

    sender_name: payload.sender_name,
    sender_phone: payload.sender_phone || null,
    sender_address: payload.sender_address || null,

    receiver_name: payload.receiver_name,
    receiver_phone: payload.receiver_phone || null,
    receiver_address: payload.receiver_address || null,

    origin_city: payload.origin_city || 'Surabaya',
    destination_city: payload.destination_city,
    delivery_province: payload.delivery_province || null,
    service_type: payload.service_type || 'Reguler',
    transport_via: payload.transport_via || 'Laut',

    goods_description: payload.goods_description || 'General Cargo',
    handling_instructions: payload.handling_instructions || null,

    chargeable_type: payload.chargeable_type || 'Weight',
    borongan_koli:
      payload.chargeable_type === 'Borongan'
        ? Math.max(0, Math.round(Number(payload.borongan_koli || 0)))
        : 0,
    borongan_kg:
      payload.chargeable_type === 'Borongan'
        ? sanitizePositiveOrZeroFloat(payload.borongan_kg || 0, 'Berat borongan')
        : 0,
    rate_per_unit: sanitizeNonNegative(payload.rate_per_unit, 'Tarif per unit'),
    shipping_cost: shippingCost,
    packing_cost: packingCost,
    insurance_cost: insuranceCost,
    other_cost: otherCost,
    ...(includeTaxColumns
      ? { tax_rate: safeTaxRate, tax_amount: taxAmount }
      : {}),
    handling_notes: payload.handling_notes?.trim() || null,
    stt_notes: payload.stt_notes?.trim() || null,

    payment_type: payload.payment_type || 'Invoice',
    payment_status:
      payload.payment_status ||
      (payload.payment_type === 'Cash' ? 'Paid' : 'Unpaid'),
  };
}

/* Menyimpan/mengganti rincian koli ke tabel shipment_items secara batch (chunk 250 baris) agar aman untuk pengiriman ratusan koli sekaligus. */
async function replaceShipmentItems(
  shipmentId: string,
  items: CreateShipmentPayload['items'],
  clearExisting: boolean
) {
  const supabase = await createClient();
  if (clearExisting) {
    const { error: delError } = await supabase
      .from('shipment_items')
      .delete()
      .eq('shipment_id', shipmentId);
    if (delError) {
      console.warn('Warning clearing shipment items:', formatSupabaseError(delError));
    }
  }

  if (items && items.length > 0) {
    const itemsToInsert = items.map((item, index) => ({
      shipment_id: shipmentId,
      koli_index: index + 1,
      package_type: item.package_type || 'Koli',
      dim_p: item.dim_p || 0,
      dim_l: item.dim_l || 0,
      dim_t: item.dim_t || 0,
      actual_kg: item.actual_kg || 0,
    }));

    const CHUNK_SIZE = 250;
    for (let i = 0; i < itemsToInsert.length; i += CHUNK_SIZE) {
      const chunk = itemsToInsert.slice(i, i + CHUNK_SIZE);
      const { error: itemsError } = await supabase
        .from('shipment_items')
        .insert(chunk);

      if (itemsError) {
        console.warn('Warning inserting shipment items:', formatSupabaseError(itemsError));
        break;
      }
    }
  }
}

/* Membuat nomor resi STT otomatis ringkas & anti-duplikat per tenant dengan format {PREFIX}-{URUT 4 DIGIT} (mis. DST-0001) berbasis max sequence + cek unik di DB. */
async function generateTenantReceiptNumber(
  companyId: string,
  _bookingDate?: string
): Promise<string> {
  const supabase = await createClient();
  const [{ data: company }, { data: existingRows, count }] = await Promise.all([
    supabase
      .from('companies')
      .select('slug, name')
      .eq('id', companyId)
      .single(),
    supabase
      .from('shipments')
      .select('receipt_number', { count: 'exact' })
      .eq('company_id', companyId)
      .order('created_at', { ascending: false })
      .limit(5000),
  ]);

  const prefix = getTenantPrefix(company);
  const { nextSeq: startSeq, format } = computeNextSequenceCode(
    prefix,
    (existingRows || []).map((r) => r.receipt_number),
    count || 0
  );

  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = format(startSeq + attempt);
    const { data: existing } = await supabase
      .from('shipments')
      .select('id')
      .eq('company_id', companyId)
      .eq('receipt_number', candidate)
      .maybeSingle();

    if (!existing) {
      return candidate;
    }
  }

  const fallbackSeq = String(Date.now()).slice(-6);
  return `${prefix}-${fallbackSeq}`;
}

/* Server Action [POST]: Menyimpan STT baru dari /shipments/new ke tabel shipments & shipment_items; khusus Mode Pro langsung auto-posting Jurnal Double-Entry (Kas/Piutang vs Pendapatan). */
export async function createShipment(payload: CreateShipmentPayload) {
  const auth = await requireTenantAccess();
  validateShipmentFinancials(payload);

  const supabase = await createClient();
  const companyId = auth.activeCompanyId;

  if (payload.member_id) {
    const { data: member } = await supabase
      .from('members')
      .select('id')
      .eq('id', payload.member_id)
      .eq('company_id', companyId)
      .maybeSingle();
    if (!member) {
      throw new Error('Member yang dipilih tidak valid untuk ekspedisi aktif.');
    }
  }

  // Marketing cannot force Unpaid/Invoice shipments to Paid without Finance/Admin
  const safePayload: CreateShipmentPayload = auth.canManagePaymentStatus
    ? payload
    : {
        ...payload,
        payment_status: payload.payment_type === 'Cash' ? 'Paid' : 'Unpaid',
      };

  // Auto-save Pengirim & Penerima baru ke Master Member di belakang layar (anti-duplikat case-insensitive)
  let resolvedMemberId = safePayload.member_id || null;
  if (safePayload.auto_save_members !== false) {
    try {
      const normalize = (s?: string | null) =>
        (s || '').trim().replace(/\s+/g, ' ');
      const candidates = [
        {
          role: 'sender' as const,
          name: normalize(safePayload.sender_name),
          phone: normalize(safePayload.sender_phone) || null,
          address: normalize(safePayload.sender_address) || null,
        },
        {
          role: 'receiver' as const,
          name: normalize(safePayload.receiver_name),
          phone: normalize(safePayload.receiver_phone) || null,
          address: normalize(safePayload.receiver_address) || null,
        },
      ].filter((c) => c.name.length >= 2);

      const { data: existingMembers } = await supabase
        .from('members')
        .select('id, name')
        .eq('company_id', companyId)
        .limit(5000);

      const existingMap = new Map<string, string>();
      for (const m of existingMembers || []) {
        existingMap.set(normalize(m.name).toLowerCase(), m.id);
      }

      let insertedAny = false;
      for (const cand of candidates) {
        const key = cand.name.toLowerCase();
        const foundId = existingMap.get(key);
        if (foundId) {
          if (
            cand.role === 'sender' &&
            !resolvedMemberId &&
            safePayload.payment_type === 'Invoice'
          ) {
            resolvedMemberId = foundId;
          }
          continue;
        }
        const { data: created } = await supabase
          .from('members')
          .insert({
            company_id: companyId,
            name: cand.name,
            phone: cand.phone,
            address: cand.address,
            payment_term_days: 14,
            credit_limit: 0,
          })
          .select('id')
          .single();

        if (created?.id) {
          existingMap.set(key, created.id);
          insertedAny = true;
          if (
            cand.role === 'sender' &&
            !resolvedMemberId &&
            safePayload.payment_type === 'Invoice'
          ) {
            resolvedMemberId = created.id;
          }
        }
      }

      if (insertedAny) {
        revalidatePath('/members');
        revalidatePath('/shipments/new');
      }
    } catch (memberSyncErr) {
      console.warn('[createShipment.autoSaveMembers]', memberSyncErr);
    }
  }

  const finalPayload: CreateShipmentPayload = {
    ...safePayload,
    member_id: resolvedMemberId,
  };

  // Generate tenant-aware receipt number: {PREFIX}-{UNIQUE_NUM}-{DD-MM-YYYY}
  const receiptNumber =
    finalPayload.receipt_number && finalPayload.receipt_number.trim() !== ''
      ? finalPayload.receipt_number.trim()
      : await generateTenantReceiptNumber(companyId, finalPayload.booking_date);

  let { data: shipment, error: shipmentError } = await supabase
    .from('shipments')
    .insert({
      company_id: companyId,
      shipment_status: 'Pending',
      ...buildShipmentRecord(finalPayload, receiptNumber, true),
    })
    .select()
    .single();

  if (
    shipmentError &&
    (shipmentError.message?.includes('pickup_date') ||
      shipmentError.message?.includes('tax_rate') ||
      shipmentError.message?.includes('tax_amount'))
  ) {
    const retry = await supabase
      .from('shipments')
      .insert({
        company_id: companyId,
        shipment_status: 'Pending',
        ...buildShipmentRecord(
          finalPayload,
          receiptNumber,
          !shipmentError.message?.includes('pickup_date'),
          false
        ),
      })
      .select()
      .single();
    shipment = retry.data;
    shipmentError = retry.error;
  }

  if (shipmentError || !shipment) {
    throw new Error(
      safeActionErrorMessage(
        'createShipment',
        shipmentError,
        'Gagal menyimpan data STT baru.'
      )
    );
  }

  await replaceShipmentItems(
    shipment.id,
    safePayload.chargeable_type === 'Borongan' ? [] : safePayload.items,
    false
  );

  // Catat audit log pembuatan STT awal
  await logShipmentStatusChange({
    companyId,
    shipmentIds: [shipment.id],
    previousStatus: null,
    newStatus: 'Pending',
    userId: auth.userId,
    userName: auth.profile?.full_name || auth.email || 'Admin',
    notes: 'STT baru diterbitkan',
  });

  // Auto-post Double-Entry Journal if tenant is in Versi Full Pro
  if (auth.isProPlan && Number(shipment.total_bill || 0) > 0) {
    try {
      const { map, coaNames } = await getCompanyMappingLookup(companyId);
      const nameOf = (code: string) => coaNames[code] || `Akun ${code}`;
      const total = Number(shipment.total_bill || 0);
      const freight = Number(shipment.shipping_cost || 0);
      const addon =
        Number(shipment.packing_cost || 0) +
        Number(shipment.insurance_cost || 0) +
        Number(shipment.other_cost || 0);
      const isCashPaid =
        shipment.payment_type === 'Cash' && shipment.payment_status === 'Paid';
      const debitCode = isCashPaid ? map.stt_cash_debit : map.stt_ar_debit;

      const lines: Array<{
        account_code: string;
        account_name: string;
        debit: number;
        credit: number;
      }> = [
        {
          account_code: debitCode,
          account_name: nameOf(debitCode),
          debit: total,
          credit: 0,
        },
      ];
      if (freight > 0) {
        lines.push({
          account_code: map.stt_freight_revenue,
          account_name: nameOf(map.stt_freight_revenue),
          debit: 0,
          credit: freight,
        });
      }
      if (addon > 0) {
        lines.push({
          account_code: map.stt_addon_revenue,
          account_name: nameOf(map.stt_addon_revenue),
          debit: 0,
          credit: addon,
        });
      }
      await insertIdempotentJournal({
        companyId,
        userId: auth.userId,
        entryDate: shipment.booking_date || new Date().toISOString().slice(0, 10),
        sourceType: 'STT',
        sourceId: shipment.id,
        description: `STT ${shipment.receipt_number} (${shipment.sender_name} → ${shipment.destination_city}) [${shipment.payment_type}]`,
        lines,
      });
    } catch (jErr) {
      console.warn('[createShipment.autoJournal]', jErr);
    }
  }

  revalidatePath('/shipments');
  revalidatePath('/');
  return shipment;
}

/* Server Action [PUT]: Memperbarui data STT & item koli dari /shipments/[id]/edit; hanya role Finance/Admin yang boleh mengubah payment_status. */
export async function updateShipment(
  id: string,
  payload: CreateShipmentPayload
) {
  const auth = await requireTenantAccess();
  validateShipmentFinancials(payload);

  const supabase = await createClient();
  const companyId = auth.activeCompanyId;

  const { data: existingShipment } = await supabase
    .from('shipments')
    .select(
      'id, shipment_status, payment_status, payment_type, receiver_name, destination_city, chargeable_type, total_bill, goods_description, borongan_koli, items:shipment_items(id)'
    )
    .eq('id', id)
    .eq('company_id', companyId)
    .single();

  if (!existingShipment) {
    throw new Error('Resi tidak ditemukan pada ekspedisi aktif.');
  }

  if (payload.member_id) {
    const { data: member } = await supabase
      .from('members')
      .select('id')
      .eq('id', payload.member_id)
      .eq('company_id', companyId)
      .maybeSingle();
    if (!member) {
      throw new Error('Member yang dipilih tidak valid untuk ekspedisi aktif.');
    }
  }

  // Only Finance & Master Admin may override payment_status during edits
  const safePayload: CreateShipmentPayload = auth.canManagePaymentStatus
    ? payload
    : {
        ...payload,
        payment_status: existingShipment.payment_status as 'Unpaid' | 'Paid',
      };

  const receiptNumber =
    safePayload.receipt_number && safePayload.receipt_number.trim() !== ''
      ? safePayload.receipt_number.trim()
      : await generateTenantReceiptNumber(companyId, safePayload.booking_date);

  let { data: shipment, error: shipmentError } = await supabase
    .from('shipments')
    .update(buildShipmentRecord(safePayload, receiptNumber, true))
    .eq('id', id)
    .eq('company_id', companyId)
    .select()
    .single();

  if (
    shipmentError &&
    (shipmentError.message?.includes('pickup_date') ||
      shipmentError.message?.includes('tax_rate') ||
      shipmentError.message?.includes('tax_amount'))
  ) {
    const retry = await supabase
      .from('shipments')
      .update(
        buildShipmentRecord(
          safePayload,
          receiptNumber,
          !shipmentError.message?.includes('pickup_date'),
          false
        )
      )
      .eq('id', id)
      .eq('company_id', companyId)
      .select()
      .single();
    shipment = retry.data;
    shipmentError = retry.error;
  }

  if (shipmentError || !shipment) {
    throw new Error(
      safeActionErrorMessage(
        'updateShipment',
        shipmentError,
        'Gagal memperbarui data STT.'
      )
    );
  }

  await replaceShipmentItems(
    id,
    safePayload.chargeable_type === 'Borongan' ? [] : safePayload.items,
    true
  );

  // Bangun ringkasan diff perubahan untuk Audit Log
  const changes: string[] = [];
  if (existingShipment.chargeable_type !== shipment.chargeable_type) {
    changes.push(`Mode: ${existingShipment.chargeable_type} → ${shipment.chargeable_type}`);
  }
  const prevTotal = Number(existingShipment.total_bill || 0);
  const nextTotal = Number(shipment.total_bill || 0);
  if (prevTotal !== nextTotal) {
    changes.push(`Total: ${formatRupiah(prevTotal)} → ${formatRupiah(nextTotal)}`);
  }
  const prevKoli =
    existingShipment.chargeable_type === 'Borongan'
      ? Number(existingShipment.borongan_koli || 0)
      : Array.isArray(existingShipment.items)
      ? existingShipment.items.length
      : 0;
  const nextKoli =
    safePayload.chargeable_type === 'Borongan'
      ? Number(safePayload.borongan_koli || 0)
      : (safePayload.items || []).length;
  if (prevKoli !== nextKoli) {
    changes.push(`Koli: ${prevKoli} → ${nextKoli}`);
  }
  if ((existingShipment.destination_city || '') !== (shipment.destination_city || '')) {
    changes.push(`Tujuan: ${existingShipment.destination_city || '-'} → ${shipment.destination_city || '-'}`);
  }
  if ((existingShipment.receiver_name || '') !== (shipment.receiver_name || '')) {
    changes.push(`Penerima: ${existingShipment.receiver_name || '-'} → ${shipment.receiver_name || '-'}`);
  }
  if ((existingShipment.goods_description || '') !== (shipment.goods_description || '')) {
    changes.push(`Barang: ${existingShipment.goods_description || '-'} → ${shipment.goods_description || '-'}`);
  }
  if (existingShipment.payment_status !== shipment.payment_status) {
    changes.push(`Bayar: ${existingShipment.payment_status} → ${shipment.payment_status}`);
  }

  await logShipmentStatusChange({
    companyId,
    shipmentIds: [id],
    previousStatus: existingShipment.shipment_status || null,
    newStatus: 'Data STT Diedit',
    userId: auth.userId,
    userName: auth.profile?.full_name || auth.email || 'Admin',
    notes: changes.length > 0 ? changes.join(' • ') : 'Detail data STT diperbarui',
  });

  revalidatePath('/shipments');
  revalidatePath(`/shipments/${id}`);
  revalidatePath('/');
  return shipment;
}

/* Server Action [PATCH]: Memperbarui status operasional resi (Pending -> Muat Kapal -> Tiba Pelabuhan -> Diterima Cabang) beserta metadata POD (tanggal, penerima, foto). */
export async function updateShipmentStatus(
  id: string,
  status: 'Pending' | 'Muat Kapal' | 'Tiba Pelabuhan' | 'Diterima Cabang',
  extra?: {
    received_date?: string;
    receiver_person?: string;
    pod_photo_url?: string;
  }
) {
  const auth = await requireTenantAccess();
  const supabase = await createClient();

  const updateData: Record<string, unknown> = {
    shipment_status: status,
  };

  if (extra?.received_date) updateData.received_date = extra.received_date;
  if (extra?.receiver_person) updateData.receiver_person = extra.receiver_person;
  if (extra?.pod_photo_url) updateData.pod_photo_url = extra.pod_photo_url;

  const { data: prev } = await supabase
    .from('shipments')
    .select('shipment_status')
    .eq('id', id)
    .eq('company_id', auth.activeCompanyId)
    .maybeSingle();

  const { error } = await supabase
    .from('shipments')
    .update(updateData)
    .eq('id', id)
    .eq('company_id', auth.activeCompanyId);

  if (error) {
    throw new Error(
      safeActionErrorMessage(
        'updateShipmentStatus',
        error,
        'Gagal memperbarui status pengiriman.'
      )
    );
  }

  // Catat audit log user & waktu perubahan status
  await logShipmentStatusChange({
    companyId: auth.activeCompanyId,
    shipmentIds: [id],
    previousStatus: prev?.shipment_status || null,
    newStatus: status,
    userId: auth.userId,
    userName: auth.profile?.full_name || auth.email || 'Admin',
    notes: extra?.receiver_person
      ? `Diterima oleh: ${extra.receiver_person}`
      : undefined,
  });

  revalidatePath('/shipments');
  revalidatePath(`/shipments/${id}`);
  revalidatePath('/');
}

/* Server Action [PATCH]: Mengubah status pembayaran resi (Unpaid/Paid) khusus oleh role Finance atau Master Admin. */
export async function updateShipmentPaymentStatus(
  id: string,
  status: 'Unpaid' | 'Paid'
) {
  const auth = await requireInvoiceManager();
  const supabase = await createClient();

  const { data: prevPay } = await supabase
    .from('shipments')
    .select('payment_status')
    .eq('id', id)
    .eq('company_id', auth.activeCompanyId)
    .maybeSingle();

  const { error } = await supabase
    .from('shipments')
    .update({ payment_status: status })
    .eq('id', id)
    .eq('company_id', auth.activeCompanyId);

  if (error) {
    throw new Error(
      safeActionErrorMessage(
        'updateShipmentPaymentStatus',
        error,
        'Gagal mengubah status pembayaran resi.'
      )
    );
  }

  await logShipmentStatusChange({
    companyId: auth.activeCompanyId,
    shipmentIds: [id],
    previousStatus: prevPay?.payment_status
      ? `Pembayaran: ${prevPay.payment_status}`
      : null,
    newStatus: `Pembayaran: ${status}`,
    userId: auth.userId,
    userName: auth.profile?.full_name || auth.email || 'Admin',
    notes: `Status pembayaran diubah menjadi ${status}`,
  });

  revalidatePath('/shipments');
  revalidatePath(`/shipments/${id}`);
}

/* Server Action [DELETE - Soft]: Memindahkan resi STT ke Tong Sampah dengan mengisi timestamp deleted_at tanpa menghapus data historis dari database. */
export async function softDeleteShipment(id: string) {
  const auth = await requireTenantAccess();
  const supabase = await createClient();
  const companyId = auth.activeCompanyId;

  const { data: prevSoft } = await supabase
    .from('shipments')
    .select('shipment_status')
    .eq('id', id)
    .eq('company_id', companyId)
    .maybeSingle();

  const { error } = await supabase
    .from('shipments')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)
    .eq('company_id', companyId);

  if (error) {
    throw new Error(
      safeActionErrorMessage(
        'softDeleteShipment',
        error,
        'Gagal menghapus sementara resi.'
      )
    );
  }

  await logShipmentStatusChange({
    companyId,
    shipmentIds: [id],
    previousStatus: prevSoft?.shipment_status || null,
    newStatus: 'Dihapus (Tong Sampah)',
    userId: auth.userId,
    userName: auth.profile?.full_name || auth.email || 'Admin',
    notes: 'Resi dipindahkan ke Tong Sampah',
  });

  revalidatePath('/shipments');
  revalidatePath(`/shipments/${id}`);
  revalidatePath('/');
}

/* Server Action [PATCH]: Memulihkan resi STT dari Tong Sampah (mengosongkan deleted_at) agar aktif kembali di daftar resi. */
export async function restoreShipment(id: string) {
  const auth = await requireTenantAccess();
  const supabase = await createClient();
  const companyId = auth.activeCompanyId;

  const { error } = await supabase
    .from('shipments')
    .update({ deleted_at: null })
    .eq('id', id)
    .eq('company_id', companyId);

  if (error) {
    throw new Error(
      safeActionErrorMessage(
        'restoreShipment',
        error,
        'Gagal memulihkan resi.'
      )
    );
  }

  await logShipmentStatusChange({
    companyId,
    shipmentIds: [id],
    previousStatus: 'Dihapus (Tong Sampah)',
    newStatus: 'Dipulihkan dari Tong Sampah',
    userId: auth.userId,
    userName: auth.profile?.full_name || auth.email || 'Admin',
    notes: 'Resi diaktifkan kembali dari Tong Sampah',
  });

  revalidatePath('/shipments');
  revalidatePath(`/shipments/${id}`);
  revalidatePath('/');
}

/* Server Action [DELETE - Hard]: Menghapus permanen resi STT dari tabel shipments (khusus aksi hapus permanen di Tong Sampah). */
export async function deleteShipment(id: string) {
  const auth = await requireTenantAccess();
  const supabase = await createClient();

  const { error } = await supabase
    .from('shipments')
    .delete()
    .eq('id', id)
    .eq('company_id', auth.activeCompanyId);

  if (error) {
    throw new Error(
      safeActionErrorMessage(
        'deleteShipment',
        error,
        'Gagal menghapus permanen resi.'
      )
    );
  }

  revalidatePath('/shipments');
  revalidatePath('/');
}

/* Server Action [GET]: Mengambil daftar STT yang sudah tercatat pada alur STT Kembali (diurutkan terbaru) untuk sub-menu /shipments/returned. */
export async function getReturnedShipments(): Promise<Shipment[]> {
  const auth = await requireTenantAccess();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('shipments')
    .select(`
      *,
      member:members(id, name),
      manifest:manifest_shipments(id, manifest_number)
    `)
    .eq('company_id', auth.activeCompanyId)
    .is('deleted_at', null)
    .not('stt_returned_at', 'is', null)
    .order('stt_return_date', { ascending: false })
    .order('stt_returned_at', { ascending: false });

  if (error) {
    console.warn('[getReturnedShipments]', formatSupabaseError(error));
    return [];
  }
  return (data || []) as unknown as Shipment[];
}

/* Server Action [GET]: Mengambil daftar STT berstatus 'Diterima Cabang' (POD) yang belum tercatat sebagai STT Kembali untuk pilihan dropdown pada modal Catat STT Kembali. */
export async function getReturnableShipments(): Promise<
  Array<{
    id: string;
    receipt_number: string;
    sender_name: string;
    receiver_name: string;
    destination_city: string;
    booking_date: string;
    shipment_status: string;
  }>
> {
  const auth = await requireTenantAccess();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('shipments')
    .select(
      'id, receipt_number, sender_name, receiver_name, destination_city, booking_date, shipment_status'
    )
    .eq('company_id', auth.activeCompanyId)
    .eq('shipment_status', 'Diterima Cabang')
    .is('deleted_at', null)
    .is('stt_returned_at', null)
    .order('created_at', { ascending: false })
    .limit(300);

  if (error) {
    console.warn('[getReturnableShipments]', formatSupabaseError(error));
    return [];
  }
  return data || [];
}

/* Server Action [POST/PATCH]: Mencatat penerimaan dokumen STT Kembali (tanggal kembali, catatan, foto bukti) serta otomatis menulis Audit Log user & waktu. */
export async function recordShipmentReturn(payload: {
  shipment_id: string;
  stt_return_date: string;
  stt_return_notes?: string;
  stt_return_photo_url?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireTenantAccess();
  const supabase = await createClient();

  if (!payload.shipment_id || !payload.stt_return_date) {
    return { ok: false, error: 'Pilih STT dan isi Tanggal Kembali wajib diisi.' };
  }
  if (!payload.stt_return_photo_url || !payload.stt_return_photo_url.trim()) {
    return { ok: false, error: 'Foto bukti STT Kembali wajib diunggah.' };
  }

  const { data: existing } = await supabase
    .from('shipments')
    .select('id, shipment_status')
    .eq('id', payload.shipment_id)
    .eq('company_id', auth.activeCompanyId)
    .maybeSingle();

  if (!existing) {
    return { ok: false, error: 'Resi STT tidak ditemukan pada ekspedisi aktif.' };
  }
  if (existing.shipment_status !== 'Diterima Cabang') {
    return {
      ok: false,
      error:
        'Hanya STT yang sudah berstatus Diterima Cabang (POD) yang dapat dicatat sebagai STT Kembali.',
    };
  }

  const userName = auth.profile?.full_name || auth.email || 'Admin';
  const { error } = await supabase
    .from('shipments')
    .update({
      stt_return_date: payload.stt_return_date,
      stt_return_notes: payload.stt_return_notes?.trim() || null,
      stt_return_photo_url: payload.stt_return_photo_url || null,
      stt_returned_at: new Date().toISOString(),
      stt_returned_by: auth.userId,
      stt_returned_by_name: userName,
    })
    .eq('id', payload.shipment_id)
    .eq('company_id', auth.activeCompanyId);

  if (error) {
    return {
      ok: false,
      error: safeActionErrorMessage(
        'recordShipmentReturn',
        error,
        'Gagal mencatat STT Kembali. Pastikan migrasi SQL terbaru sudah dijalankan.'
      ),
    };
  }

  await logShipmentStatusChange({
    companyId: auth.activeCompanyId,
    shipmentIds: [payload.shipment_id],
    previousStatus: existing.shipment_status,
    newStatus: 'STT Kembali',
    userId: auth.userId,
    userName,
    notes: payload.stt_return_notes?.trim() || `Dokumen STT kembali tgl ${payload.stt_return_date}`,
  });

  revalidatePath('/shipments/returned');
  revalidatePath('/shipments');
  revalidatePath(`/shipments/${payload.shipment_id}`);
  return { ok: true };
}

/* Server Action [PATCH]: Membatalkan catatan STT Kembali jika terjadi salah input agar STT kembali tersedia di daftar aktif. */
export async function cancelShipmentReturn(
  shipmentId: string
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireTenantAccess();
  const supabase = await createClient();

  const { error } = await supabase
    .from('shipments')
    .update({
      stt_return_date: null,
      stt_return_notes: null,
      stt_return_photo_url: null,
      stt_returned_at: null,
      stt_returned_by: null,
      stt_returned_by_name: null,
    })
    .eq('id', shipmentId)
    .eq('company_id', auth.activeCompanyId);

  if (error) {
    return {
      ok: false,
      error: safeActionErrorMessage(
        'cancelShipmentReturn',
        error,
        'Gagal membatalkan status STT Kembali.'
      ),
    };
  }

  await logShipmentStatusChange({
    companyId: auth.activeCompanyId,
    shipmentIds: [shipmentId],
    previousStatus: 'STT Kembali',
    newStatus: 'Batal STT Kembali',
    userId: auth.userId,
    userName: auth.profile?.full_name || auth.email || 'Admin',
    notes: 'Catatan STT Kembali dibatalkan',
  });

  revalidatePath('/shipments/returned');
  revalidatePath('/shipments');
  revalidatePath(`/shipments/${shipmentId}`);
  return { ok: true };
}

/* Server Action [GET]: Mengambil daftar riwayat perubahan status (Audit Log) milik 1 STT untuk ditampilkan di modal Riwayat Status pada Daftar STT. */
export async function getShipmentStatusLogs(
  shipmentId: string
): Promise<ShipmentStatusLog[]> {
  const auth = await requireTenantAccess();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('shipment_status_logs')
    .select('*')
    .eq('shipment_id', shipmentId)
    .eq('company_id', auth.activeCompanyId)
    .order('created_at', { ascending: false });

  if (error) {
    console.warn('[getShipmentStatusLogs]', formatSupabaseError(error));
    return [];
  }
  return (data || []) as ShipmentStatusLog[];
}
