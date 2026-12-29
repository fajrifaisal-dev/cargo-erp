'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import {
  computeNextSequenceCode,
  formatRupiah,
  formatSupabaseError,
  safeActionErrorMessage,
} from '@/lib/utils';
import { requireInvoiceManager, requireTenantAccess } from '@/lib/auth';
import {
  computeValidatedInvoiceTotal,
  sanitizeNonNegativeAmount,
} from '@/lib/security-rules';
import { getCompanyMappingLookup, insertIdempotentJournal } from './pro-accounting';
import {
  fetchEntityActivityLogs,
  logEntityActivity,
} from '@/lib/entity-audit';
import { EntityActivityLog, Invoice } from '@/types/database';

/* Server Action [GET]: Mengambil daftar Invoice penagihan milik tenant aktif (relasi member & shipments) dengan filter status, tanggal, dan nomor faktur untuk /invoices. */
export async function getInvoices(options?: {
  search?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
}) {
  const auth = await requireTenantAccess();
  const supabase = await createClient();
  const companyId = auth.activeCompanyId;

  let query = supabase
    .from('invoices')
    .select(`
      *,
      member:members(*),
      shipments:shipments(id, receipt_number, total_bill, destination_city)
    `)
    .eq('company_id', companyId)
    .order('invoice_date', { ascending: false });

  if (options?.status && options.status !== 'all') {
    query = query.eq('status', options.status);
  }

  if (options?.dateFrom) {
    query = query.gte('invoice_date', options.dateFrom);
  }

  if (options?.dateTo) {
    query = query.lte('invoice_date', options.dateTo);
  }

  if (options?.search) {
    const s = options.search;
    query = query.or(`invoice_number.ilike.%${s}%`);
  }

  const { data, error } = await query;
  if (error) {
    console.warn('Warning fetching invoices:', formatSupabaseError(error));
    return [];
  }
  return data as Invoice[];
}

/* Server Action [GET]: Mengambil detail 1 Invoice beserta data perusahaan, member, dan rincian STT/koli untuk halaman /invoices/[id] & cetak PDF tagihan. */
export async function getInvoiceById(id: string) {
  const auth = await requireTenantAccess();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('invoices')
    .select(`
      *,
      member:members(*),
      company:companies(*),
      shipments:shipments(
        *,
        items:shipment_items(*)
      )
    `)
    .eq('id', id)
    .eq('company_id', auth.activeCompanyId)
    .single();

  if (error) {
    console.warn('Warning fetching invoice by id:', formatSupabaseError(error));
    return null;
  }

  const activityLogs = await fetchEntityActivityLogs(
    auth.activeCompanyId,
    'invoice',
    id
  );

  return {
    ...(data as Invoice),
    activity_logs: activityLogs,
  };
}

