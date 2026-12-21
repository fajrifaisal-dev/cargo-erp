'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import {
  formatDateDDMMYYYY,
  formatSupabaseError,
  getTenantPrefix,
  safeActionErrorMessage,
} from '@/lib/utils';
import { requireTenantAccess } from '@/lib/auth';
import { logShipmentStatusChange } from '@/lib/shipment-audit';
import {
  fetchEntityActivityLogs,
  logEntityActivity,
} from '@/lib/entity-audit';
import { EntityActivityLog, ManifestShipment } from '@/types/database';

interface RawManifestRow extends Omit<ManifestShipment, 'shipments'> {
  shipments?: Array<{
    id: string;
    receipt_number: string;
    destination_city: string;
    goods_description: string;
    chargeable_type?: 'Weight' | 'Volume' | 'Flat' | 'Borongan' | null;
    borongan_koli?: number | null;
    borongan_kg?: number | null;
    total_bill: number;
    deleted_at?: string | null;
    items?: Array<{
      id: string;
      package_type: string;
      actual_kg: number;
      volume_cbm: number;
    }>;
  }>;
}

/* Server Action [GET]: Mengambil daftar Manifest (DM) milik tenant aktif untuk halaman /manifests beserta agregasi total STT, koli, berat aktual, dan CBM (mendukung filter Tong Sampah / soft delete). */
export async function getManifests(options?: {
  search?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  onlyDeleted?: boolean;
}) {
  const auth = await requireTenantAccess();
  const supabase = await createClient();
  const companyId = auth.activeCompanyId;

  const buildQuery = (useDeletedFilter: boolean) => {
    let query = supabase
      .from('manifest_shipments')
      .select(`
        *,
        shipments:shipments(
          id,
          receipt_number,
          destination_city,
          goods_description,
          chargeable_type,
          borongan_koli,
          borongan_kg,
          total_bill,
          deleted_at,
          items:shipment_items(id, package_type, actual_kg, volume_cbm)
        )
      `)
      .eq('company_id', companyId)
      .order('departure_date', { ascending: false });

    if (useDeletedFilter) {
      query = options?.onlyDeleted
        ? query.not('deleted_at', 'is', null)
        : query.is('deleted_at', null);
    }

    if (options?.status && options.status !== 'all') {
      query = query.eq('status', options.status);
    }

    if (options?.dateFrom) {
      query = query.gte('departure_date', options.dateFrom);
    }

    if (options?.dateTo) {
      query = query.lte('departure_date', options.dateTo);
    }

    if (options?.search) {
      const s = options.search;
      query = query.or(
        `manifest_number.ilike.%${s}%,vendor_name.ilike.%${s}%,vessel_name.ilike.%${s}%,destination_city.ilike.%${s}%`
      );
    }

    return query;
  };

  let { data, error } = await buildQuery(true);
  if (error && error.message?.includes('deleted_at')) {
    if (options?.onlyDeleted) {
      return [];
    }
    const fallback = await buildQuery(false);
    data = fallback.data;
    error = fallback.error;
  }

  if (error) {
    console.warn('Warning fetching manifests:', formatSupabaseError(error));
    return [];
  }

  // Calculate summary counts per manifest (excluding soft-deleted STTs)
  return ((data || []) as RawManifestRow[]).map((m) => {
    const shipments = (m.shipments || []).filter((s) => !s.deleted_at);
    let totalPackages = 0;
    let totalWeight = 0;
    let totalCbm = 0;

    shipments.forEach((s) => {
      if (s.chargeable_type === 'Borongan') {
        totalPackages += Number(s.borongan_koli || 0);
        totalWeight += Number(s.borongan_kg || 0);
      } else {
        (s.items || []).forEach((item) => {
          totalPackages += 1;
          totalWeight += Number(item.actual_kg || 0);
          totalCbm += Number(item.volume_cbm || 0);
        });
      }
    });

    return {
      ...m,
      shipments: undefined,
      shipments_count: shipments.length,
      total_packages: totalPackages,
      total_weight: Math.round(totalWeight * 100) / 100,
      total_cbm: Math.round(totalCbm * 1000) / 1000,
    } as ManifestShipment;
  });
}

