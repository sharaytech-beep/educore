import type { Metadata } from 'next';
import { SettingsForm } from '@/components/institution/settings-form';

export const metadata: Metadata = { title: 'Paramètres de l’établissement' };

export default function SettingsPage() {
  return <SettingsForm />;
}