/* Server Action [POST]: Membuat faktur penagihan baru (khusus Finance/Admin) dengan memvalidasi kepemilikan STT, menghitung subtotal/diskon/due_date TOP, dan mengikat STT ke invoice_id. */
export async function createInvoice(payload: {
  member_id: string;
  shipment_ids: string[];
  discount_amount?: number;
  tax_enabled?: boolean;
  tax_rate?: number;
  notes?: string;
  due_date?: string;
}) {
  const auth = await requireInvoiceManager();
  const supabase = await createClient();
  const companyId = auth.activeCompanyId;

  const uniqueIds = Array.from(new Set(payload.shipment_ids || [])).filter(Boolean);
  if (uniqueIds.length === 0) {
    throw new Error('Pilih minimal 1 resi untuk dibuatkan invoice.');
  }

  // 1. Validate member belongs to active tenant
  const { data: member, error: memberErr } = await supabase
    .from('members')
    .select('id, payment_term_days')
    .eq('id', payload.member_id)
    .eq('company_id', companyId)
    .single();

  if (memberErr || !member) {
    throw new Error('Member tidak ditemukan pada ekspedisi aktif.');
  }

  // 2. Fetch shipments strictly scoped to active company, not deleted, and not yet billed
  const { data: shipments, error: shipmentsError } = await supabase
    .from('shipments')
    .select('id, total_bill, invoice_id, deleted_at')
    .in('id', uniqueIds)
    .eq('company_id', companyId)
    .is('deleted_at', null);

  if (shipmentsError || !shipments || shipments.length !== uniqueIds.length) {
    throw new Error(
      'Sebagian resi tidak valid, sudah dihapus, atau bukan milik ekspedisi aktif.'
    );
  }

  if (shipments.some((s) => s.invoice_id)) {
    throw new Error('Salah satu resi yang dipilih sudah terikat pada invoice lain.');
  }

  const subtotal = shipments.reduce((sum, s) => sum + Number(s.total_bill || 0), 0);
  const { discount, taxRate, taxAmount, total } = computeValidatedInvoiceTotal(
    subtotal,
    payload.discount_amount,
    Boolean(payload.tax_enabled),
    payload.tax_enabled ? payload.tax_rate ?? 1.1 : 0
  );

  // Auto-generate sequential invoice number: INV-0001, INV-0002, ... (anti-duplikat per tenant)
  const { data: existingInvoices } = await supabase
    .from('invoices')
    .select('invoice_number')
    .eq('company_id', companyId)
    .order('created_at', { ascending: false })
    .limit(5000);

  const { nextSeq: invStartSeq, format: formatInv } = computeNextSequenceCode(
    'INV',
    (existingInvoices || []).map((row) => row.invoice_number),
    0
  );

  let invoiceNumber = formatInv(invStartSeq);
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = formatInv(invStartSeq + attempt);
    const { data: dup } = await supabase
      .from('invoices')
      .select('id')
      .eq('company_id', companyId)
      .eq('invoice_number', candidate)
      .maybeSingle();
    if (!dup) {
      invoiceNumber = candidate;
      break;
    }
  }

  // 3. Determine payment term if due_date not provided
  let dueDate = payload.due_date;
  if (!dueDate) {
    const termDays = member.payment_term_days || 14;
    const d = new Date();
    d.setDate(d.getDate() + termDays);
    dueDate = d.toISOString().slice(0, 10);
  }

  // 4. Insert invoice
  const { data: invoice, error: invoiceError } = await supabase
    .from('invoices')
    .insert({
      company_id: companyId,
      member_id: payload.member_id,
      invoice_number: invoiceNumber,
      invoice_date: new Date().toISOString().slice(0, 10),
      due_date: dueDate,
      subtotal_amount: subtotal,
      discount_amount: discount,
      tax_enabled: Boolean(payload.tax_enabled && taxAmount > 0),
      tax_rate: taxRate,
      tax_amount: taxAmount,
      total_amount: total,
      paid_amount: 0,
      status: 'Unpaid',
      notes: payload.notes || null,
    })
    .select()
    .single();

  if (invoiceError || !invoice) {
    throw new Error(
      safeActionErrorMessage(
        'createInvoice',
        invoiceError,
        'Gagal membuat invoice baru. Silakan coba lagi.'
      )
    );
  }

  // 5. Link shipments to this invoice
  await supabase
    .from('shipments')
    .update({ invoice_id: invoice.id })
    .in('id', uniqueIds)
    .eq('company_id', companyId);

  await logEntityActivity({
    companyId,
    entityType: 'invoice',
    entityId: invoice.id,
    newStatus: 'Invoice Dibuat',
    userId: auth.userId,
    userName: auth.profile?.full_name || auth.email || 'Admin',
    notes: `${uniqueIds.length} STT • Total ${formatRupiah(total)} • Jatuh Tempo ${dueDate}`,
  });

  revalidatePath('/invoices');
  revalidatePath('/shipments');
  return invoice;
}