/* Server Action [GET]: Mengambil detail 1 Manifest beserta seluruh STT, member, dan item koli di dalamnya untuk halaman /manifests/[id] & cetak DM. */
export async function getManifestById(id: string) {
  const auth = await requireTenantAccess();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('manifest_shipments')
    .select(`
      *,
      shipments:shipments(
        *,
        member:members(*),
        items:shipment_items(*)
      )
    `)
    .eq('id', id)
    .eq('company_id', auth.activeCompanyId)
    .single();

  if (error) {
    console.warn('Warning fetching manifest by id:', formatSupabaseError(error));
    return null;
  }

  const activityLogs = await fetchEntityActivityLogs(
    auth.activeCompanyId,
    'manifest',
    id
  );

  const manifestData = data as ManifestShipment;
  return {
    ...manifestData,
    shipments: (manifestData.shipments || []).filter((s) => !s.deleted_at),
    activity_logs: activityLogs,
  };
}

/* Server Action [POST]: Membuat dokumen Manifest (DM) baru ke tabel manifest_shipments dengan status awal 'Transit'; nomor DM otomatis digenerate (DM-PREFIX-0001-DD-MM-YYYY) jika kosong. */
export async function createManifest(payload: {
  manifest_number?: string;
  vendor_name: string;
  vessel_name?: string;
  destination_city: string;
  departure_date: string;
  vendor_cost: number;
  plate_number?: string;
  driver_name?: string;
  helper_name?: string;
}) {
  const auth = await requireTenantAccess();
  const supabase = await createClient();
  const companyId = auth.activeCompanyId;

  let manifestNumber = payload.manifest_number?.trim() || '';
  if (!manifestNumber) {
    const [{ data: company }, { count }] = await Promise.all([
      supabase
        .from('companies')
        .select('name, slug')
        .eq('id', companyId)
        .single(),
      supabase
        .from('manifest_shipments')
        .select('id', { count: 'exact', head: true })
        .eq('company_id', companyId),
    ]);

    const prefix = getTenantPrefix({
      slug: company?.slug,
      name: company?.name,
    });
    const dateSuffix = formatDateDDMMYYYY(
      payload.departure_date || new Date().toISOString().slice(0, 10)
    );
    const nextSeq = String((count || 0) + 1).padStart(4, '0');
    manifestNumber = `DM-${prefix}-${nextSeq}-${dateSuffix}`;
  }

  const vendorCost = Math.max(0, Math.round(Number(payload.vendor_cost || 0)));

  const basePayload = {
    company_id: companyId,
    manifest_number: manifestNumber,
    vendor_name: payload.vendor_name,
    vessel_name: payload.vessel_name || null,
    destination_city: payload.destination_city,
    departure_date: payload.departure_date,
    vendor_cost: Number.isFinite(vendorCost) ? vendorCost : 0,
    status: 'Transit' as const,
  };

  const fullPayload = {
    ...basePayload,
    plate_number: payload.plate_number?.trim() || null,
    driver_name: payload.driver_name?.trim() || null,
    helper_name: payload.helper_name?.trim() || null,
  };

  let { data, error } = await supabase
    .from('manifest_shipments')
    .insert(fullPayload)
    .select()
    .single();

  if (
    error &&
    /column.*(helper_name|plate_number|driver_name)/i.test(error.message || '')
  ) {
    const retry = await supabase
      .from('manifest_shipments')
      .insert(basePayload)
      .select()
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    throw new Error(
      safeActionErrorMessage(
        'createManifest',
        error,
        'Gagal membuat manifest muatan baru.'
      )
    );
  }

  const crewInfo = [
    payload.plate_number?.trim() ? `Nopol ${payload.plate_number.trim()}` : null,
    payload.driver_name?.trim() ? `Supir ${payload.driver_name.trim()}` : null,
    payload.helper_name?.trim() ? `Kenek ${payload.helper_name.trim()}` : null,
  ]
    .filter(Boolean)
    .join(' • ');

  await logEntityActivity({
    companyId,
    entityType: 'manifest',
    entityId: (data as ManifestShipment).id,
    newStatus: 'Manifest Dibuat',
    userId: auth.userId,
    userName: auth.profile?.full_name || auth.email || 'Admin',
    notes: `${payload.vendor_name}${payload.vessel_name ? ` (${payload.vessel_name})` : ''} • Tujuan ${payload.destination_city}${crewInfo ? ` • ${crewInfo}` : ''}`,
  });

  revalidatePath('/manifests');
  return data as ManifestShipment;
}

