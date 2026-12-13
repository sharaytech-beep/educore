'use client';

import {
  ALUMNI_SITUATIONS,
  ALUMNI_SITUATION_LABELS,
  type AlumniDirectoryEntryDto,
  type PaginatedResult,
} from '@educore/validation';
import { BookUser, Briefcase, ExternalLink, MapPin, Search } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { FilterSelect } from '@/components/ui/filter-select';
import { Pagination } from '@/components/ui/pagination';
import { EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useApi } from '@/lib/use-api';
import { SituationBadge, useAlumniOverview } from './common';

function Entry({ a }: { a: AlumniDirectoryEntryDto }) {
  const initials = `${a.firstName[0] ?? ''}${a.lastName[0] ?? ''}`.toUpperCase();
  const where = [a.city, a.country].filter(Boolean).join(', ');
  return (
    <article className="flex gap-4 rounded-xl border border-line bg-white p-5 shadow-card">
      <div
        className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary-light text-sm font-semibold text-primary"
        aria-hidden
      >
        {initials}
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold text-navy">
            {a.firstName} {a.lastName}
          </h3>
          <SituationBadge situation={a.situation} />
        </div>
        <p className="text-xs text-muted">
          {a.diplomas.map((d) => `${d.programName} (${d.graduationYear})`).join(' · ')}
        </p>
        {(a.jobTitle || a.employer) && (
          <p className="flex items-center gap-1.5 text-sm text-navy">
            <Briefcase className="size-4 shrink-0 text-muted" aria-hidden />
            {[a.jobTitle, a.employer].filter(Boolean).join(' — ')}
          </p>
        )}
        {where && (
          <p className="flex items-center gap-1.5 text-sm text-navy">
            <MapPin className="size-4 shrink-0 text-muted" aria-hidden />
            {where}
          </p>
        )}
        {a.bio && <p className="text-sm text-muted">{a.bio}</p>}
        {a.linkedinUrl && (
          <a
            href={a.linkedinUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            Profil professionnel <ExternalLink className="size-3.5" aria-hidden />
          </a>
        )}
      </div>
    </article>
  );
}

/**
 * Annuaire des anciens : seulement ceux qui ont accepté d'y figurer. Un ancien doit y figurer lui-même pour le
 * consulter (`profileHref` : lien vers son profil quand l'accès est refusé).
 */
export function AlumniDirectory({
  programs = [],
  profileHref,
}: {
  programs?: Array<{ id: string; name: string }>;
  profileHref?: string;
}) {
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [situation, setSituation] = useState('');
  const [programId, setProgramId] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);
  const params = new URLSearchParams({ page: String(page), pageSize: '12' });
  if (q) params.set('q', q);
  if (situation) params.set('situation', situation);
  if (programId) params.set('programId', programId);
  const { data, error, loading, reload } = useApi<PaginatedResult<AlumniDirectoryEntryDto>>(
    `/alumni/directory?${params}`,
  );

  if (error?.code === 'DIRECTORY_OPT_IN_REQUIRED') {
    return (
      <Alert tone="info">
        {error.message}{' '}
        {profileHref && (
          <Link href={profileHref} className="font-medium text-primary hover:underline">
            Ouvrir mon profil
          </Link>
        )}
      </Alert>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-64 flex-1">
          <span className="sr-only">Rechercher</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Nom, employeur, poste, ville…"
            className="h-10 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-sm text-navy shadow-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </label>
        <FilterSelect
          label="Situation"
          value={situation}
          onChange={(v) => {
            setSituation(v);
            setPage(1);
          }}
        >
          <option value="">Toutes les situations</option>
          {ALUMNI_SITUATIONS.map((s) => (
            <option key={s} value={s}>
              {ALUMNI_SITUATION_LABELS[s]}
            </option>
          ))}
        </FilterSelect>
        {programs.length > 0 && (
          <FilterSelect
            label="Formation"
            value={programId}
            onChange={(v) => {
              setProgramId(v);
              setPage(1);
            }}
          >
            <option value="">Toutes les formations</option>
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </FilterSelect>
        )}
      </div>
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : !data || data.data.length === 0 ? (
        <EmptyState title="Personne dans l’annuaire" icon={<BookUser className="size-5" />}>
          {q || situation || programId
            ? 'Aucun ancien ne correspond à ces critères.'
            : 'Les anciens qui acceptent d’y figurer apparaîtront ici.'}
        </EmptyState>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            {data.data.map((a) => (
              <Entry key={a.id} a={a} />
            ))}
          </div>
          <Pagination meta={data.meta} onPage={setPage} unit="ancien(s)" />
        </>
      )}
    </div>
  );
}

/** Annuaire côté établissement, avec le filtre par formation. */
export function StaffAlumniDirectory() {
  const { data } = useAlumniOverview();
  return <AlumniDirectory programs={data?.programs ?? []} />;
}
