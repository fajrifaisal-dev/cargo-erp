import { createClient } from '@/lib/supabase/server';
import { EntityActivityLog } from '@/types/database';

/* Helper Audit Log Server: Mencatat riwayat aktivitas Manifest & Invoice (pelaku, status lama -> baru, catatan, timestamp) ke tabel entity_activity_logs serta menyentuh updated_at/updated_by_name secara graceful. */
export async function logEntityActivity(params: {
  companyId: string;
  entityType: 'manifest' | 'invoice';
  entityId: string;
  previousStatus?: string | null;
  newStatus: string;
  userId: string;
  userName: string;
  notes?: string | null;
}) {
  if (!params.entityId) return;
  const actorName = params.userName || 'Admin';
  const nowIso = new Date().toISOString();

  try {
    const supabase = await createClient();

    // 1. Insert ke entity_activity_logs
    const { error: logErr } = await supabase.from('entity_activity_logs').insert({
      company_id: params.companyId,
      entity_type: params.entityType,
      entity_id: params.entityId,
      previous_status: params.previousStatus || null,
      new_status: params.newStatus,
      changed_by: params.userId,
      changed_by_name: actorName,
      notes: params.notes?.trim() || null,
    });
    if (logErr) {
      console.warn('[logEntityActivity.insert]', logErr.message);
    }

    // 2. Perbarui metadata updated_at & updated_by_name pada tabel induk (graceful jika kolom belum dimigrasi)
    const targetTable =
      params.entityType === 'manifest' ? 'manifest_shipments' : 'invoices';
    const { error: touchErr } = await supabase
      .from(targetTable)
      .update({
        updated_at: nowIso,
        updated_by_name: actorName,
      })
      .eq('id', params.entityId)
      .eq('company_id', params.companyId);

    if (touchErr) {
      console.warn('[logEntityActivity.touch]', touchErr.message);
    }
  } catch (err) {
    console.warn('[logEntityActivity.catch]', err);
  }
}

/* Helper Server [GET]: Mengambil riwayat aktivitas Manifest atau Invoice terbaru untuk tampilan Detail & Modal Riwayat. */
export async function fetchEntityActivityLogs(
  companyId: string,
  entityType: 'manifest' | 'invoice',
  entityId: string
): Promise<EntityActivityLog[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('entity_activity_logs')
      .select('*')
      .eq('company_id', companyId)
      .eq('entity_type', entityType)
      .eq('entity_id', entityId)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('[fetchEntityActivityLogs]', error.message);
      return [];
    }
    return (data || []) as EntityActivityLog[];
  } catch (err) {
    console.warn('[fetchEntityActivityLogs.catch]', err);
    return [];
  }
}
