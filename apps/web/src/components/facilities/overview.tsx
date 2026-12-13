'use client';

import { EQUIPMENT_CATEGORY_LABELS, type FacilitiesOverviewDto } from '@educore/validation';
import { formatFcfa } from '@educore/shared';
import { AlertTriangle, Building, Monitor, ShieldAlert, Wrench } from 'lucide-react';
import Link from 'next/link';
import { KpiCard } from '@/components/ui/kpi-card';
import { Table, THead, Th, Td, Tr } from '@/components/ui/table';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useApi } from '@/lib/use-api';

/** Tableau de bord de la logistique : chiffres lus en base, liens vers les listes filtrées. */
export function FacilitiesOverview() {
  const { data, error, loading, reload } = useApi<FacilitiesOverviewDto>('/facilities/overview');
  if (loading && !data) return <Loading />;
  if (error) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  const max = Math.max(1, ...data.byCategory.map((c) => c.count));

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Matériel inventorié"
          value={data.equipment.total}
          hint={`${data.equipment.inService} en service · ${formatFcfa(data.inventoryValue)}`}
          icon={<Monitor className="size-5" />}
          href="/infrastructures/materiel"
        />
        <KpiCard
          label="En réparation ou hors service"
          value={data.equipment.inRepair + data.equipment.outOfService}
          hint={`${data.equipment.inRepair} en réparation · ${data.equipment.outOfService} hors service`}
          icon={<Wrench className="size-5" />}
          tone="warning"
          href="/infrastructures/materiel"
        />
        <KpiCard
          label="Incidents à traiter"
          value={data.incidents.open}
          hint={
            data.incidents.urgent > 0 ? `dont ${data.incidents.urgent} urgent(s)` : 'Aucun urgent'
          }
          icon={<AlertTriangle className="size-5" />}
          tone={data.incidents.urgent > 0 ? 'warning' : 'success'}
          href="/infrastructures/incidents"
        />
        <KpiCard
          label="Interventions planifiées"
          value={data.maintenance.planned}
          hint={
            data.maintenance.overdue > 0
              ? `dont ${data.maintenance.overdue} en retard`
              : `Coût de l’année : ${formatFcfa(data.maintenance.costThisYear)}`
          }
          icon={<ShieldAlert className="size-5" />}
          tone="navy"
          href="/infrastructures/maintenance"
        />
      </div>

      {data.warrantyEnding > 0 && (
        <p className="rounded-lg bg-warning/10 px-4 py-3 text-sm text-navy ring-1 ring-warning/30">
          {data.warrantyEnding} matériel(s) arrivent en fin de garantie dans les 60 jours.{' '}
          <Link
            href="/infrastructures/materiel?garantie=1"
            className="font-medium text-primary hover:underline"
          >
            Voir la liste
          </Link>
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Matériel par catégorie" description="Matériel non réformé.">
          {data.byCategory.length === 0 ? (
            <EmptyState title="Inventaire vide" icon={<Monitor className="size-5" />}>
              Ajoutez le premier matériel dans l’onglet « Matériel ».
            </EmptyState>
          ) : (
            <ul className="space-y-3">
              {data.byCategory.map((c) => (
                <li key={c.category}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="text-navy">{EQUIPMENT_CATEGORY_LABELS[c.category]}</span>
                    <span className="font-medium tabular-nums text-navy">{c.count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-surface" aria-hidden>
                    <div
                      className="h-2 rounded-full bg-primary"
                      style={{ width: `${(c.count / max) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title="Bâtiments"
          description="Salles et matériel par bâtiment."
          actions={
            <Link
              href="/etablissement/salles"
              className="text-sm font-medium text-primary hover:underline"
            >
              Gérer les bâtiments
            </Link>
          }
        >
          {data.buildings.length === 0 ? (
            <EmptyState title="Aucun bâtiment" icon={<Building className="size-5" />}>
              Créez les bâtiments dans Établissement › Bâtiments et salles.
            </EmptyState>
          ) : (
            <Table>
              <THead>
                <Tr>
                  <Th>Bâtiment</Th>
                  <Th align="right">Niveaux</Th>
                  <Th align="right">Salles</Th>
                  <Th align="right">Matériel</Th>
                </Tr>
              </THead>
              <tbody>
                {data.buildings.map((b) => (
                  <Tr key={b.id}>
                    <Td>
                      <span className="font-medium text-navy">{b.name}</span>
                      <span className="block text-xs text-muted">{b.campusName}</span>
                    </Td>
                    <Td align="right">{b.floors === 1 ? 'Plain-pied' : `R+${b.floors - 1}`}</Td>
                    <Td align="right">{b.rooms}</Td>
                    <Td align="right">{b.equipment}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>
    </div>
  );
}
