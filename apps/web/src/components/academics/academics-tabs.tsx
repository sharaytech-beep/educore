'use client';

import { BookOpen, Calculator, GraduationCap, LayoutList, Library, Users } from 'lucide-react';
import { SectionTabs } from '@/components/ui/section-tabs';

export function AcademicsTabs() {
  return (
    <SectionTabs
      label="Sections des filières et classes"
      tabs={[
        { href: '/academique', label: 'Filières et classes', icon: GraduationCap },
        { href: '/academique/classes', label: 'Liste des classes', icon: Users },
        { href: '/academique/maquettes', label: 'Maquettes', icon: LayoutList },
        { href: '/academique/matieres', label: 'Matières', icon: Library },
        { href: '/academique/regles', label: 'Règles de calcul', icon: Calculator },
        { href: '/academique/diplomes', label: 'Diplômes et niveaux', icon: BookOpen },
      ]}
    />
  );
}