/* Server Action [PATCH]: Mengedit informasi header Manifest (DM) yang sudah dibuat (No. DM, Pelayaran, Kapal, Tujuan, ETD, Biaya Freight, Nopol, Supir, Kenek). */
export async function updateManifest(
  manifestId: string,
  payload: {
    manifest_number?: string;
    vendor_name: string;
    vessel_name?: string;
    destination_city: string;
    departure_date: string;
    vendor_cost: number;
    plate_number?: string;
    driver_name?: string;
    helper_name?: string;
  }
) {
  const auth = await requireTenantAccess();
  const supabase = await createClient();
  const companyId = auth.activeCompanyId;

  const vendorCost = Math.max(0, Math.round(Number(payload.vendor_cost || 0)));

  const basePatch: Record<string, string | number | null> = {
    vendor_name: payload.vendor_name.trim(),
    vessel_name: payload.vessel_name?.trim() || null,
    destination_city: payload.destination_city.trim(),
    departure_date: payload.departure_date,
    vendor_cost: Number.isFinite(vendorCost) ? vendorCost : 0,
  };

  if (payload.manifest_number?.trim()) {
    basePatch.manifest_number = payload.manifest_number.trim();
  }

  const fullPatch = {
    ...basePatch,
    plate_number: payload.plate_number?.trim() || null,
    driver_name: payload.driver_name?.trim() || null,
    helper_name: payload.helper_name?.trim() || null,
  };

  let { data, error } = await supabase
    .from('manifest_shipments')
    .update(fullPatch)
    .eq('id', manifestId)
    .eq('company_id', companyId)
    .select()
    .single();

  if (
    error &&
    /column.*(helper_name|plate_number|driver_name)/i.test(error.message || '')
  ) {
    const retry = await supabase
      .from('manifest_shipments')
      .update(basePatch)
      .eq('id', manifestId)
      .eq('company_id', companyId)
      .select()
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    throw new Error(
      safeActionErrorMessage(
        'updateManifest',
        error,
        'Gagal memperbarui data manifest.'
      )
    );
  }

  const crewInfo = [
    payload.plate_number?.trim() ? `Nopol ${payload.plate_number.trim()}` : null,
    payload.driver_name?.trim() ? `Supir ${payload.driver_name.trim()}` : null,
    payload.helper_name?.trim() ? `Kenek ${payload.helper_name.trim()}` : null,
  ]
    .filter(Boolean)
    .join(' • ');

  await logEntityActivity({
    companyId,
    entityType: 'manifest',
    entityId: manifestId,
    newStatus: 'Manifest Diedit',
    userId: auth.userId,
    userName: auth.profile?.full_name || auth.email || 'Admin',
    notes: `${payload.vendor_name.trim()}${payload.vessel_name?.trim() ? ` (${payload.vessel_name.trim()})` : ''} • Tujuan ${payload.destination_city.trim()}${crewInfo ? ` • ${crewInfo}` : ''}`,
  });

  revalidatePath('/manifests');
  revalidatePath(`/manifests/${manifestId}`);
  revalidatePath(`/manifests/${manifestId}/print`);
  return data as ManifestShipment;
}

