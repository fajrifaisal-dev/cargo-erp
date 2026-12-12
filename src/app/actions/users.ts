'use server';

import { revalidatePath } from 'next/cache';
import { createAdminClient, hasAdminKey } from '@/lib/supabase/admin';
import { requireBrandManager } from '@/lib/auth';
import { safeActionErrorMessage } from '@/lib/utils';
import { Company, CompanyMembership, Profile, TenantRole } from '@/types/database';

export interface UserWithMemberships extends Profile {
  memberships: (CompanyMembership & { company?: Company })[];
}

export async function getUsersManagementData(): Promise<{
  users: UserWithMemberships[];
  companies: Company[];
  adminKeyConfigured: boolean;
  isMasterAdmin: boolean;
}> {
  const actor = await requireBrandManager();
  const adminKeyConfigured = hasAdminKey();

  if (!adminKeyConfigured) {
    return {
      users: [],
      companies: [],
      adminKeyConfigured: false,
      isMasterAdmin: actor.isMasterAdmin,
    };
  }

  const admin = createAdminClient();
  const [{ data: profiles }, { data: memberships }, { data: companies }] =
    await Promise.all([
      admin.from('profiles').select('*').order('created_at', { ascending: true }),
      admin.from('company_memberships').select('*'),
      admin.from('companies').select('*').order('name', { ascending: true }),
    ]);

  const allCompanies = (companies || []) as Company[];
  const companyList = actor.isMasterAdmin
    ? allCompanies
    : allCompanies.filter((c) => c.id === actor.activeCompanyId);
  const companyMap = new Map(allCompanies.map((c) => [c.id, c]));
  const membershipList = (memberships || []) as CompanyMembership[];

  const mappedUsers: UserWithMemberships[] = ((profiles || []) as Profile[]).map((p) => ({
    ...p,
    memberships: membershipList
      .filter((m) => m.user_id === p.id)
      .filter((m) => actor.isMasterAdmin || m.company_id === actor.activeCompanyId)
      .map((m) => ({
        ...m,
        company: companyMap.get(m.company_id),
      })),
  }));

  const users = actor.isMasterAdmin
    ? mappedUsers
    : mappedUsers.filter(
        (u) =>
          !u.is_master_admin &&
          u.memberships.some((m) => m.company_id === actor.activeCompanyId)
      );

  return {
    users,
    companies: companyList,
    adminKeyConfigured: true,
    isMasterAdmin: actor.isMasterAdmin,
  };
}

export async function createUserAccount(payload: {
  username: string;
  email: string;
  fullName: string;
  password: string;
  isMasterAdmin: boolean;
  memberships: { company_id: string; role: TenantRole }[];
}): Promise<void> {
  const actor = await requireBrandManager();

  const targetIsMasterAdmin = actor.isMasterAdmin ? payload.isMasterAdmin : false;
  const scopedMemberships = actor.isMasterAdmin
    ? payload.memberships
    : payload.memberships
        .filter((m) => m.company_id === actor.activeCompanyId)
        .map((m) => ({
          company_id: actor.activeCompanyId,
          role: m.role === 'director' ? ('finance' as TenantRole) : m.role,
        }));

  const cleanUsername = payload.username.trim().toLowerCase();
  const cleanEmail = payload.email.trim().toLowerCase();
  const cleanFullName = payload.fullName.trim();

  if (!/^[a-z0-9._-]{3,32}$/.test(cleanUsername)) {
    throw new Error(
      'Username minimal 3 karakter (huruf kecil, angka, titik, underscore, atau strip).'
    );
  }
  if (!cleanEmail.includes('@')) {
    throw new Error('Format email tidak valid.');
  }
  if (payload.password.length < 8) {
    throw new Error('Password minimal 8 karakter.');
  }
  if (!targetIsMasterAdmin && scopedMemberships.length === 0) {
    throw new Error(
      'User non-Master Admin wajib diberikan minimal 1 tenant ekspedisi dan role.'
    );
  }

  const admin = createAdminClient();
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email: cleanEmail,
    password: payload.password,
    email_confirm: true,
    user_metadata: {
      username: cleanUsername,
      full_name: cleanFullName,
    },
  });

  if (createErr || !created.user) {
    throw new Error(
      safeActionErrorMessage(
        'createUserAccount.auth',
        createErr,
        'Gagal membuat akun user baru.'
      )
    );
  }

  const { error: profileErr } = await admin.from('profiles').insert({
    id: created.user.id,
    username: cleanUsername,
    email: cleanEmail,
    full_name: cleanFullName || cleanUsername,
    is_master_admin: targetIsMasterAdmin,
    is_active: true,
  });

  if (profileErr) {
    await admin.auth.admin.deleteUser(created.user.id);
    throw new Error(
      safeActionErrorMessage(
        'createUserAccount.profile',
        profileErr,
        'Gagal menyimpan profil user.'
      )
    );
  }

  if (!targetIsMasterAdmin && scopedMemberships.length > 0) {
    const rows = scopedMemberships.map((m) => ({
      user_id: created.user.id,
      company_id: m.company_id,
      role: m.role,
    }));
    const { error: memErr } = await admin.from('company_memberships').insert(rows);
    if (memErr) {
      throw new Error(
        safeActionErrorMessage(
          'createUserAccount.memberships',
          memErr,
          'Akun dibuat, namun gagal menyimpan akses tenant.'
        )
      );
    }
  }

  revalidatePath('/admin/users');
}

