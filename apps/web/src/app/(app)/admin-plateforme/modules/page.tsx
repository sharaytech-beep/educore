import type { Metadata } from 'next';
import { ModuleRegistry } from '@/components/platform/module-registry';

export const metadata: Metadata = { title: 'Registre des modules' };

export default function Page() {
  return <ModuleRegistry />;
}
