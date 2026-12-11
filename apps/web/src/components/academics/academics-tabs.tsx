'use client';

import { BookOpen, Calculator, LayoutList, Library, Users } from 'lucide-react';
import { SectionTabs } from '@/components/ui/section-tabs';

export function AcademicsTabs() {
  return (
    <SectionTabs
      label="Sections de la structure académique"
      tabs={[
        { href: '/academique', label: 'Diplômes et formations', icon: BookOpen },
        { href: '/academique/maquettes', label: 'Maquettes', icon: LayoutList },
        { href: '/academique/matieres', label: 'Matières', icon: Library },
        { href: '/academique/classes', label: 'Classes', icon: Users },
        { href: '/academique/regles', label: 'Règles de calcul', icon: Calculator },
      ]}
    />
  );
}