export async function updateUserAccess(payload: {
  userId: string;
  username: string;
  fullName: string;
  isMasterAdmin: boolean;
  isActive: boolean;
  memberships: { company_id: string; role: TenantRole }[];
}): Promise<void> {
  const actor = await requireBrandManager();

  if (actor.userId === payload.userId && !payload.isActive) {
    throw new Error('Anda tidak dapat menonaktifkan akun sendiri.');
  }
  if (actor.userId === payload.userId && actor.isMasterAdmin && !payload.isMasterAdmin) {
    throw new Error('Anda tidak dapat mencabut role Master Admin sendiri.');
  }

  const cleanUsername = payload.username.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(cleanUsername)) {
    throw new Error('Format username tidak valid.');
  }

  const admin = createAdminClient();

  // Jika pemanggil adalah Direktur (bukan Master Admin), pastikan target bukan Master Admin, bukan Direktur, & berasal dari tenant yang sama
  if (!actor.isMasterAdmin) {
    const [{ data: targetProfile }, { data: targetMem }] = await Promise.all([
      admin.from('profiles').select('is_master_admin').eq('id', payload.userId).single(),
      admin
        .from('company_memberships')
        .select('company_id, role')
        .eq('user_id', payload.userId)
        .eq('company_id', actor.activeCompanyId)
        .maybeSingle(),
    ]);
    if (
      targetProfile?.is_master_admin ||
      !targetMem ||
      targetMem.role === 'director'
    ) {
      throw new Error(
        'Direktur hanya dapat mengelola akun staf Finance dan Marketing di perusahaannya sendiri.'
      );
    }
  }

  const targetIsMasterAdmin = actor.isMasterAdmin ? payload.isMasterAdmin : false;
  const scopedMemberships = actor.isMasterAdmin
    ? payload.memberships
    : payload.memberships
        .filter((m) => m.company_id === actor.activeCompanyId)
        .map((m) => ({
          company_id: actor.activeCompanyId,
          role: m.role === 'director' ? ('finance' as TenantRole) : m.role,
        }));

  if (!targetIsMasterAdmin && scopedMemberships.length === 0) {
    throw new Error('User non-Master Admin wajib memiliki minimal 1 tenant.');
  }

  const { error: updErr } = await admin
    .from('profiles')
    .update({
      username: cleanUsername,
      full_name: payload.fullName.trim() || cleanUsername,
      is_master_admin: targetIsMasterAdmin,
      is_active: payload.isActive,
    })
    .eq('id', payload.userId);

  if (updErr) {
    throw new Error(
      safeActionErrorMessage(
        'updateUserAccess.profile',
        updErr,
        'Gagal memperbarui profil user.'
      )
    );
  }

  let delQuery = admin
    .from('company_memberships')
    .delete()
    .eq('user_id', payload.userId);
  if (!actor.isMasterAdmin) {
    delQuery = delQuery.eq('company_id', actor.activeCompanyId);
  }
  const { error: delErr } = await delQuery;

  if (delErr) {
    throw new Error(
      safeActionErrorMessage(
        'updateUserAccess.clearMemberships',
        delErr,
        'Gagal memperbarui akses tenant user.'
      )
    );
  }

  if (!targetIsMasterAdmin && scopedMemberships.length > 0) {
    const rows = scopedMemberships.map((m) => ({
      user_id: payload.userId,
      company_id: m.company_id,
      role: m.role,
    }));
    const { error: insErr } = await admin.from('company_memberships').insert(rows);
    if (insErr) {
      throw new Error(
        safeActionErrorMessage(
          'updateUserAccess.insertMemberships',
          insErr,
          'Gagal menyimpan akses tenant user.'
        )
      );
    }
  }

  revalidatePath('/admin/users');
}

export async function resetUserPassword(
  userId: string,
  newPassword: string
): Promise<void> {
  const actor = await requireBrandManager();
  if (newPassword.length < 8) {
    throw new Error('Password baru minimal 8 karakter.');
  }

  const admin = createAdminClient();
  if (!actor.isMasterAdmin) {
    const [{ data: targetProfile }, { data: targetMem }] = await Promise.all([
      admin.from('profiles').select('is_master_admin').eq('id', userId).single(),
      admin
        .from('company_memberships')
        .select('company_id, role')
        .eq('user_id', userId)
        .eq('company_id', actor.activeCompanyId)
        .maybeSingle(),
    ]);
    if (
      targetProfile?.is_master_admin ||
      !targetMem ||
      targetMem.role === 'director'
    ) {
      throw new Error(
        'Direktur hanya dapat mereset password staf Finance dan Marketing di perusahaannya sendiri.'
      );
    }
  }

  const { error } = await admin.auth.admin.updateUserById(userId, {
    password: newPassword,
  });

  if (error) {
    throw new Error(
      safeActionErrorMessage(
        'resetUserPassword',
        error,
        'Gagal mereset password user.'
      )
    );
  }
}
