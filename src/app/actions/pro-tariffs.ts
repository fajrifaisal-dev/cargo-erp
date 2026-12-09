'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireProPlan } from '@/lib/auth';
import { safeActionErrorMessage } from '@/lib/utils';
import {
  CreditLimitCheck,
  evaluateMemberCreditLimit,
} from '@/lib/pro-finance-calc';
import { Tariff } from '@/types/database';

/* Mengambil seluruh daftar Master Tarif rute aktif milik tenant yang sedang aktif (termasuk relasi nama member jika tarif khusus). */
export async function getTariffs(): Promise<Tariff[]> {
  const auth = await requireProPlan();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('tariffs')
    .select('*, member:members(id, name)')
    .eq('company_id', auth.activeCompanyId)
    .order('destination_city', { ascending: true });

  if (error) {
    console.warn('[getTariffs]', error.message);
    return [];
  }
  return (data || []) as unknown as Tariff[];
}

/* Menyimpan tarif rute baru (bisa berupa tarif umum jika member_id null, atau tarif kontrak khusus member) dengan sanitasi angka >= 0. */
export async function createTariff(payload: {
  member_id?: string | null;
  origin_city: string;
  destination_city: string;
  service_type: string;
  transport_via: string;
  rate_per_kg: number;
  rate_per_cbm: number;
  min_charge_kg: number;
  estimated_days?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireProPlan();
  const supabase = await createClient();

  const origin = payload.origin_city.trim();
  const destination = payload.destination_city.trim();
  if (!origin || !destination) {
    return { ok: false, error: 'Kota asal dan kota tujuan wajib diisi.' };
  }

  const { error } = await supabase.from('tariffs').insert({
    company_id: auth.activeCompanyId,
    member_id: payload.member_id || null,
    origin_city: origin,
    destination_city: destination,
    service_type: payload.service_type || 'Port to Door',
    transport_via: payload.transport_via || 'Laut',
    rate_per_kg: Math.max(0, Number(payload.rate_per_kg) || 0),
    rate_per_cbm: Math.max(0, Number(payload.rate_per_cbm) || 0),
    min_charge_kg: Math.max(0, Number(payload.min_charge_kg) || 0),
    estimated_days: payload.estimated_days?.trim() || null,
    is_active: true,
  });

  if (error) {
    return {
      ok: false,
      error: safeActionErrorMessage(
        'createTariff',
        error,
        'Gagal menyimpan tarif rute.'
      ),
    };
  }

  revalidatePath('/pro/tariffs');
  return { ok: true };
}

/* Menghapus data Master Tarif berdasarkan ID dengan proteksi isolasi company_id tenant aktif. */
export async function deleteTariff(id: string): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireProPlan();
  const supabase = await createClient();

  const { error } = await supabase
    .from('tariffs')
    .delete()
    .eq('id', id)
    .eq('company_id', auth.activeCompanyId);

  if (error) {
    return {
      ok: false,
      error: safeActionErrorMessage(
        'deleteTariff',
        error,
        'Gagal menghapus tarif.'
      ),
    };
  }

  revalidatePath('/pro/tariffs');
  return { ok: true };
}

/* Mencari tarif rute terbaik untuk auto-fill STT: memprioritaskan tarif kontrak khusus member terlebih dahulu, lalu fallback ke tarif umum pada rute yang sama. */
export async function lookupTariffForRoute(params: {
  origin_city: string;
  destination_city: string;
  member_id?: string | null;
}): Promise<Tariff | null> {
  const auth = await requireProPlan();
  const supabase = await createClient();

  const { data } = await supabase
    .from('tariffs')
    .select('*, member:members(id, name)')
    .eq('company_id', auth.activeCompanyId)
    .eq('is_active', true)
    .ilike('origin_city', params.origin_city.trim())
    .ilike('destination_city', params.destination_city.trim());

  const rows = (data || []) as unknown as Tariff[];
  if (rows.length === 0) return null;

  if (params.member_id) {
    const memberMatch = rows.find((r) => r.member_id === params.member_id);
    if (memberMatch) return memberMatch;
  }
  return rows.find((r) => !r.member_id) || rows[0];
}

/* Menghitung total tagihan STT Unpaid milik member secara live lalu membandingkannya dengan credit_limit member ditambah nilai tagihan STT baru. */
export async function checkMemberCreditLimit(
  memberId: string,
  newBillAmount: number
): Promise<CreditLimitCheck | null> {
  const auth = await requireProPlan();
  const supabase = await createClient();

  const [{ data: member }, { data: unpaidShipments }] = await Promise.all([
    supabase
      .from('members')
      .select('id, credit_limit')
      .eq('id', memberId)
      .eq('company_id', auth.activeCompanyId)
      .maybeSingle(),
    supabase
      .from('shipments')
      .select('total_bill')
      .eq('company_id', auth.activeCompanyId)
      .eq('member_id', memberId)
      .eq('payment_status', 'Unpaid')
      .is('deleted_at', null),
  ]);

  if (!member) return null;

  const currentUnpaid = (unpaidShipments || []).reduce(
    (sum, s) => sum + Number(s.total_bill || 0),
    0
  );

  return evaluateMemberCreditLimit(
    Number(member.credit_limit || 0),
    currentUnpaid,
    newBillAmount
  );
}
