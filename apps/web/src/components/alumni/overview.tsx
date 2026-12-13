'use client';

import { BookUser, Briefcase, GraduationCap, UserCheck } from 'lucide-react';
import Link from 'next/link';
import { useCan } from '@/components/providers/me-provider';
import { KpiCard } from '@/components/ui/kpi-card';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { useAlumniOverview } from './common';

/** Tableau de bord des anciens : chiffres lus en base, liens vers les listes. */
export function AlumniOverview() {
  const { data, error, loading, reload } = useAlumniOverview();
  const canGraduate = useCan('alumni.graduate.manage');
  if (loading && !data) return <Loading />;
  if (error) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  const rate = data.graduates > 0 ? Math.round((data.respondents / data.graduates) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Diplômés enregistrés"
          value={data.graduates}
          hint={
            data.years.length
              ? `Promotions ${data.years.at(-1)} à ${data.years[0]}`
              : 'Aucune promotion'
          }
          icon={<GraduationCap className="size-5" />}
          href={canGraduate ? '/anciens/diplomes' : undefined}
        />
        <KpiCard
          label="À diplômer"
          value={canGraduate ? data.pending : '—'}
          hint={canGraduate ? 'Admis au dernier niveau, à confirmer' : 'Réservé à la scolarité'}
          icon={<UserCheck className="size-5" />}
          tone={data.pending > 0 ? 'warning' : 'success'}
          href={canGraduate ? '/anciens/a-diplomer' : undefined}
        />
        <KpiCard
          label="Profils remplis"
          value={data.respondents}
          hint={`${rate} % des diplômés · ${data.inDirectory} dans l’annuaire`}
          icon={<BookUser className="size-5" />}
          tone="navy"
        />
        <KpiCard
          label="Offres publiées"
          value={data.publishedOffers}
          hint="Emploi et stage"
          icon={<Briefcase className="size-5" />}
          href="/anciens/offres"
        />
      </div>
      <Card
        title="Comment ça marche"
        description="Le profil professionnel des anciens est déclaratif et volontaire (loi 2008-12)."
      >
        <ol className="list-decimal space-y-2 pl-5 text-sm text-navy">
          <li>
            Après la publication des résultats du <strong>dernier niveau</strong> d’une formation,
            les admis apparaissent dans{' '}
            <Link href="/anciens/a-diplomer" className="font-medium text-primary hover:underline">
              « À diplômer »
            </Link>
            . La scolarité confirme : le dossier passe « diplômé » et la fiche d’ancien est créée.
          </li>
          <li>
            Le diplômé garde son compte : l’onglet « Anciens » de son espace lui permet de remplir
            son profil, s’il le souhaite, de figurer dans l’annuaire et de recevoir les offres.
          </li>
          <li>
            Les anciens d’avant EDUCORE s’importent depuis un fichier Excel (onglet « Diplômés »).
          </li>
          <li>
            Les statistiques d’insertion ne montrent que des totaux, et seulement à partir de 5
            réponses par formation et par promotion.
          </li>
        </ol>
      </Card>
    </div>
  );
}
