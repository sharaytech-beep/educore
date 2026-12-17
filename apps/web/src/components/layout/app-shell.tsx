'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { HelpAssistant } from '@/components/help/help-assistant';
import { useMe } from '@/components/providers/me-provider';
import { ToastProvider } from '@/components/ui/toast';
import { brandStyle } from '@/lib/theme';
import { cn } from '@/lib/utils';
import { MobileNav } from './mobile-nav';
import { Sidebar } from './sidebar';
import { Topbar } from './topbar';

const COLLAPSED_KEY = 'educore.sidebar.collapsed';

/** Cadre du back-office : sidebar (repliable, tiroir sur mobile), header, zone principale. */
export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  // Charte de l'établissement actif : toute l'interface prend ses couleurs (variables CSS).
  const me = useMe();
  const style = brandStyle(me.activeInstitution?.brand);

  useEffect(() => {
    setCollapsed(window.localStorage.getItem(COLLAPSED_KEY) === '1');
  }, []);

  const toggle = () =>
    setCollapsed((c) => {
      window.localStorage.setItem(COLLAPSED_KEY, c ? '0' : '1');
      return !c;
    });

  return (
    <div style={style} className="min-h-screen text-navy">
      <ToastProvider>
        <Sidebar
          collapsed={collapsed}
          onToggle={toggle}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />
        <div
          className={cn(
            'min-h-screen transition-[padding] duration-200',
            collapsed ? 'lg:pl-[72px]' : 'lg:pl-64',
          )}
        >
          <Topbar onOpenMobile={() => setMobileOpen(true)} />
          <main className="mx-auto max-w-7xl px-4 pb-28 pt-4 sm:py-6 lg:px-8 lg:py-8">
            {children}
          </main>
        </div>
        <MobileNav onOpenMenu={() => setMobileOpen(true)} />
        {/* Assistant guidé (mode d'emploi) : pour les membres d'un établissement. */}
        {me.activeInstitution && <HelpAssistant />}
      </ToastProvider>
    </div>
  );
}
