import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import {
  canRoleManageBrand,
  canRoleManageInvoices,
  canRoleManageSystem,
  resolveAuthorizedCompany,
} from '@/lib/security-rules';
import {
  Company,
  CompanyMembership,
  PlanTier,
  Profile,
  TenantRole,
  UserRole,
} from '@/types/database';

export const ACTIVE_COMPANY_COOKIE = 'gema_active_company_id';

export interface AuthContext {
  userId: string;
  email: string;
  profile: Profile | null;
  isMasterAdmin: boolean;
  memberships: CompanyMembership[];
  allowedCompanies: Company[];
  activeCompanyId: string;
  activeCompany: Company | null;
  activePlanTier: PlanTier;
  isProPlan: boolean;
  activeRole: UserRole | null;
  needsMfaVerification: boolean;
  mfaEnabled: boolean;
  canManageSystem: boolean;
  canManageBrand: boolean;
  canManageInvoices: boolean;
  canViewInvoices: boolean;
  canManagePaymentStatus: boolean;
}

/* Helper Auth Server: Memuat sesi user Supabase, status 2FA (MFA), daftar tenant yang diizinkan, tenant aktif dari cookie, tier paket (standard/pro), dan flag izin RBAC. */
export async function getAuthContext(): Promise<AuthContext | null> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return null;
  }

  const [{ data: aal }, { data: factors }] = await Promise.all([
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.auth.mfa.listFactors(),
  ]);

  const verifiedTotp = (factors?.totp || []).filter(
    (f) => f.status === 'verified'
  );
  const mfaEnabled = verifiedTotp.length > 0;
  const needsMfaVerification =
    aal?.currentLevel === 'aal1' && aal?.nextLevel === 'aal2';

  const [{ data: profileData }, { data: membershipData }, { data: companiesData }] =
    await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase
        .from('company_memberships')
        .select('*')
        .eq('user_id', user.id),
      supabase.from('companies').select('*').order('created_at', { ascending: true }),
    ]);

  const profile = (profileData as Profile | null) || null;
  const isMasterAdmin = Boolean(profile?.is_master_admin && profile?.is_active !== false);
  const memberships = (membershipData || []) as CompanyMembership[];
  const allCompanies = (companiesData || []) as Company[];

  const allowedCompanyIds = new Set(memberships.map((m) => m.company_id));
  const allowedCompanies = isMasterAdmin
    ? allCompanies
    : allCompanies.filter((c) => allowedCompanyIds.has(c.id));

  const cookieStore = await cookies();
  const requestedCompanyId = cookieStore.get(ACTIVE_COMPANY_COOKIE)?.value;

  const activeCompany = resolveAuthorizedCompany(
    allowedCompanies,
    requestedCompanyId
  );
  const activeCompanyId = activeCompany?.id || '';

  let activeRole: UserRole | null = null;
  if (isMasterAdmin) {
    activeRole = 'master_admin';
  } else if (activeCompanyId) {
    const match = memberships.find((m) => m.company_id === activeCompanyId);
    activeRole = (match?.role as TenantRole) || null;
  }

  const canManageInvoices = canRoleManageInvoices(activeRole);
  const canManageBrand = canRoleManageBrand(activeRole);
  const activePlanTier: PlanTier =
    activeCompany?.plan_tier === 'pro' ? 'pro' : 'standard';

  return {
    userId: user.id,
    email: user.email || profile?.email || '',
    profile,
    isMasterAdmin,
    memberships,
    allowedCompanies,
    activeCompanyId,
    activeCompany,
    activePlanTier,
    isProPlan: activePlanTier === 'pro',
    activeRole,
    needsMfaVerification,
    mfaEnabled,
    canManageSystem: canRoleManageSystem(isMasterAdmin),
    canManageBrand,
    canManageInvoices,
    canViewInvoices: Boolean(activeRole),
    canManagePaymentStatus: canManageInvoices,
  };
}

/* Guard Auth: Memastikan pemanggil sudah login, lolos verifikasi 2FA (jika aktif), dan akun tidak dinonaktifkan Master Admin. */
export async function requireAuth(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) {
    throw new Error('Anda harus login untuk melakukan aksi ini.');
  }
  if (ctx.needsMfaVerification) {
    throw new Error('Selesaikan verifikasi Google Authenticator terlebih dahulu.');
  }
  if (ctx.profile && !ctx.profile.is_active) {
    throw new Error('Akun Anda sedang dinonaktifkan oleh Master Admin.');
  }
  return ctx;
}

/* Guard Master Admin: Menolak request jika pemanggil bukan Master Admin (dipakai untuk manajemen ekspedisi multi-tenant, wilayah global, dan sakelar Versi Pro). */
export async function requireMasterAdmin(): Promise<AuthContext> {
  const ctx = await requireAuth();
  if (!ctx.isMasterAdmin) {
    throw new Error('Akses ditolak: fitur ini khusus Master Admin.');
  }
  return ctx;
}

/* Guard Admin Brand (Master Admin atau Direktur): Mengizinkan pengelolaan pengaturan ekspedisi aktif, user staf di tenant aktif, dan buka kunci invoice. */
export async function requireBrandManager(): Promise<AuthContext> {
  const ctx = await requireAuth();
  if (!ctx.activeCompanyId || !ctx.canManageBrand) {
    throw new Error(
      'Akses ditolak: fitur ini khusus Direktur atau Master Admin.'
    );
  }
  return ctx;
}

/* Guard Finance/Invoice: Memastikan pemanggil memiliki akses tenant aktif dan ber-role Finance atau Master Admin (Marketing ditolak untuk ubah/bayar Invoice). */
export async function requireInvoiceManager(): Promise<AuthContext> {
  const ctx = await requireAuth();
  if (!ctx.activeCompanyId || !ctx.activeRole) {
    throw new Error('Anda tidak memiliki akses ke tenant ekspedisi aktif.');
  }
  if (!ctx.canManageInvoices) {
    throw new Error(
      'Akses ditolak: Role Marketing hanya dapat melihat Invoice dan tidak dapat membuat/mengubah/membayar Invoice.'
    );
  }
  return ctx;
}

/* Guard Tenant: Memastikan pemanggil memiliki akses ke perusahaan ekspedisi aktif (Master Admin, Finance, atau Marketing). */
export async function requireTenantAccess(): Promise<AuthContext> {
  const ctx = await requireAuth();
  if (!ctx.activeCompanyId || !ctx.activeRole) {
    throw new Error(
      'Anda belum memiliki akses ke tenant ekspedisi mana pun. Hubungi Master Admin.'
    );
  }
  return ctx;
}

/* Guard Versi Full Pro: Memastikan tenant aktif telah diaktifkan ke paket 'pro' oleh Master Admin sebelum mengakses fitur Pro. */
export async function requireProPlan(): Promise<AuthContext> {
  const ctx = await requireTenantAccess();
  if (!ctx.isProPlan) {
    throw new Error(
      'Fitur ini hanya tersedia pada Versi Full Pro. Hubungi Master Admin untuk aktivasi.'
    );
  }
  return ctx;
}

/* Guard Finance Pro: Memastikan tenant berada di Versi Full Pro sekaligus pemanggil ber-role Finance atau Master Admin untuk aksi approval, kas/bank, dan jurnal GL. */
export async function requireProFinanceManager(): Promise<AuthContext> {
  const ctx = await requireProPlan();
  if (!ctx.canManageInvoices) {
    throw new Error(
      'Akses ditolak: fitur Keuangan Pro ini khusus untuk Role Finance atau Master Admin.'
    );
  }
  return ctx;
}
