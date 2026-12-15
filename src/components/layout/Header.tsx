'use client';

import { useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Search,
  Menu,
  Building2,
  ShieldCheck,
  LogOut,
  UserCircle2,
  X,
  Crown,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { Company, PlanTier, UserRole } from '@/types/database';
import {
  setActiveCompany,
  toggleCompanyPlanTier,
} from '@/app/actions/companies';
import { signOutAction } from '@/app/actions/auth';

interface HeaderProps {
  onToggleSidebar: () => void;
  onOpenMobileSidebar: () => void;
  companyName: string;
  activeCompanyId: string;
  companies: Company[];
  userName: string;
  userRole: UserRole | null;
  isMasterAdmin: boolean;
  mfaEnabled: boolean;
  planTier: PlanTier;
}

function formatRoleLabel(role: UserRole | null) {
  if (role === 'master_admin') return 'Master Admin';
  if (role === 'director') return 'Direktur';
  if (role === 'finance') return 'Finance';
  if (role === 'marketing') return 'Marketing';
  return 'Guest';
}

export function Header({
  onToggleSidebar,
  onOpenMobileSidebar,
  companyName,
  activeCompanyId,
  companies,
  userName,
  userRole,
  isMasterAdmin,
  mfaEnabled,
  planTier,
}: HeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [proModalOpen, setProModalOpen] = useState(false);
  const [proError, setProError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (pathname.includes('/print')) {
    return null;
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    setMobileSearchOpen(false);
    if (q) {
      router.push(`/shipments?search=${encodeURIComponent(q)}`);
    } else {
      router.push('/shipments');
    }
  };

  const handleCompanySwitch = (newCompanyId: string) => {
    if (!newCompanyId || newCompanyId === activeCompanyId) return;
    startTransition(async () => {
      await setActiveCompany(newCompanyId);
      router.refresh();
    });
  };

  const handleLogout = () => {
    startTransition(async () => {
      await signOutAction();
    });
  };

  const handleOpenProModal = () => {
    if (!isMasterAdmin || !activeCompanyId) return;
    setProError(null);
    setProModalOpen(true);
  };

  const handleConfirmTogglePro = () => {
    if (!isMasterAdmin || !activeCompanyId) return;
    const nextTier: PlanTier = planTier === 'pro' ? 'standard' : 'pro';
    setProError(null);
    startTransition(async () => {
      const res = await toggleCompanyPlanTier(activeCompanyId, nextTier);
      if (!res.ok) {
        setProError(res.error || 'Gagal mengubah versi paket.');
        return;
      }
      setProModalOpen(false);
      if (nextTier === 'standard' && pathname.startsWith('/pro')) {
        router.push('/');
      }
      router.refresh();
    });
  };

  const getPageTitle = () => {
    if (pathname === '/') return 'Dashboard Operasional';
    if (pathname.startsWith('/shipments/new')) return 'Input STT Baru';
    if (pathname.startsWith('/shipments/returned')) return 'STT Kembali';
    if (pathname.startsWith('/shipments')) return 'Manajemen Resi (STT)';
    if (pathname.startsWith('/manifests/new')) return 'Buat Manifest Muatan';
    if (pathname.startsWith('/manifests')) return 'Daftar Muat Kapal (DM)';
    if (pathname.startsWith('/invoices/new')) return 'Buat Invoice Penagihan';
    if (pathname.startsWith('/invoices')) return 'Faktur & Invoice';
    if (pathname.startsWith('/members')) return 'Master Member & Ekspedisi';
    if (pathname.startsWith('/pro/tariffs')) return 'Pro — Master Tarif & Rute';
    if (pathname.startsWith('/pro/manifest-hpp'))
      return 'Pro — HPP & Live Margin Manifest';
    if (pathname.startsWith('/pro/finance/aging'))
      return 'Pro — Aging Piutang Pelanggan';
    if (pathname.startsWith('/pro/finance/hpp'))
      return 'Pro — Approval HPP & Bukti Potong PPh';
    if (pathname.startsWith('/pro/finance/cashbook'))
      return 'Pro — Kas/Bank & Beban Operasional';
    if (pathname.startsWith('/pro/accounting/coa'))
      return 'Akuntansi — Master COA & Mapping Akun';
    if (pathname.startsWith('/pro/accounting/ledger'))
      return 'Akuntansi — Jurnal Umum & Buku Besar';
    if (pathname.startsWith('/pro/finance/reports'))
      return 'Akuntansi — Laporan Keuangan (L/R, Neraca, Cash Flow)';
    if (pathname.startsWith('/admin/expeditions'))
      return 'Admin — Daftar Ekspedisi';
    if (pathname.startsWith('/admin/users')) return 'Admin — User & Hak Akses';
    if (pathname.startsWith('/admin/regions')) return 'Admin — Master Wilayah';
    if (pathname.startsWith('/cms/blog')) return 'CMS — Blog & Artikel Website';
    if (pathname.startsWith('/settings')) return 'Pengaturan Ekspedisi Aktif';
    if (pathname.startsWith('/account')) return 'Profil & Keamanan (2FA)';
    return companyName || 'Cargo ERP';
  };

  return (
    <header className="no-print bg-white border-b border-slate-200 sticky top-0 z-20">
      <div className="h-14 px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            aria-label="Buka Menu Navigasi"
            className="md:hidden p-1.5 rounded-xl text-slate-600 hover:text-gray-900 hover:bg-slate-100 transition-colors flex-shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label="Ciutkan/Perluas Sidebar"
            className="hidden md:inline-flex p-1.5 rounded-xl text-slate-500 hover:text-gray-900 hover:bg-slate-100 transition-colors flex-shrink-0"
          >
            <Menu className="w-4 h-4" />
          </button>

          <h1 className="text-xs sm:text-sm font-bold text-gray-900 truncate">
            {getPageTitle()}
          </h1>

          {planTier === 'pro' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 text-amber-400 border border-slate-700 text-[10px] font-extrabold tracking-wider uppercase flex-shrink-0">
              <Crown className="w-3 h-3" />
              <span className="hidden sm:inline">VERSI FULL PRO</span>
              <span className="sm:hidden">PRO</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5 flex-shrink-0">
          {/* Master Admin Trigger: Switch Versi Standar <-> Versi Full Pro */}
          {isMasterAdmin && activeCompanyId && (
            <button
              type="button"
              onClick={handleOpenProModal}
              disabled={isPending}
              title={
                planTier === 'pro'
                  ? 'Klik untuk kembali ke Versi Standar'
                  : 'Klik untuk mengaktifkan Versi Full Pro (Khusus Master Admin)'
              }
              className={
                planTier === 'pro'
                  ? 'h-9 px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 border border-slate-700 flex items-center gap-1.5 text-[11px] font-bold transition-colors'
                  : 'h-9 px-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1.5 text-[11px] font-bold transition-colors'
              }
            >
              <Crown className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="hidden lg:inline">
                {planTier === 'pro' ? 'Mode: Full Pro' : 'Aktifkan Versi Pro'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileSearchOpen((prev) => !prev)}
            aria-label="Cari STT"
            className="lg:hidden p-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600"
          >
            {mobileSearchOpen ? (
              <X className="w-3.5 h-3.5" />
            ) : (
              <Search className="w-3.5 h-3.5" />
            )}
          </button>

          <form onSubmit={handleSearch} className="relative hidden lg:block">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari STT / Pengirim / Kota..."
              className="w-52 h-9 pl-8 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-xl text-gray-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-brand transition-all"
            />
          </form>

          <div className="h-5 w-px bg-slate-200 hidden sm:block"></div>

          {/* Tenant Selector */}
          {companies.length > 1 ? (
            <div className="flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-brand hidden sm:block" />
              <select
                value={activeCompanyId}
                onChange={(e) => handleCompanySwitch(e.target.value)}
                disabled={isPending}
                aria-label="Pilih Ekspedisi Aktif"
                className="h-9 max-w-[115px] sm:max-w-[175px] px-2 sm:px-2.5 text-[11px] sm:text-xs font-bold bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-gray-900 focus:outline-none focus:border-brand cursor-pointer truncate"
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 h-9 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl text-gray-800 max-w-[175px] truncate">
              <Building2 className="w-3.5 h-3.5 text-brand flex-shrink-0" />
              <span className="truncate">{companyName}</span>
            </span>
          )}

          {/* User Info & 2FA Status */}
          <Link
            href="/account"
            title="Pengaturan Akun & Google Authenticator"
            className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 h-9 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors"
          >
            <UserCircle2 className="w-4 h-4 text-slate-500 flex-shrink-0" />
            <div className="hidden sm:flex flex-col text-left leading-tight">
              <span className="text-[11px] font-bold text-gray-900 max-w-[110px] truncate">
                {userName || 'User'}
              </span>
              <span className="text-[9px] font-bold text-brand uppercase tracking-wide">
                {formatRoleLabel(userRole)}
              </span>
            </div>
            {mfaEnabled && (
              <ShieldCheck
                className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0"
                aria-label="Google Authenticator Aktif"
              />
            )}
          </Link>

          {isMasterAdmin && (
            <Link
              href="/admin/expeditions"
              title="Kelola Daftar Ekspedisi (Master Admin)"
              className="hidden lg:flex w-9 h-9 rounded-xl bg-brand-soft border border-brand-soft text-brand items-center justify-center text-xs font-bold flex-shrink-0"
            >
              {companyName.slice(0, 2).toUpperCase()}
            </Link>
          )}

          <button
            type="button"
            onClick={handleLogout}
            disabled={isPending}
            title="Keluar"
            className="h-9 px-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 flex items-center gap-1 text-xs font-bold transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Keluar</span>
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Expandable Quick Search */}
      {mobileSearchOpen && (
        <form
          onSubmit={handleSearch}
          className="lg:hidden px-3 pb-3 pt-1 flex items-center gap-2 border-t border-slate-100 bg-slate-50/70"
        >
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari STT / Pengirim / Kota..."
              autoFocus
              className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-slate-200 rounded-xl text-gray-900 placeholder-slate-400 focus:outline-none focus:border-brand"
            />
          </div>
          <button
            type="submit"
            className="px-3.5 h-9 rounded-xl bg-brand text-xs font-bold flex-shrink-0"
          >
            Cari
          </button>
        </form>
      )}

      {/* Custom Modal: Switch Versi Standar <-> Versi Full Pro (Portaled to body to cover Sidebar & Header) */}
      {proModalOpen &&
        isMasterAdmin &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-[1px]"
            onClick={() => !isPending && setProModalOpen(false)}
          >
            <div
              className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-md bg-amber-400/15 border border-amber-400/40 flex items-center justify-center">
                    <Crown className="w-4 h-4 text-amber-400" />
                  </div>
                  <div>
                    <h2 className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                      {planTier === 'pro'
                        ? 'Nonaktifkan Mode Full Pro'
                        : 'Aktifkan Versi Full Pro'}
                    </h2>
                    <p className="text-[11px] text-slate-300 truncate max-w-[260px]">
                      {companyName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setProModalOpen(false)}
                  disabled={isPending}
                  className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs text-slate-700">
                {planTier === 'standard' ? (
                  <>
                    <p className="text-slate-600 leading-relaxed">
                      Mengaktifkan <strong>Versi Full Pro</strong> akan langsung
                      membuka seluruh modul lanjutan berikut untuk{' '}
                      <strong>{companyName}</strong>:
                    </p>
                    <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-2">
                      <div className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0 mt-0.5" />
                        <span>
                          <strong>Operasional STT Pro:</strong> Master Tarif Rute
                          &amp; Cek Limit Piutang Member.
                        </span>
                      </div>
                      <div className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0 mt-0.5" />
                        <span>
                          <strong>Manifest &amp; HPP:</strong> Detail Kontainer/Segel,
                          Rincian HPP &amp; Live Margin Laba Kotor.
                        </span>
                      </div>
                      <div className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0 mt-0.5" />
                        <span>
                          <strong>Finance Pro (AR/AP &amp; Pajak):</strong> Aging
                          Piutang, Approval &amp; Bayar HPP, serta Bukti Potong PPh.
                        </span>
                      </div>
                      <div className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0 mt-0.5" />
                        <span>
                          <strong>Akuntansi Double-Entry GL:</strong> Kas/Bank Beban
                          Kantor, Laba Rugi, Neraca, Arus Kas &amp; Tutup Buku.
                        </span>
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-slate-600 leading-relaxed">
                    Sistem untuk <strong>{companyName}</strong> akan dikembalikan ke{' '}
                    <strong>Versi Standar (Bawaan)</strong>. Seluruh data Pro yang
                    sudah diinput tetap tersimpan aman di database dan dapat dibuka
                    kembali kapan saja oleh Master Admin.
                  </p>
                )}

                {proError && (
                  <div className="p-2.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-medium">
                    {proError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setProModalOpen(false)}
                    disabled={isPending}
                    className="h-8 px-3 rounded-md bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-bold"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmTogglePro}
                    disabled={isPending}
                    className={
                      planTier === 'pro'
                        ? 'h-8 px-4 rounded-md bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5'
                        : 'h-8 px-4 rounded-md bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center gap-1.5'
                    }
                  >
                    {isPending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Crown className="w-3.5 h-3.5" />
                    )}
                    {planTier === 'pro'
                      ? 'Kembali ke Standar'
                      : 'Aktifkan Versi Full Pro'}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </header>
  );
}