/* Server Action [PATCH]: Mencatat pembayaran cicilan/pelunasan Invoice & bukti transfer; jika lunas semua STT otomatis 'Paid', dan khusus Mode Pro auto-posting jurnal Bank vs Piutang. */
export async function updateInvoicePayment(payload: {
  invoiceId: string;
  paid_amount: number;
  payment_proof_url?: string;
}) {
  const auth = await requireInvoiceManager();
  const supabase = await createClient();

  const newPaidAmount = sanitizeNonNegativeAmount(payload.paid_amount, 'Nominal bayar');

  const { data: invoice } = await supabase
    .from('invoices')
    .select('invoice_number, status, total_amount, paid_amount')
    .eq('id', payload.invoiceId)
    .eq('company_id', auth.activeCompanyId)
    .single();

  if (!invoice) throw new Error('Invoice tidak ditemukan');

  let status: 'Unpaid' | 'Partial' | 'Paid' = 'Unpaid';

  if (newPaidAmount >= Number(invoice.total_amount)) {
    status = 'Paid';
  } else if (newPaidAmount > 0) {
    status = 'Partial';
  }

  const updateData: Record<string, unknown> = {
    paid_amount: newPaidAmount,
    status,
  };

  if (status === 'Paid') {
    updateData.paid_at = new Date().toISOString();
  }

  if (payload.payment_proof_url) {
    updateData.payment_proof_url = payload.payment_proof_url;
  }

  const { error } = await supabase
    .from('invoices')
    .update(updateData)
    .eq('id', payload.invoiceId)
    .eq('company_id', auth.activeCompanyId);

  if (error) {
    throw new Error(
      safeActionErrorMessage(
        'updateInvoicePayment',
        error,
        'Gagal mencatat pembayaran invoice.'
      )
    );
  }

  // If fully paid, update shipments payment status to 'Paid'
  if (status === 'Paid') {
    await supabase
      .from('shipments')
      .update({ payment_status: 'Paid' })
      .eq('invoice_id', payload.invoiceId)
      .eq('company_id', auth.activeCompanyId);
  }

  // Auto-post Double-Entry Payment Journal if tenant is in Versi Full Pro
  const paymentDelta = newPaidAmount - Number(invoice.paid_amount || 0);
  if (auth.isProPlan && paymentDelta > 0) {
    try {
      const { map, coaNames } = await getCompanyMappingLookup(auth.activeCompanyId);
      const nameOf = (code: string) => coaNames[code] || `Akun ${code}`;
      await insertIdempotentJournal({
        companyId: auth.activeCompanyId,
        userId: auth.userId,
        entryDate: new Date().toISOString().slice(0, 10),
        sourceType: 'Payment',
        sourceId: null,
        description: `Pembayaran Invoice ${invoice.invoice_number}`,
        lines: [
          {
            account_code: map.invoice_payment_debit,
            account_name: nameOf(map.invoice_payment_debit),
            debit: paymentDelta,
            credit: 0,
          },
          {
            account_code: map.stt_ar_debit,
            account_name: nameOf(map.stt_ar_debit),
            debit: 0,
            credit: paymentDelta,
          },
        ],
      });
    } catch (jErr) {
      console.warn('[updateInvoicePayment.autoJournal]', jErr);
    }
  }

  await logEntityActivity({
    companyId: auth.activeCompanyId,
    entityType: 'invoice',
    entityId: payload.invoiceId,
    previousStatus: invoice.status ? `Pembayaran: ${invoice.status}` : null,
    newStatus: `Pembayaran: ${status}`,
    userId: auth.userId,
    userName: auth.profile?.full_name || auth.email || 'Admin',
    notes: `Terbayar ${formatRupiah(newPaidAmount)} dari ${formatRupiah(Number(invoice.total_amount || 0))}${payload.payment_proof_url ? ' (dengan bukti bayar)' : ''}`,
  });

  revalidatePath(`/invoices/${payload.invoiceId}`);
  revalidatePath('/invoices');
  revalidatePath('/shipments');
}

