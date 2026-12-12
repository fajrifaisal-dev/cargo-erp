'use server';

import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient, hasAdminKey } from '@/lib/supabase/admin';
import { revalidatePath } from 'next/cache';
import {
  DEFAULT_COMPANY_ID,
  formatSupabaseError,
  safeActionErrorMessage,
} from '@/lib/utils';
import {
  ACTIVE_COMPANY_COOKIE,
  getAuthContext,
  requireAuth,
  requireBrandManager,
  requireMasterAdmin,
} from '@/lib/auth';
import { Company, PlanTier } from '@/types/database';

/* Server Action [GET]: Mengecek kesehatan koneksi database Supabase secara ringan (1 baris dari tabel shipments). */
export async function checkDatabaseStatus(): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase.from('shipments').select('id').limit(1);
  if (error) {
    console.warn('[checkDatabaseStatus]', formatSupabaseError(error));
    return {
      ok: false,
      error: 'Terjadi kendala saat menghubungkan ke layanan data.',
    };
  }
  return { ok: true };
}

/* Server Action [GET]: Mengambil daftar perusahaan ekspedisi yang boleh diakses oleh user yang sedang login. */
export async function getCompanies(): Promise<Company[]> {
  const auth = await getAuthContext();
  if (!auth || auth.needsMfaVerification) {
    return [];
  }
  return auth.allowedCompanies;
}

/* Server Action [GET]: Mengambil detail profil 1 perusahaan ekspedisi berdasarkan ID (divalidasi terhadap allowlist perusahaan user / Master Admin). */
export async function getCompanyById(id: string): Promise<Company | null> {
  const auth = await requireAuth();
  const match = auth.allowedCompanies.find((c) => c.id === id);
  if (!match && !auth.isMasterAdmin) {
    return null;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('companies')
    .select('*')
    .eq('id', id)
    .single();

  if (error) {
    console.warn('Warning fetching company by id:', formatSupabaseError(error));
    return null;
  }
  return data as Company;
}

/* Server Action [GET]: Mengambil pengaturan perusahaan ekspedisi yang sedang aktif di sesi/cookie user saat ini. */
export async function getCompanySettings(): Promise<Company | null> {
  const auth = await getAuthContext();
  if (!auth || auth.needsMfaVerification) {
    return null;
  }
  return auth.activeCompany;
}

/* Server Action [POST]: Mengganti tenant ekspedisi aktif melalui cookie httpOnly (hanya untuk perusahaan yang diizinkan di allowlist user). */
export async function setActiveCompany(companyId: string) {
  const auth = await requireAuth();
  const allowed =
    auth.isMasterAdmin || auth.allowedCompanies.some((c) => c.id === companyId);
  if (!allowed) {
    throw new Error('Anda tidak memiliki akses ke ekspedisi ini.');
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_COMPANY_COOKIE, companyId, {
    path: '/',
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 30, // 30 days
    sameSite: 'lax',
  });
  revalidatePath('/', 'layout');
}

/* Server Action [POST]: Membuat tenant ekspedisi baru di tabel companies (khusus Master Admin) beserta slug & tema warna brand. */
export async function createCompany(payload: {
  name: string;
  slug: string;
  phone?: string;
  address?: string;
  logo_url?: string;
  bank_account?: string;
  brand_color?: string;
  brand_accent?: string;
}) {
  await requireMasterAdmin();
  const supabase = await createClient();

  const cleanSlug = payload.slug
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-|-$/g, '');

  const { data, error } = await supabase
    .from('companies')
    .insert({
      name: payload.name.trim(),
      slug: cleanSlug || `exp-${Date.now().toString().slice(-5)}`,
      phone: payload.phone?.trim() || null,
      address: payload.address?.trim() || null,
      logo_url: payload.logo_url?.trim() || null,
      bank_account: payload.bank_account?.trim() || null,
      brand_color: payload.brand_color || '#4F46E5',
      brand_accent: payload.brand_accent || '#4338CA',
    })
    .select()
    .single();

  if (error) {
    throw new Error(
      safeActionErrorMessage(
        'createCompany',
        error,
        'Gagal menambahkan data ekspedisi.'
      )
    );
  }

  revalidatePath('/admin/expeditions');
  revalidatePath('/', 'layout');
  return data as Company;
}

