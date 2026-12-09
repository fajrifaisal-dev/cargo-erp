'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireProPlan } from '@/lib/auth';
import { safeActionErrorMessage } from '@/lib/utils';
import { calculateManifestMargin } from '@/lib/pro-finance-calc';
import {
  ManifestCost,
  ManifestCostCategory,
  ManifestShipment,
} from '@/types/database';

export interface ManifestHppRow {
  manifest: ManifestShipment;
  shipmentsCount: number;
  totalRevenue: number;
  totalHpp: number;
  approvedHpp: number;
  paidHpp: number;
  grossProfit: number;
  marginPercent: number;
  costs: ManifestCost[];
}

/* Mengambil seluruh Manifest beserta agregasi Omset STT yang terhubung, rincian biaya HPP (Draft/Approved/Paid), serta proyeksi Laba Kotor & Margin %. */
export async function getManifestHppOverview(): Promise<ManifestHppRow[]> {
  const auth = await requireProPlan();
  const supabase = await createClient();

  const [{ data: manifests }, { data: shipments }, { data: costs }] =
    await Promise.all([
      supabase
        .from('manifest_shipments')
        .select('*')
        .eq('company_id', auth.activeCompanyId)
        .order('departure_date', { ascending: false }),
      supabase
        .from('shipments')
        .select('id, manifest_id, total_bill')
        .eq('company_id', auth.activeCompanyId)
        .not('manifest_id', 'is', null)
        .is('deleted_at', null),
      supabase
        .from('manifest_costs')
        .select('*')
        .eq('company_id', auth.activeCompanyId)
        .order('created_at', { ascending: false }),
    ]);

  const manifestList = (manifests || []) as ManifestShipment[];
  const shipmentList = (shipments || []) as Array<{
    id: string;
    manifest_id: string | null;
    total_bill: number;
  }>;
  const costList = (costs || []) as ManifestCost[];

  return manifestList.map((m) => {
    const linkedShipments = shipmentList.filter((s) => s.manifest_id === m.id);
    const linkedCosts = costList.filter((c) => c.manifest_id === m.id);

    const totalRevenue = linkedShipments.reduce(
      (sum, s) => sum + Number(s.total_bill || 0),
      0
    );
    const detailedHpp = linkedCosts.reduce(
      (sum, c) => sum + Number(c.amount || 0),
      0
    );
    const totalHpp =
      linkedCosts.length > 0 ? detailedHpp : Number(m.vendor_cost || 0);
    const approvedHpp = linkedCosts
      .filter((c) => c.approval_status === 'Approved' || c.approval_status === 'Paid')
      .reduce((sum, c) => sum + Number(c.amount || 0), 0);
    const paidHpp = linkedCosts.reduce(
      (sum, c) => sum + Number(c.paid_amount || 0),
      0
    );

    const margin = calculateManifestMargin(totalRevenue, totalHpp);

    return {
      manifest: m,
      shipmentsCount: linkedShipments.length,
      totalRevenue,
      totalHpp,
      approvedHpp,
      paidHpp,
      grossProfit: margin.grossProfit,
      marginPercent: margin.marginPercent,
      costs: linkedCosts,
    };
  });
}

/* Menambahkan komponen proyeksi biaya HPP Manifest (Freight Kapal, Uang Jalan, TKBM, Vendor) dengan status awal 'Draft' untuk diajukan ke Finance. */
export async function addManifestCost(payload: {
  manifest_id: string;
  cost_category: ManifestCostCategory;
  vendor_name?: string;
  description: string;
  amount: number;
}): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireProPlan();
  const supabase = await createClient();

  const amount = Math.max(0, Number(payload.amount) || 0);
  if (!payload.manifest_id || !payload.description.trim() || amount <= 0) {
    return {
      ok: false,
      error: 'Manifest, deskripsi biaya, dan nominal (> 0) wajib diisi.',
    };
  }

  const { error } = await supabase.from('manifest_costs').insert({
    company_id: auth.activeCompanyId,
    manifest_id: payload.manifest_id,
    cost_category: payload.cost_category,
    vendor_name: payload.vendor_name?.trim() || null,
    description: payload.description.trim(),
    amount,
    paid_amount: 0,
    approval_status: 'Draft',
    created_by: auth.userId,
  });

  if (error) {
    return {
      ok: false,
      error: safeActionErrorMessage(
        'addManifestCost',
        error,
        'Gagal menambah komponen HPP Manifest.'
      ),
    };
  }

  revalidatePath('/pro/manifest-hpp');
  revalidatePath('/pro/finance/hpp');
  return { ok: true };
}

/* Menghapus item biaya HPP Manifest; hanya diizinkan jika status masih 'Draft' (kecuali Master Admin) agar biaya yang sudah terjurnal tidak rusak. */
export async function deleteManifestCost(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireProPlan();
  const supabase = await createClient();

  const { data: existing } = await supabase
    .from('manifest_costs')
    .select('approval_status')
    .eq('id', id)
    .eq('company_id', auth.activeCompanyId)
    .maybeSingle();

  if (existing && existing.approval_status !== 'Draft' && !auth.isMasterAdmin) {
    return {
      ok: false,
      error: 'Biaya HPP yang sudah di-approve/dibayar tidak dapat dihapus.',
    };
  }

  const { error } = await supabase
    .from('manifest_costs')
    .delete()
    .eq('id', id)
    .eq('company_id', auth.activeCompanyId);

  if (error) {
    return {
      ok: false,
      error: safeActionErrorMessage(
        'deleteManifestCost',
        error,
        'Gagal menghapus biaya HPP.'
      ),
    };
  }

  revalidatePath('/pro/manifest-hpp');
  revalidatePath('/pro/finance/hpp');
  return { ok: true };
}

/* Memperbarui metadata operasional keberangkatan Manifest: moda angkutan, nomor kontainer, nomor segel, nama sopir, dan nopol armada. */
export async function updateManifestContainerInfo(payload: {
  manifest_id: string;
  manifest_type: string;
  container_number?: string;
  seal_number?: string;
  driver_name?: string;
  plate_number?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireProPlan();
  const supabase = await createClient();

  const { error } = await supabase
    .from('manifest_shipments')
    .update({
      manifest_type: payload.manifest_type || 'Container',
      container_number: payload.container_number?.trim() || null,
      seal_number: payload.seal_number?.trim() || null,
      driver_name: payload.driver_name?.trim() || null,
      plate_number: payload.plate_number?.trim() || null,
    })
    .eq('id', payload.manifest_id)
    .eq('company_id', auth.activeCompanyId);

  if (error) {
    return {
      ok: false,
      error: safeActionErrorMessage(
        'updateManifestContainerInfo',
        error,
        'Gagal menyimpan detail kontainer/armada.'
      ),
    };
  }

  revalidatePath('/pro/manifest-hpp');
  return { ok: true };
}
