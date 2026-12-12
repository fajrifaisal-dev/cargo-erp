import { UserRole } from '@/types/database';

/**
 * Validates and rounds monetary inputs (>= 0, finite).
 */
export function sanitizeNonNegativeAmount(value: unknown, label: string): number {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error(`${label} tidak valid (harus angka >= 0).`);
  }
  return Math.round(num);
}

/**
 * Validates positive-or-zero float dimensions/weights (>= 0, finite).
 */
export function sanitizeNonNegativeFloat(value: unknown, label: string): number {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error(`${label} tidak valid (harus angka >= 0).`);
  }
  return num;
}

/* Memvalidasi diskon (tidak boleh melebihi subtotal) serta menghitung PPN opsional (default 1,1%) dan Total Tagihan Invoice. */
export function computeValidatedInvoiceTotal(
  subtotal: number,
  rawDiscount: unknown,
  taxEnabled = false,
  rawTaxRate: unknown = 0
): { discount: number; dpp: number; taxRate: number; taxAmount: number; total: number } {
  const safeSubtotal = sanitizeNonNegativeAmount(subtotal, 'Subtotal tagihan');
  const discount = sanitizeNonNegativeAmount(rawDiscount, 'Diskon');
  if (discount > safeSubtotal) {
    throw new Error('Diskon tidak boleh melebihi subtotal tagihan.');
  }
  const dpp = Math.max(0, safeSubtotal - discount);
  const parsedRate = taxEnabled
    ? sanitizeNonNegativeFloat(rawTaxRate, 'Tarif PPN (%)')
    : 0;
  if (parsedRate > 100) {
    throw new Error('Tarif PPN (%) tidak boleh melebihi 100%.');
  }
  const taxAmount = taxEnabled ? Math.round((dpp * parsedRate) / 100) : 0;
  return {
    discount,
    dpp,
    taxRate: parsedRate,
    taxAmount,
    total: dpp + taxAmount,
  };
}

/**
 * RBAC: Master Admin, Director, and Finance can create/edit/pay invoices or mark shipments Paid.
 * Marketing has read-only access to invoices.
 */
export function canRoleManageInvoices(role: UserRole | null): boolean {
  return role === 'master_admin' || role === 'director' || role === 'finance';
}

/**
 * RBAC: Master Admin and Director (Admin Brand) can manage their active company's settings,
 * staff users (Finance/Marketing), and unlock manual invoice locks.
 */
export function canRoleManageBrand(role: UserRole | null): boolean {
  return role === 'master_admin' || role === 'director';
}

/**
 * RBAC: Only Master Admin can manage multi-tenant expeditions, Pro plan switches, and global regions.
 */
export function canRoleManageSystem(isMasterAdmin: boolean): boolean {
  return Boolean(isMasterAdmin);
}

/**
 * Prevents cross-tenant cookie tampering by only allowing companies in the user's allowlist.
 */
export function resolveAuthorizedCompany<T extends { id: string }>(
  allowedCompanies: T[],
  requestedCompanyId?: string | null
): T | null {
  if (!allowedCompanies || allowedCompanies.length === 0) {
    return null;
  }
  if (requestedCompanyId) {
    const match = allowedCompanies.find((c) => c.id === requestedCompanyId);
    if (match) return match;
  }
  return allowedCompanies[0];
}