/* Server Action [PUT]: Memperbarui profil, rekening bank, logo, dan warna brand perusahaan ekspedisi tertentu (khusus Master Admin). */
export async function updateCompanyById(
  id: string,
  payload: Partial<Company>
) {
  await requireMasterAdmin();
  const supabase = await createClient();

  const updateFields: Record<string, unknown> = {
    name: payload.name,
    phone: payload.phone || null,
    address: payload.address || null,
    logo_url: payload.logo_url || null,
    bank_account: payload.bank_account || null,
    brand_color: payload.brand_color || '#4F46E5',
    brand_accent: payload.brand_accent || '#4338CA',
  };

  if (payload.slug) {
    updateFields.slug = payload.slug
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  const { data, error } = await supabase
    .from('companies')
    .update(updateFields)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    throw new Error(
      safeActionErrorMessage(
        'updateCompanyById',
        error,
        'Gagal memperbarui data ekspedisi.'
      )
    );
  }

  revalidatePath('/admin/expeditions');
  revalidatePath('/settings');
  revalidatePath('/', 'layout');
  return data as Company;
}

/* Server Action [PUT]: Memperbarui pengaturan perusahaan ekspedisi yang sedang aktif melalui halaman /settings (Master Admin & Direktur ekspedisi terkait; strict whitelist 7 kolom profil saja tanpa plan_tier). */
export async function updateCompanySettings(payload: Partial<Company>) {
  const auth = await requireBrandManager();
  const targetId = auth.activeCompanyId || DEFAULT_COMPANY_ID;
  const db = hasAdminKey() ? createAdminClient() : await createClient();

  const updateFields: Record<string, unknown> = {
    name: payload.name,
    phone: payload.phone || null,
    address: payload.address || null,
    logo_url: payload.logo_url || null,
    bank_account: payload.bank_account || null,
    brand_color: payload.brand_color || '#4F46E5',
    brand_accent: payload.brand_accent || '#4338CA',
  };

  if (payload.slug && auth.isMasterAdmin) {
    updateFields.slug = payload.slug
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  const { data, error } = await db
    .from('companies')
    .update(updateFields)
    .eq('id', targetId)
    .select()
    .single();

  if (error) {
    throw new Error(
      safeActionErrorMessage(
        'updateCompanySettings',
        error,
        'Gagal memperbarui pengaturan ekspedisi.'
      )
    );
  }

  revalidatePath('/admin/expeditions');
  revalidatePath('/settings');
  revalidatePath('/', 'layout');
  return data as Company;
}

/* Server Action [DELETE]: Menghapus tenant ekspedisi dari tabel companies (khusus Master Admin) dan membersihkan cookie jika tenant tersebut sedang aktif. */
export async function deleteCompany(id: string) {
  const auth = await requireMasterAdmin();
  const supabase = await createClient();
  const activeId = auth.activeCompanyId;

  const { error } = await supabase.from('companies').delete().eq('id', id);

  if (error) {
    throw new Error(
      safeActionErrorMessage(
        'deleteCompany',
        error,
        'Gagal menghapus data ekspedisi.'
      )
    );
  }

  if (activeId === id) {
    const cookieStore = await cookies();
    cookieStore.delete(ACTIVE_COMPANY_COOKIE);
  }

  revalidatePath('/admin/expeditions');
  revalidatePath('/', 'layout');
}

/* Server Action [PATCH]: Sakelar Versi Full Pro (standard <-> pro) khusus Master Admin; saat diaktifkan ke 'pro', otomatis men-seed Master COA 4-Level & 11 Account Mapping via RPC Supabase. */
export async function toggleCompanyPlanTier(
  companyId: string,
  tier: PlanTier
): Promise<{ ok: boolean; plan_tier?: PlanTier; error?: string }> {
  await requireMasterAdmin();
  const supabase = await createClient();

  const updatePayload: Record<string, unknown> = {
    plan_tier: tier,
  };
  if (tier === 'pro') {
    updatePayload.pro_activated_at = new Date().toISOString();
  }

  const { error } = await supabase
    .from('companies')
    .update(updatePayload)
    .eq('id', companyId);

  if (error) {
    return {
      ok: false,
      error: safeActionErrorMessage(
        'toggleCompanyPlanTier',
        error,
        'Gagal mengubah versi paket. Pastikan migrasi SQL Pro sudah dijalankan di Supabase.'
      ),
    };
  }

  if (tier === 'pro') {
    const { error: coaErr } = await supabase.rpc('seed_default_coa', {
      target_company_id: companyId,
    });
    if (coaErr) {
      console.warn('[toggleCompanyPlanTier] seed_default_coa warning:', formatSupabaseError(coaErr));
    }
    const { error: mapErr } = await supabase.rpc('seed_default_account_mappings', {
      target_company_id: companyId,
    });
    if (mapErr) {
      console.warn('[toggleCompanyPlanTier] seed_default_account_mappings warning:', formatSupabaseError(mapErr));
    }
  }

  revalidatePath('/', 'layout');
  revalidatePath('/admin/expeditions');
  revalidatePath('/settings');
  return { ok: true, plan_tier: tier };
}
