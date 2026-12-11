import { createClient } from '@/lib/supabase/server';

/* Helper Audit Log Server: Mencatat riwayat perubahan status STT (siapa user pelaku, status lama -> baru, catatan, dan timestamp) ke tabel shipment_status_logs secara aman tanpa mematahkan transaksi utama jika tabel belum dimigrasi. */
export async function logShipmentStatusChange(params: {
  companyId: string;
  shipmentIds: string[];
  previousStatus?: string | null;
  newStatus: string;
  userId: string;
  userName: string;
  notes?: string | null;
}) {
  if (!params.shipmentIds || params.shipmentIds.length === 0) return;
  try {
    const supabase = await createClient();
    const rows = params.shipmentIds.map((sid) => ({
      company_id: params.companyId,
      shipment_id: sid,
      previous_status: params.previousStatus || null,
      new_status: params.newStatus,
      changed_by: params.userId,
      changed_by_name: params.userName || 'Admin',
      notes: params.notes?.trim() || null,
    }));
    const { error } = await supabase.from('shipment_status_logs').insert(rows);
    if (error) {
      console.warn('[logShipmentStatusChange]', error.message);
    }
  } catch (err) {
    console.warn('[logShipmentStatusChange.catch]', err);
  }
}