/* Server Action [PATCH]: Memasukkan banyak STT terpilih ke dalam 1 Manifest (AssignShipmentsModal), sekaligus menyimpan Jenis Barang & Keterangan khusus DM tanpa mengubah data asli STT. */
export async function assignShipmentsToManifest(
  manifestId: string,
  shipmentIds: string[],
  overrides?: Record<
    string,
    {
      dm_goods_description?: string;
      dm_notes?: string;
    }
  >
) {
  const auth = await requireTenantAccess();
  const supabase = await createClient();

  const { error } = await supabase
    .from('shipments')
    .update({
      manifest_id: manifestId,
      shipment_status: 'Muat Kapal',
    })
    .in('id', shipmentIds)
    .eq('company_id', auth.activeCompanyId);

  if (error) {
    throw new Error(
      safeActionErrorMessage(
        'assignShipmentsToManifest',
        error,
        'Gagal menambahkan STT ke manifest.'
      )
    );
  }

  // Simpan Jenis Barang & Keterangan khusus DM (mis. DOOR / Diambil di Cabang) tanpa menimpa data asli STT
  if (overrides && Object.keys(overrides).length > 0) {
    for (const id of shipmentIds) {
      const ov = overrides[id];
      if (!ov) continue;
      const patch: Record<string, string | null> = {};
      if (typeof ov.dm_goods_description === 'string') {
        patch.dm_goods_description = ov.dm_goods_description.trim() || null;
      }
      if (typeof ov.dm_notes === 'string') {
        patch.dm_notes = ov.dm_notes.trim() || null;
      }
      if (Object.keys(patch).length > 0) {
        const { error: patchErr } = await supabase
          .from('shipments')
          .update(patch)
          .eq('id', id)
          .eq('company_id', auth.activeCompanyId);
        if (patchErr) {
          console.warn('[assignShipmentsToManifest.dmFields]', formatSupabaseError(patchErr));
        }
      }
    }
  }

  const { data: assignedRows } = await supabase
    .from('shipments')
    .select('receipt_number')
    .in('id', shipmentIds)
    .eq('company_id', auth.activeCompanyId);

  const actorName = auth.profile?.full_name || auth.email || 'Admin';
  await logShipmentStatusChange({
    companyId: auth.activeCompanyId,
    shipmentIds,
    previousStatus: 'Pending',
    newStatus: 'Muat Kapal',
    userId: auth.userId,
    userName: actorName,
    notes: 'Dimasukkan ke Daftar Muat (Manifest)',
  });

  const receiptList = (assignedRows || []).map((r) => r.receipt_number).filter(Boolean);
  const previewReceipts =
    receiptList.length > 5
      ? `${receiptList.slice(0, 5).join(', ')} (+${receiptList.length - 5} lainnya)`
      : receiptList.join(', ');

  await logEntityActivity({
    companyId: auth.activeCompanyId,
    entityType: 'manifest',
    entityId: manifestId,
    newStatus: 'STT Dimuat',
    userId: auth.userId,
    userName: actorName,
    notes: `+${shipmentIds.length} STT dimuat${previewReceipts ? `: ${previewReceipts}` : ''}`,
  });

  revalidatePath('/manifests');
  revalidatePath(`/manifests/${manifestId}`);
  revalidatePath('/shipments');
}

/* Server Action [PATCH]: Mengeluarkan 1 STT dari Manifest (manifest_id = null) dan mengembalikan status STT ke 'Pending'. */
export async function removeShipmentFromManifest(
  shipmentId: string,
  manifestId: string
) {
  const auth = await requireTenantAccess();
  const supabase = await createClient();

  const { data: removedRow } = await supabase
    .from('shipments')
    .select('receipt_number')
    .eq('id', shipmentId)
    .eq('company_id', auth.activeCompanyId)
    .maybeSingle();

  const { error } = await supabase
    .from('shipments')
    .update({
      manifest_id: null,
      shipment_status: 'Pending',
    })
    .eq('id', shipmentId)
    .eq('company_id', auth.activeCompanyId);

  if (error) {
    throw new Error(
      safeActionErrorMessage(
        'removeShipmentFromManifest',
        error,
        'Gagal mengeluarkan STT dari manifest.'
      )
    );
  }

  const actorName = auth.profile?.full_name || auth.email || 'Admin';
  await logShipmentStatusChange({
    companyId: auth.activeCompanyId,
    shipmentIds: [shipmentId],
    previousStatus: 'Muat Kapal',
    newStatus: 'Pending',
    userId: auth.userId,
    userName: actorName,
    notes: 'Dikeluarkan dari Manifest',
  });

  await logEntityActivity({
    companyId: auth.activeCompanyId,
    entityType: 'manifest',
    entityId: manifestId,
    newStatus: 'STT Dicabut',
    userId: auth.userId,
    userName: actorName,
    notes: `STT ${removedRow?.receipt_number || shipmentId} dikeluarkan dari daftar muat`,
  });

  revalidatePath(`/manifests/${manifestId}`);
  revalidatePath('/manifests');
  revalidatePath('/shipments');
}