/* Server Action [PUT]: Memperbarui Invoice yang masih berstatus 'Unpaid' (belum ada pembayaran): menambah/melepas STT, mengubah jatuh tempo, diskon, PPN, & catatan. */
export async function updateInvoice(
  invoiceId: string,
  payload: {
    shipment_ids: string[];
    discount_amount?: number;
    tax_enabled?: boolean;
    tax_rate?: number;
    notes?: string;
    due_date?: string;
  }
) {
  const auth = await requireInvoiceManager();
  const supabase = await createClient();
  const companyId = auth.activeCompanyId;

  const uniqueIds = Array.from(new Set(payload.shipment_ids || [])).filter(Boolean);
  if (uniqueIds.length === 0) {
    throw new Error('Pilih minimal 1 resi STT pada invoice.');
  }

  // 1. Cek invoice & pastikan belum terkunci (masih Unpaid, paid_amount = 0, & tidak dikunci manual)
  const { data: existing, error: invErr } = await supabase
    .from('invoices')
    .select(
      'id, member_id, status, paid_amount, due_date, is_locked, total_amount, discount_amount, tax_enabled, tax_rate, shipments:shipments(id)'
    )
    .eq('id', invoiceId)
    .eq('company_id', companyId)
    .single();

  if (invErr || !existing) {
    throw new Error('Invoice tidak ditemukan pada ekspedisi aktif.');
  }

  if (existing.status !== 'Unpaid' || Number(existing.paid_amount || 0) > 0) {
    throw new Error(
      'Invoice ini terkunci otomatis karena sudah ada pembayaran atau sudah dibatalkan.'
    );
  }
  if (existing.is_locked) {
    throw new Error(
      'Invoice ini sedang dikunci manual. Minta Master Admin untuk membuka kunci terlebih dahulu.'
    );
  }

  // 2. Validasi seluruh STT yang dipilih milik tenant, belum dihapus, dan tidak terikat invoice lain
  const { data: shipments, error: shipmentsError } = await supabase
    .from('shipments')
    .select('id, total_bill, invoice_id, member_id, deleted_at')
    .in('id', uniqueIds)
    .eq('company_id', companyId)
    .is('deleted_at', null);

  if (shipmentsError || !shipments || shipments.length !== uniqueIds.length) {
    throw new Error(
      'Sebagian resi tidak valid, sudah dihapus, atau bukan milik ekspedisi aktif.'
    );
  }

  if (shipments.some((s) => s.invoice_id && s.invoice_id !== invoiceId)) {
    throw new Error('Salah satu resi yang dipilih sudah terikat pada invoice lain.');
  }

  if (shipments.some((s) => s.member_id !== existing.member_id)) {
    throw new Error('Semua resi dalam 1 invoice harus milik member yang sama.');
  }

  const subtotal = shipments.reduce((sum, s) => sum + Number(s.total_bill || 0), 0);
  const { discount, taxRate, taxAmount, total } = computeValidatedInvoiceTotal(
    subtotal,
    payload.discount_amount,
    Boolean(payload.tax_enabled),
    payload.tax_enabled ? payload.tax_rate ?? 1.1 : 0
  );

  // 3. Update header invoice
  const { error: updateErr } = await supabase
    .from('invoices')
    .update({
      due_date: payload.due_date || existing.due_date,
      subtotal_amount: subtotal,
      discount_amount: discount,
      tax_enabled: Boolean(payload.tax_enabled && taxAmount > 0),
      tax_rate: taxRate,
      tax_amount: taxAmount,
      total_amount: total,
      notes: payload.notes?.trim() || null,
    })
    .eq('id', invoiceId)
    .eq('company_id', companyId);

  if (updateErr) {
    throw new Error(
      safeActionErrorMessage(
        'updateInvoice',
        updateErr,
        'Gagal memperbarui invoice.'
      )
    );
  }

  // 4. Lepas STT lama yang tidak lagi dipilih, lalu ikat seluruh STT terpilih
  await supabase
    .from('shipments')
    .update({ invoice_id: null })
    .eq('invoice_id', invoiceId)
    .eq('company_id', companyId);

  await supabase
    .from('shipments')
    .update({ invoice_id: invoiceId })
    .in('id', uniqueIds)
    .eq('company_id', companyId);

  const changes: string[] = [];
  const prevTotal = Number(existing.total_amount || 0);
  if (prevTotal !== total) {
    changes.push(`Total: ${formatRupiah(prevTotal)} → ${formatRupiah(total)}`);
  }
  const prevCount = Array.isArray(existing.shipments) ? existing.shipments.length : 0;
  if (prevCount !== uniqueIds.length) {
    changes.push(`Jumlah STT: ${prevCount} → ${uniqueIds.length}`);
  }
  if (Number(existing.discount_amount || 0) !== discount) {
    changes.push(
      `Diskon: ${formatRupiah(Number(existing.discount_amount || 0))} → ${formatRupiah(discount)}`
    );
  }
  const nextTaxEnabled = Boolean(payload.tax_enabled && taxAmount > 0);
  if (Boolean(existing.tax_enabled) !== nextTaxEnabled || Number(existing.tax_rate || 0) !== taxRate) {
    changes.push(`PPN: ${nextTaxEnabled ? `${taxRate}%` : 'Non-PPN'}`);
  }
  if (payload.due_date && payload.due_date !== existing.due_date) {
    changes.push(`Jatuh Tempo: ${existing.due_date || '-'} → ${payload.due_date}`);
  }

  await logEntityActivity({
    companyId,
    entityType: 'invoice',
    entityId: invoiceId,
    previousStatus: existing.status,
    newStatus: 'Invoice Diedit',
    userId: auth.userId,
    userName: auth.profile?.full_name || auth.email || 'Admin',
    notes: changes.length > 0 ? changes.join(' • ') : 'Detail invoice diperbarui',
  });

  revalidatePath('/invoices');
  revalidatePath(`/invoices/${invoiceId}`);
  revalidatePath('/shipments');
}

