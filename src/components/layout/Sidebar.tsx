'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  LayoutDashboard,
  FileText,
  Ship,
  Receipt,
  Users,
  Settings,
  Plus,
  Anchor,
  Building2,
  PanelLeftClose,
  PanelLeftOpen,
  UserCog,
  MapPin,
  ShieldCheck,
  X,
  Crown,
  Tag,
  TrendingUp,
  Clock,
  Wallet,
  BookOpen,
  CheckSquare,
  ListTree,
  FileSpreadsheet,
  ChevronDown,
  ChevronRight,
  Scale,
  BarChart3,
  ArrowLeftRight,
  ClipboardCheck,
  Newspaper,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { PlanTier, UserRole } from '@/types/database';

interface NavItem {
  name: string;
  href: string;
  icon: typeof LayoutDashboard;
  pro?: boolean;
  matchPath?: string;
  matchTab?: string;
}

const operationalStandardNav: NavItem[] = [
  { name: 'Resi Pengiriman (STT)', href: '/shipments', icon: FileText },
  { name: 'STT Kembali', href: '/shipments/returned', icon: ClipboardCheck },
  { name: 'Daftar Muat (Manifest)', href: '/manifests', icon: Ship },
  { name: 'Data Member', href: '/members', icon: Users },
];

const operationalProNav: NavItem[] = [
  { name: 'Master Tarif & Limit', href: '/pro/tariffs', icon: Tag, pro: true },
  { name: 'HPP & Margin DM', href: '/pro/manifest-hpp', icon: TrendingUp, pro: true },
];

const financeStandardNav: NavItem[] = [
  { name: 'Invoice Penagihan', href: '/invoices', icon: Receipt },
];

const financeProNav: NavItem[] = [
  { name: 'Aging Piutang', href: '/pro/finance/aging', icon: Clock, pro: true },
  { name: 'Approval HPP & PPh', href: '/pro/finance/hpp', icon: CheckSquare, pro: true },
  { name: 'Kas/Bank & Beban', href: '/pro/finance/cashbook', icon: Wallet, pro: true },
];

const accountingProNav: NavItem[] = [
  {
    name: 'Master COA & Mapping',
    href: '/pro/accounting/coa',
    icon: ListTree,
    pro: true,
    matchPath: '/pro/accounting/coa',
  },
  {
    name: 'Jurnal Umum & Memorial',
    href: '/pro/accounting/ledger?tab=journal',
    icon: FileSpreadsheet,
    pro: true,
    matchPath: '/pro/accounting/ledger',
    matchTab: 'journal',
  },
  {
    name: 'Buku Besar (GL)',
    href: '/pro/accounting/ledger?tab=ledger',
    icon: BookOpen,
    pro: true,
    matchPath: '/pro/accounting/ledger',
    matchTab: 'ledger',
  },
  {
    name: 'Laba Rugi (P&L)',
    href: '/pro/finance/reports?tab=pnl',
    icon: BarChart3,
    pro: true,
    matchPath: '/pro/finance/reports',
    matchTab: 'pnl',
  },
  {
    name: 'Neraca (Balance Sheet)',
    href: '/pro/finance/reports?tab=balance',
    icon: Scale,
    pro: true,
    matchPath: '/pro/finance/reports',
    matchTab: 'balance',
  },
  {
    name: 'Arus Kas & Tutup Buku',
    href: '/pro/finance/reports?tab=cashflow',
    icon: ArrowLeftRight,
    pro: true,
    matchPath: '/pro/finance/reports',
    matchTab: 'cashflow',
  },
];

const adminNav: NavItem[] = [
  { name: 'Daftar Ekspedisi', href: '/admin/expeditions', icon: Building2 },
  { name: 'User & Hak Akses', href: '/admin/users', icon: UserCog },
  { name: 'Master Wilayah', href: '/admin/regions', icon: MapPin },
  { name: 'Blog & Artikel (CMS)', href: '/cms/blog', icon: Newspaper },
  { name: 'Pengaturan Aktif', href: '/settings', icon: Settings },
];

const directorNav: NavItem[] = [
  { name: 'User & Hak Akses', href: '/admin/users', icon: UserCog },
  { name: 'Blog & Artikel (CMS)', href: '/cms/blog', icon: Newspaper },
  { name: 'Pengaturan Ekspedisi', href: '/settings', icon: Settings },
];

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  companyName: string;
  companyLogoUrl?: string | null;
  isMasterAdmin: boolean;
  userRole: UserRole | null;
  planTier: PlanTier;
}

