'use client';

import { Blocks, Building2, Package, ScrollText } from 'lucide-react';
import { SectionTabs } from '@/components/ui/section-tabs';

const TABS = [
  { href: '/admin-plateforme', label: 'Établissements', icon: Building2 },
  { href: '/admin-plateforme/offres', label: 'Offres', icon: Package },
  { href: '/admin-plateforme/modules', label: 'Registre des modules', icon: Blocks },
  { href: '/admin-plateforme/journal', label: 'Journal de sécurité', icon: ScrollText },
];

export function PlatformTabs() {
  return <SectionTabs tabs={TABS} label="Sections de la console" />;
}
