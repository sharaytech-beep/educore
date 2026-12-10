'use client';

import Link from 'next/link';
import { LogoutButton } from '@/components/auth/logout-button';
import { useMe } from '@/components/providers/me-provider';
import { visibleTabs } from '@/lib/institution-tabs';
import { AcademicYearSelect } from './academic-year-select';

/** En-tête provisoire ; la navigation complète (sidebar selon modules et permissions) arrive au module 05. */
export function AppHeader() {
  const me = useMe();
  const canReadAudit = me.permissions.includes('audit.log.read');
  const canSeeInstitution = visibleTabs(me.permissions).length > 0;
  const institution = me.activeInstitution;
  return (
    <header className="bg-navy text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-6 py-3">
        <Link href="/" className="font-semibold tracking-widest">
          EDUCORE
        </Link>
        {institution ? (
          <span className="text-sm text-white/80">
            {institution.name}
            {institution.access === 'exceptional' && (
              <span className="ml-2 rounded bg-warning px-2 py-0.5 text-xs font-medium text-navy">
                Accès exceptionnel — lecture seule
              </span>
            )}
          </span>
        ) : (
          me.user.isPlatformAdmin && (
            <span className="text-sm text-white/80">Administration de la plateforme</span>
          )
        )}
        {institution && <AcademicYearSelect />}
        <nav className="ml-auto flex items-center gap-4 text-sm">
          {canSeeInstitution && (
            <Link href="/etablissement" className="hover:underline">
              Établissement
            </Link>
          )}
          {canReadAudit && (
            <Link href="/journal-audit" className="hover:underline">
              Journal d’audit
            </Link>
          )}
          {me.institutions.length > 1 && (
            <Link href="/choisir-etablissement" className="hover:underline">
              Changer d’établissement
            </Link>
          )}
          <span className="text-white/80">
            {me.user.firstName} {me.user.lastName}
          </span>
          <LogoutButton variant="link" />
        </nav>
      </div>
    </header>
  );
}
