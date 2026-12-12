import type { Metadata } from 'next';
import { HomePage } from '@/site/components/home';

export const metadata: Metadata = {
  title: { absolute: 'IUP-Santé – Institut Universitaire Professionnel en Santé' },
};

export default function Page() {
  return (
    <>
      <HomePage />
    </>
  );
}