type GroupKey = 'ops' | 'finance' | 'accounting' | 'admin';

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  companyName,
  companyLogoUrl,
  isMasterAdmin,
  userRole,
  planTier,
}: SidebarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentTab = searchParams.get('tab') || '';

  const [openGroups, setOpenGroups] = useState<Record<GroupKey, boolean>>({
    ops: true,
    finance: true,
    accounting: true,
    admin: false,
  });

  // Auto-expand the group containing the active route
  useEffect(() => {
    if (
      pathname.startsWith('/shipments') ||
      pathname.startsWith('/manifests') ||
      pathname.startsWith('/members') ||
      pathname.startsWith('/pro/tariffs') ||
      pathname.startsWith('/pro/manifest-hpp')
    ) {
      setOpenGroups((prev) => ({ ...prev, ops: true }));
    } else if (
      pathname.startsWith('/invoices') ||
      pathname.startsWith('/pro/finance/aging') ||
      pathname.startsWith('/pro/finance/hpp') ||
      pathname.startsWith('/pro/finance/cashbook')
    ) {
      setOpenGroups((prev) => ({ ...prev, finance: true }));
    } else if (
      pathname.startsWith('/pro/accounting') ||
      pathname.startsWith('/pro/finance/reports')
    ) {
      setOpenGroups((prev) => ({ ...prev, accounting: true }));
    } else if (
      pathname.startsWith('/admin') ||
      pathname.startsWith('/settings')
    ) {
      setOpenGroups((prev) => ({ ...prev, admin: true }));
    }
  }, [pathname]);

  if (pathname.includes('/print')) {
    return null;
  }

  const toggleGroup = (key: GroupKey) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const checkItemActive = (item: NavItem) => {
    if (item.matchPath) {
      if (!pathname.startsWith(item.matchPath)) return false;
      if (!item.matchTab) return true;
      if (item.matchPath === '/pro/accounting/ledger') {
        const eff = currentTab || 'ledger';
        if (item.matchTab === 'journal') {
          return eff === 'journal' || eff === 'memorial';
        }
        return eff === item.matchTab;
      }
      if (item.matchPath === '/pro/finance/reports') {
        const eff = currentTab || 'pnl';
        if (item.matchTab === 'cashflow') {
          return eff === 'cashflow' || eff === 'closing';
        }
        return eff === item.matchTab;
      }
      return currentTab === item.matchTab;
    }
    if (item.href === '/') return pathname === '/';
    return pathname.startsWith(item.href);
  };

  const renderNavItems = (items: NavItem[]) =>
    items.map((item) => {
      const isActive = checkItemActive(item);
      return (
        <Link
          key={item.name}
          href={item.href}
          onClick={onCloseMobile}
          title={collapsed ? item.name : undefined}
          className={cn(
            'flex items-center gap-2.5 px-2.5 py-2 text-xs font-semibold rounded-lg transition-colors',
            collapsed && 'md:justify-center md:px-0 md:w-10 md:mx-auto',
            isActive
              ? 'bg-brand-soft text-brand border border-brand-soft'
              : 'text-slate-600 hover:text-gray-900 hover:bg-slate-100 border border-transparent'
          )}
        >
          <item.icon
            className={cn(
              'w-4 h-4 flex-shrink-0',
              isActive ? 'text-brand' : 'text-slate-400'
            )}
          />
          <span className={cn('truncate flex-1', collapsed && 'md:hidden')}>
            {item.name}
          </span>
          {item.href === '/invoices' && userRole === 'marketing' && (
            <span
              className={cn(
                'text-[9px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 font-bold',
                collapsed && 'md:hidden'
              )}
            >
              Lihat
            </span>
          )}
          {item.pro && (
            <span
              className={cn(
                'text-[8px] px-1.5 py-0.5 rounded bg-slate-900 text-amber-400 font-extrabold',
                collapsed && 'md:hidden'
              )}
            >
              PRO
            </span>
          )}
        </Link>
      );
    });

  const renderGroupHeader = (
    key: GroupKey,
    label: string,
    isProGroup = false
  ) => (
    <button
      type="button"
      onClick={() => toggleGroup(key)}
      className={cn(
        'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[10px] font-extrabold uppercase tracking-wider transition-colors',
        isProGroup
          ? 'text-amber-700 hover:bg-amber-50/70'
          : 'text-slate-500 hover:bg-slate-100',
        collapsed && 'md:hidden'
      )}
    >
      <span className="flex items-center gap-1.5">
        {isProGroup && <Crown className="w-3 h-3 text-amber-600" />}
        {label}
      </span>
      {openGroups[key] ? (
        <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
      ) : (
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
      )}
    </button>
  );

  return (
    <>
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-[1px] md:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          'no-print flex-shrink-0 bg-white border-r border-slate-200 flex flex-col justify-between h-screen transition-all duration-200',
          'fixed inset-y-0 left-0 z-50 w-72 md:sticky md:top-0 md:z-30 md:translate-x-0',
          mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full',
          collapsed ? 'md:w-[72px]' : 'md:w-64'
        )}
      >
        <div className="overflow-y-auto flex-1">
          {/* Brand Header */}
          <div className="h-14 px-3.5 flex items-center justify-between border-b border-slate-200">
            <Link
              href="/"
              onClick={onCloseMobile}
              className="flex items-center gap-2.5 min-w-0"
              title={companyName}
            >
              {companyLogoUrl ? (
                <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 p-0.5 flex items-center justify-center flex-shrink-0 overflow-hidden shadow-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={companyLogoUrl}
                    alt={companyName}
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <div className="w-9 h-9 rounded-xl bg-brand flex items-center justify-center flex-shrink-0 shadow-sm">
                  <Anchor className="w-4 h-4" />
                </div>
              )}
              <div className={cn('flex flex-col min-w-0', collapsed && 'md:hidden')}>
                <span className="text-xs font-bold tracking-wide text-gray-900 uppercase truncate">
                  {companyName}
                </span>
                <span className="text-[10px] text-slate-500 truncate">
                  Logistics ERP System
                </span>
              </div>
            </Link>

            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Tutup Menu"
              className="md:hidden p-1.5 rounded-xl text-slate-500 hover:text-gray-900 hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            {!collapsed && (
              <button
                type="button"
                onClick={onToggleCollapse}
                title="Ciutkan Sidebar"
                className="hidden md:inline-flex p-1.5 rounded-xl text-slate-400 hover:text-gray-900 hover:bg-slate-100 transition-colors"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            )}
          </div>

          {collapsed && (
            <div className="hidden md:flex px-3 pt-3 justify-center">
              <button
                type="button"
                onClick={onToggleCollapse}
                title="Perluas Sidebar"
                className="w-10 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:text-gray-900 hover:bg-slate-100 transition-colors"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Quick Action Button */}
          <div className="p-3 pb-2">
            <Link
              href="/shipments/new"
              onClick={onCloseMobile}
              title="Buat Resi STT Baru"
              className={cn(
                'flex items-center justify-center gap-2 h-9 text-xs font-bold rounded-xl bg-brand transition-colors shadow-sm px-3',
                collapsed ? 'md:w-10 md:mx-auto md:px-0' : 'w-full'
              )}
            >
              <Plus className="w-4 h-4 flex-shrink-0" />
              <span className={cn(collapsed && 'md:hidden')}>Buat Resi STT Baru</span>
            </Link>
          </div>

          {/* Navigation Links: Collapsible Business Modules */}
          <nav className="px-3 space-y-2 pb-4">
            {/* Top-Level Dashboard */}
            <div className="space-y-0.5">
              {renderNavItems([
                { name: 'Dashboard', href: '/', icon: LayoutDashboard },
              ])}
            </div>

            {/* 1. Operasional */}
            <div className="pt-1 border-t border-slate-100 space-y-0.5">
              {renderGroupHeader('ops', 'Operasional')}
              {(openGroups.ops || collapsed) && (
                <div className="space-y-0.5">
                  {renderNavItems(
                    planTier === 'pro'
                      ? [...operationalStandardNav, ...operationalProNav]
                      : operationalStandardNav
                  )}
                </div>
              )}
            </div>

            {/* 2. Keuangan (Cash, AR & AP) */}
            <div className="pt-1 border-t border-slate-100 space-y-0.5">
              {renderGroupHeader('finance', 'Keuangan (AR / AP)')}
              {(openGroups.finance || collapsed) && (
                <div className="space-y-0.5">
                  {renderNavItems(
                    planTier === 'pro'
                      ? [...financeStandardNav, ...financeProNav]
                      : financeStandardNav
                  )}
                </div>
              )}
            </div>

            {/* 3. Akuntansi (General Ledger) — Pro Only */}
            {planTier === 'pro' && (
              <div className="pt-1 border-t border-slate-200 space-y-0.5">
                {renderGroupHeader('accounting', 'Akuntansi (GL)', true)}
                {(openGroups.accounting || collapsed) && (
                  <div className="space-y-0.5">
                    {renderNavItems(accountingProNav)}
                  </div>
                )}
              </div>
            )}

            {/* 4. Master Admin / Manajemen Brand (Direktur) */}
            {(isMasterAdmin || userRole === 'director') && (
              <div className="pt-1 border-t border-slate-100 space-y-0.5">
                {renderGroupHeader(
                  'admin',
                  isMasterAdmin ? 'Master Admin' : 'Manajemen Brand'
                )}
                {(openGroups.admin || collapsed) && (
                  <div className="space-y-0.5">
                    {renderNavItems(isMasterAdmin ? adminNav : directorNav)}
                  </div>
                )}
              </div>
            )}

            {/* Akun Saya */}
            <div className="pt-1 border-t border-slate-100 space-y-0.5">
              {renderNavItems([
                { name: 'Profil & 2FA', href: '/account', icon: ShieldCheck },
              ])}
            </div>
          </nav>
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-slate-200 bg-slate-50/70">
          <div
            title={companyName}
            className={cn(
              'hidden w-8 h-8 mx-auto rounded-xl bg-white border border-slate-200 items-center justify-center text-[10px] font-bold text-brand',
              collapsed && 'md:flex'
            )}
          >
            {companyName.slice(0, 2).toUpperCase()}
          </div>
          <div
            className={cn(
              'flex items-center justify-between text-[11px] text-slate-500',
              collapsed && 'md:hidden'
            )}
          >
            <span className="flex items-center gap-1.5 font-medium text-slate-600 truncate">
              <span className="w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0"></span>
              <span className="truncate">RLS &amp; Auth Active</span>
            </span>
            <span className="font-mono text-[10px] text-slate-400">v2.7</span>
          </div>
        </div>
      </aside>
    </>
  );
}
