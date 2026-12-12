import { redirect } from 'next/navigation';

/** Ancienne adresse (application d'authentification) : le code arrive désormais par e-mail (D-84). */
export default function Page() {
  redirect('/connexion/code');
}