/* Server Action [PATCH]: Memperbarui status Manifest (Transit/Arrived/Completed); jika 'Arrived', semua STT di dalamnya otomatis berubah ke 'Tiba Pelabuhan'. */
export async function updateManifestStatus(
  manifestId: string,
  status: 'Transit' | 'Arrived' | 'Completed'
) {
  const auth = await requireTenantAccess();
  const supabase = await createClient();

  const { data: prevManifest } = await supabase
    .from('manifest_shipments')
    .select('status')
    .eq('id', manifestId)
    .eq('company_id', auth.activeCompanyId)
    .maybeSingle();

  const { error } = await supabase
    .from('manifest_shipments')
    .update({ status })
    .eq('id', manifestId)
    .eq('company_id', auth.activeCompanyId);

  if (error) {
    throw new Error(
      safeActionErrorMessage(
        'updateManifestStatus',
        error,
        'Gagal memperbarui status manifest.'
      )
    );
  }

  const actorName = auth.profile?.full_name || auth.email || 'Admin';
  let affectedCount = 0;

  // If status is Arrived or Completed, optionally update assigned shipments status
  if (status === 'Arrived') {
    const { data: affected } = await supabase
      .from('shipments')
      .select('id')
      .eq('manifest_id', manifestId)
      .eq('company_id', auth.activeCompanyId);

    await supabase
      .from('shipments')
      .update({ shipment_status: 'Tiba Pelabuhan' })
      .eq('manifest_id', manifestId)
      .eq('company_id', auth.activeCompanyId);

    const affectedIds = (affected || []).map((s) => s.id);
    affectedCount = affectedIds.length;
    if (affectedIds.length > 0) {
      await logShipmentStatusChange({
        companyId: auth.activeCompanyId,
        shipmentIds: affectedIds,
        previousStatus: 'Muat Kapal',
        newStatus: 'Tiba Pelabuhan',
        userId: auth.userId,
        userName: actorName,
        notes: 'Manifest tiba di pelabuhan tujuan',
      });
    }
  }

  await logEntityActivity({
    companyId: auth.activeCompanyId,
    entityType: 'manifest',
    entityId: manifestId,
    previousStatus: prevManifest?.status || null,
    newStatus: status,
    userId: auth.userId,
    userName: actorName,
    notes:
      status === 'Arrived' && affectedCount > 0
        ? `Status diubah ke Tiba • ${affectedCount} STT otomatis diupdate ke Tiba Pelabuhan`
        : `Status manifest diubah menjadi ${status}`,
  });

  revalidatePath('/manifests');
  revalidatePath(`/manifests/${manifestId}`);
  revalidatePath('/shipments');
}

/* Server Action [GET]: Mengambil riwayat aktivitas Manifest untuk modal Riwayat di tabel /manifests. */
export async function getManifestActivityLogs(
  manifestId: string
): Promise<EntityActivityLog[]> {
  const auth = await requireTenantAccess();
  return fetchEntityActivityLogs(auth.activeCompanyId, 'manifest', manifestId);
}

