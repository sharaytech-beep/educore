'use client';

import {
  APPLICATION_STATUSES,
  APPLICATION_STATUS_LABELS,
  DECISION_LABELS,
  type ApplicationListItem,
  type CampaignDto,
  type PaginatedResult,
} from '@educore/validation';
import { ClipboardList, ExternalLink } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useMe } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { CheckboxField, SelectField } from '@/components/ui/select';
import { useApi } from '@/lib/use-api';
import { ApplicationStatusBadge, frDate } from './shared';

const columns: DataColumn<ApplicationListItem>[] = [
  {
    key: 'number',
    header: 'Dossier',
    sortKey: 'number',
    render: (a) => <span className="font-medium text-navy tabular-nums">{a.number ?? '—'}</span>,
  },
  {
    key: 'name',
    header: 'Candidat',
    sortKey: 'lastName',
    render: (a) => (
      <div>
        <p className="font-medium text-navy">
          {a.lastName.toUpperCase()} {a.firstName}
        </p>
        <p className="text-xs text-muted">{a.email}</p>
      </div>
    ),
  },
  { key: 'program', header: 'Formation', render: (a) => a.programName ?? '—' },
  { key: 'campaign', header: 'Campagne', render: (a) => a.campaignTitle },
  {
    key: 'submittedAt',
    header: 'Déposé le',
    sortKey: 'submittedAt',
    render: (a) => frDate(a.submittedAt),
  },
  {
    key: 'status',
    header: 'Statut',
    sortKey: 'status',
    render: (a) => (
      <div className="flex flex-wrap gap-1">
        <ApplicationStatusBadge status={a.status} />
        {a.pendingDecision && (
          <Badge tone="warning">À valider : {DECISION_LABELS[a.pendingDecision]}</Badge>
        )}
        {a.converted && <Badge tone="success">Inscrit</Badge>}
      </div>
    ),
  },
];

/** Liste des candidatures, filtrée et triée côté serveur, exportable en Excel. */
export function ApplicationsList() {
  const router = useRouter();
  const params = useSearchParams();
  const slug = useMe().activeInstitution?.slug;
  const [campaignId, setCampaignId] = useState(params.get('campagne') ?? '');
  const [status, setStatus] = useState(params.get('statut') ?? '');
  const [mine, setMine] = useState(false);
  const campaigns = useApi<PaginatedResult<CampaignDto>>('/admission-campaigns?pageSize=100');

  return (
    <DataTable<ApplicationListItem>
      endpoint="/applications"
      exportPath="/applications/export"
      columns={columns}
      params={{ campaignId, status, mine: mine ? 'true' : undefined }}
      defaultSort="-submittedAt"
      unit="dossier(s)"
      searchPlaceholder="Nom, e-mail ou numéro de dossier…"
      onRowClick={(a) => router.push(`/admissions/candidatures/${a.id}`)}
      empty={{
        icon: <ClipboardList className="size-5" />,
        title: 'Aucune candidature',
        description:
          'Les dossiers déposés en ligne apparaissent ici. Les brouillons restent visibles du seul candidat.',
        action: slug ? (
          <a
            href={`/candidater/${slug}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            Ouvrir la page de candidature <ExternalLink className="size-4" />
          </a>
        ) : undefined,
      }}
      filters={
        <>
          <div className="w-60">
            <SelectField
              label="Campagne"
              value={campaignId}
              onChange={(e) => setCampaignId(e.target.value)}
            >
              <option value="">Toutes</option>
              {campaigns.data?.data.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="w-52">
            <SelectField label="Statut" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Tous (hors brouillons)</option>
              {APPLICATION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {APPLICATION_STATUS_LABELS[s]}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="self-end pb-2">
            <CheckboxField label="Mes dossiers à évaluer" checked={mine} onChange={setMine} />
          </div>
        </>
      }
    />
  );
}
