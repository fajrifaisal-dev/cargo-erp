'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Company, PlanTier, UserRole } from '@/types/database';
import { Sidebar } from './Sidebar';
import { Header } from './Header';

interface AppShellProps {
  children: React.ReactNode;
  isAuthenticated: boolean;
  companyName: string;
  companyLogoUrl?: string | null;
  activeCompanyId: string;
  companies: Company[];
  userName: string;
  userRole: UserRole | null;
  isMasterAdmin: boolean;
  mfaEnabled: boolean;
  planTier: PlanTier;
}

export function AppShell({
  children,
  isAuthenticated,
  companyName,
  companyLogoUrl,
  activeCompanyId,
  companies,
  userName,
  userRole,
  isMasterAdmin,
  mfaEnabled,
  planTier,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const isPrintRoute = pathname.includes('/print');
  const isAuthRoute =
    pathname.startsWith('/login') ||
    pathname.startsWith('/setup') ||
    pathname.startsWith('/track') ||
    pathname.startsWith('/resi') ||
    pathname.startsWith('/compro') ||
    pathname.startsWith('/blog') ||
    pathname.startsWith('/rute') ||
    pathname.startsWith('/tentang-kami') ||
    pathname.startsWith('/layanan');

  if (isPrintRoute || isAuthRoute || !isAuthenticated) {
    return <div className="min-h-screen bg-white text-black">{children}</div>;
  }

  return (
    <div className="min-h-screen flex w-full overflow-x-clip bg-[#F8FAFC] text-[#111827]">
      <Suspense fallback={null}>
        <Sidebar
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((prev) => !prev)}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
          companyName={companyName}
          companyLogoUrl={companyLogoUrl}
          isMasterAdmin={isMasterAdmin}
          userRole={userRole}
          planTier={planTier}
        />
      </Suspense>
      <div className="flex-1 flex flex-col min-w-0">
        <Header
          onToggleSidebar={() => setCollapsed((prev) => !prev)}
          onOpenMobileSidebar={() => setMobileOpen(true)}
          companyName={companyName}
          activeCompanyId={activeCompanyId}
          companies={companies}
          userName={userName}
          userRole={userRole}
          isMasterAdmin={isMasterAdmin}
          mfaEnabled={mfaEnabled}
          planTier={planTier}
        />
        <main className="flex-1 min-w-0 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