/* Server Action [DELETE - Soft]: Memindahkan Daftar Muat (DM) ke Tong Sampah (mengisi deleted_at) dan otomatis melepas seluruh STT di dalamnya kembali ke status 'Pending' agar tidak tersangkut. */
export async function softDeleteManifest(manifestId: string) {
  const auth = await requireTenantAccess();
  const supabase = await createClient();
  const companyId = auth.activeCompanyId;
  const actorName = auth.profile?.full_name || auth.email || 'Admin';

  // 1. Lepas semua STT yang terikat di DM ini supaya bisa dipakai lagi / tidak nyangkut
  const { data: attached } = await supabase
    .from('shipments')
    .select('id, shipment_status')
    .eq('manifest_id', manifestId)
    .eq('company_id', companyId);

  const attachedIds = (attached || []).map((s) => s.id);
  if (attachedIds.length > 0) {
    await supabase
      .from('shipments')
      .update({ manifest_id: null, shipment_status: 'Pending' })
      .in('id', attachedIds)
      .eq('company_id', companyId);

    await logShipmentStatusChange({
      companyId,
      shipmentIds: attachedIds,
      previousStatus: 'Muat Kapal',
      newStatus: 'Pending',
      userId: auth.userId,
      userName: actorName,
      notes: 'Otomatis dilepas karena Daftar Muat (DM) dihapus ke Tong Sampah',
    });
  }

  // 2. Soft-delete DM
  const { error } = await supabase
    .from('manifest_shipments')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', manifestId)
    .eq('company_id', companyId);

  if (error) {
    throw new Error(
      safeActionErrorMessage(
        'softDeleteManifest',
        error,
        'Gagal memindahkan Daftar Muat ke Tong Sampah. Pastikan migrasi soft-delete DM sudah dijalankan.'
      )
    );
  }

  await logEntityActivity({
    companyId,
    entityType: 'manifest',
    entityId: manifestId,
    newStatus: 'Dihapus (Tong Sampah)',
    userId: auth.userId,
    userName: actorName,
    notes:
      attachedIds.length > 0
        ? `DM dipindahkan ke Tong Sampah • ${attachedIds.length} STT dilepas kembali ke Pending`
        : 'DM dipindahkan ke Tong Sampah',
  });

  revalidatePath('/manifests');
  revalidatePath(`/manifests/${manifestId}`);
  revalidatePath('/shipments');
}

/* Server Action [PATCH]: Memulihkan Daftar Muat (DM) dari Tong Sampah (mengosongkan deleted_at). */
export async function restoreManifest(manifestId: string) {
  const auth = await requireTenantAccess();
  const supabase = await createClient();
  const companyId = auth.activeCompanyId;
  const actorName = auth.profile?.full_name || auth.email || 'Admin';

  const { error } = await supabase
    .from('manifest_shipments')
    .update({ deleted_at: null })
    .eq('id', manifestId)
    .eq('company_id', companyId);

  if (error) {
    throw new Error(
      safeActionErrorMessage(
        'restoreManifest',
        error,
        'Gagal memulihkan Daftar Muat dari Tong Sampah.'
      )
    );
  }

  await logEntityActivity({
    companyId,
    entityType: 'manifest',
    entityId: manifestId,
    previousStatus: 'Dihapus (Tong Sampah)',
    newStatus: 'Dipulihkan',
    userId: auth.userId,
    userName: actorName,
    notes: 'DM dipulihkan dari Tong Sampah',
  });

  revalidatePath('/manifests');
  revalidatePath(`/manifests/${manifestId}`);
}

/* Server Action [DELETE - Hard]: Menghapus permanen Daftar Muat (DM) dari database (khusus di Tong Sampah). */
export async function deleteManifestPermanently(manifestId: string) {
  const auth = await requireTenantAccess();
  const supabase = await createClient();
  const companyId = auth.activeCompanyId;

  // Pastikan tidak ada STT yang masih menunjuk manifest_id ini
  await supabase
    .from('shipments')
    .update({ manifest_id: null, shipment_status: 'Pending' })
    .eq('manifest_id', manifestId)
    .eq('company_id', companyId);

  const { error } = await supabase
    .from('manifest_shipments')
    .delete()
    .eq('id', manifestId)
    .eq('company_id', companyId);

  if (error) {
    throw new Error(
      safeActionErrorMessage(
        'deleteManifestPermanently',
        error,
        'Gagal menghapus permanen Daftar Muat.'
      )
    );
  }

  revalidatePath('/manifests');
  revalidatePath('/shipments');
}