/* Server Action [PATCH]: Membatalkan (soft-cancel) Invoice berstatus 'Unpaid' dan otomatis melepas seluruh STT di dalamnya (invoice_id = null) agar bisa ditagihkan kembali. */
export async function cancelInvoice(invoiceId: string) {
  const auth = await requireInvoiceManager();
  const supabase = await createClient();
  const companyId = auth.activeCompanyId;

  const { data: existing, error: invErr } = await supabase
    .from('invoices')
    .select('id, status, paid_amount, is_locked')
    .eq('id', invoiceId)
    .eq('company_id', companyId)
    .single();

  if (invErr || !existing) {
    throw new Error('Invoice tidak ditemukan pada ekspedisi aktif.');
  }

  if (existing.status !== 'Unpaid' || Number(existing.paid_amount || 0) > 0) {
    throw new Error(
      'Hanya invoice berstatus Unpaid (belum ada pembayaran) yang dapat dibatalkan.'
    );
  }
  if (existing.is_locked) {
    throw new Error(
      'Invoice ini sedang dikunci manual. Minta Master Admin untuk membuka kunci terlebih dahulu.'
    );
  }

  // 1. Lepas semua STT dari invoice ini agar kembali tersedia
  await supabase
    .from('shipments')
    .update({ invoice_id: null })
    .eq('invoice_id', invoiceId)
    .eq('company_id', companyId);

  // 2. Tandai status invoice menjadi Cancelled
  const { error: cancelErr } = await supabase
    .from('invoices')
    .update({ status: 'Cancelled' })
    .eq('id', invoiceId)
    .eq('company_id', companyId);

  if (cancelErr) {
    throw new Error(
      safeActionErrorMessage(
        'cancelInvoice',
        cancelErr,
        'Gagal membatalkan invoice.'
      )
    );
  }

  await logEntityActivity({
    companyId,
    entityType: 'invoice',
    entityId: invoiceId,
    previousStatus: existing.status,
    newStatus: 'Invoice Dibatalkan',
    userId: auth.userId,
    userName: auth.profile?.full_name || auth.email || 'Admin',
    notes: 'Invoice dibatalkan dan seluruh STT di dalamnya dilepas kembali',
  });

  revalidatePath('/invoices');
  revalidatePath(`/invoices/${invoiceId}`);
  revalidatePath('/shipments');
}

/* Server Action [PATCH]: Mengunci atau membuka kunci manual pada Invoice Unpaid (Kunci boleh Finance/Direktur/Master Admin; Buka Kunci khusus Direktur & Master Admin). */
export async function toggleInvoiceLock(invoiceId: string, lock: boolean) {
  const auth = await requireInvoiceManager();
  if (!lock && !auth.canManageBrand) {
    throw new Error(
      'Hanya Direktur atau Master Admin yang berwenang membuka kunci Invoice.'
    );
  }

  const supabase = await createClient();
  const companyId = auth.activeCompanyId;

  const { data: existing, error: invErr } = await supabase
    .from('invoices')
    .select('id, status, paid_amount')
    .eq('id', invoiceId)
    .eq('company_id', companyId)
    .single();

  if (invErr || !existing) {
    throw new Error('Invoice tidak ditemukan pada ekspedisi aktif.');
  }

  if (existing.status !== 'Unpaid' || Number(existing.paid_amount || 0) > 0) {
    throw new Error(
      'Invoice yang sudah ada pembayaran atau dibatalkan terkunci permanen dan tidak bisa diubah status kuncinya.'
    );
  }

  const userName = auth.profile?.full_name || auth.email || 'Admin';
  const { error } = await supabase
    .from('invoices')
    .update({
      is_locked: lock,
      locked_at: lock ? new Date().toISOString() : null,
      locked_by_name: lock ? userName : null,
    })
    .eq('id', invoiceId)
    .eq('company_id', companyId);

  if (error) {
    throw new Error(
      safeActionErrorMessage(
        'toggleInvoiceLock',
        error,
        'Gagal memperbarui status kunci invoice. Pastikan migrasi SQL terbaru sudah dijalankan.'
      )
    );
  }

  await logEntityActivity({
    companyId,
    entityType: 'invoice',
    entityId: invoiceId,
    previousStatus: lock ? 'Terbuka' : 'Terkunci',
    newStatus: lock ? 'Invoice Dikunci' : 'Kunci Invoice Dibuka',
    userId: auth.userId,
    userName,
    notes: lock
      ? 'Invoice dikunci manual agar tidak dapat diubah/dibatalkan'
      : 'Kunci manual dibuka kembali oleh Direktur/Master Admin',
  });

  revalidatePath('/invoices');
  revalidatePath(`/invoices/${invoiceId}`);
}

/* Server Action [GET]: Mengambil riwayat aktivitas Invoice untuk modal Riwayat di tabel /invoices. */
export async function getInvoiceActivityLogs(
  invoiceId: string
): Promise<EntityActivityLog[]> {
  const auth = await requireTenantAccess();
  return fetchEntityActivityLogs(auth.activeCompanyId, 'invoice', invoiceId);
}
