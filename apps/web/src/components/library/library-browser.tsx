'use client';

import {
  LIBRARY_CATEGORIES,
  LIBRARY_KIND_LABELS,
  LIBRARY_KINDS,
  type LibraryKind,
  type LibraryOverviewDto,
  type LibraryResourceDto,
  type PaginatedResult,
  type ProgramDto,
} from '@educore/validation';
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  ExternalLink,
  LogIn,
  Pencil,
  Plus,
  PlayCircle,
  Search,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Pagination } from '@/components/ui/pagination';
import { SelectField } from '@/components/ui/select';
import { EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, apiForm, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

const ACCEPT = '.pdf,.docx,.pptx,.xlsx,.jpg,.jpeg,.png,.webp';
const fileUrl = (id: string) => `/api/v1/library/resources/${id}/file`;

/**
 * Ouvre la ressource : PDF lu en flipbook (pages qui se tournent), autres documents téléchargés, vidéos et liens dans
 * un nouvel onglet.
 */
function openResource(r: LibraryResourceDto) {
  const pdf = r.kind === 'file' && /\.pdf$/i.test(r.fileName ?? '');
  const url = pdf ? `/lire/${r.id}` : r.kind === 'file' ? fileUrl(r.id) : r.url;
  if (url) window.open(url, '_blank', 'noopener,noreferrer');
}

function Cover({ r, base }: { r: LibraryResourceDto; base: string }) {
  if (r.hasCover) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- image servie par l'API après contrôle des droits
      <img
        src={`/api/v1${base}/resources/${r.id}/cover`}
        alt=""
        className="aspect-[3/4] w-full rounded-md object-cover shadow-sm"
      />
    );
  }
  const Icon = r.kind === 'video' ? PlayCircle : r.kind === 'link' ? ExternalLink : BookOpen;
  return (
    <div className="flex aspect-[3/4] w-full flex-col justify-between rounded-md bg-gradient-to-br from-[#670CD7] to-[#23014E] p-3 text-white shadow-sm">
      <Icon className="size-6 opacity-80" />
      <span className="line-clamp-4 text-sm leading-snug font-semibold">{r.title}</span>
    </div>
  );
}

/**
 * Bibliothèque numérique (module 22) : matières à gauche, livres à droite, comme sur l'ancien site d'IUP-Santé.
 * Ce que chacun voit est décidé par l'API (formations de l'étudiant) ; l'ajout est réservé à la direction et aux
 * enseignants (qui ne modifient que leurs ressources).
 */
export function LibraryBrowser({
  loginPath,
  publicSlug,
  query,
  kind,
  variant = 'app',
}: {
  /** Recherche fournie par la page (site) : la barre de recherche interne est alors masquée. */
  query?: string;
  /** Filtre par type de ressource (site). */
  kind?: LibraryKind | '';
  /** Présentation : application EDUCORE ou site public (maquette du site). */
  variant?: 'app' | 'site';
  /** Page à retrouver après la connexion (site). */
  loginPath?: string;
  /** Établissement du site : sans session, sa vitrine (titres et couvertures) s'affiche, « Lire » mène à la connexion. */
  publicSlug?: string;
}) {
  const toast = useToast();
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<LibraryResourceDto | 'new' | null>(null);
  const [removing, setRemoving] = useState<LibraryResourceDto | null>(null);
  const [busy, setBusy] = useState(false);

  const member = useApi<LibraryOverviewDto>('/library/overview');
  const anonymous = member.error?.status === 401;
  const showcase = anonymous && !!publicSlug;
  const base = showcase ? `/public/library/${publicSlug}` : '/library';
  const vitrine = useApi<LibraryOverviewDto>(showcase ? `${base}/overview` : null);
  const overview = showcase ? vitrine : member;
  const params = new URLSearchParams({ page: String(page), pageSize: '24' });
  if (category) params.set('category', category);
  const term = query ?? search;
  if (term) params.set('q', term);
  if (kind) params.set('kind', kind);
  const list = useApi<PaginatedResult<LibraryResourceDto>>(
    overview.data ? `${base}/resources?${params.toString()}` : null,
  );
  const loginHref = `/connexion?suite=${encodeURIComponent(loginPath ?? '/')}`;
  const open = (r: LibraryResourceDto) => {
    if (showcase) window.location.assign(loginHref);
    else openResource(r);
  };

  if (anonymous && loginPath && !publicSlug) {
    return (
      <div className="rounded-md border border-line bg-white p-6 text-center">
        <BookOpen className="mx-auto size-8 text-primary" />
        <p className="mt-3 font-semibold text-navy">
          La bibliothèque numérique est réservée aux étudiants et au personnel.
        </p>
        <p className="mt-1 text-sm text-muted">
          Connectez-vous avec votre compte EDUCORE pour lire les ouvrages.
        </p>
        <Link
          href={loginHref}
          className="mt-4 inline-block rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white"
        >
          Se connecter
        </Link>
      </div>
    );
  }
  if (overview.error)
    return <LoadError message={overview.error.message} onRetry={overview.reload} />;
  // Pas encore de données (chargement, ou passage à la vitrine publique juste après le 401) : on attend.
  if (!overview.data) return <Loading />;
  const info = overview.data;
  const categories = [
    ...new Set([
      ...info.categories.map((c) => c.name),
      ...(info.canManage ? LIBRARY_CATEGORIES : []),
    ]),
  ].sort((a, b) => a.localeCompare(b, 'fr'));
  const count = new Map(info.categories.map((c) => [c.name, c.count]));
  const reload = () => {
    overview.reload();
    list.reload();
  };

  async function remove() {
    if (!removing) return;
    setBusy(true);
    const result = await apiFetch(`/library/resources/${removing.id}`, { method: 'DELETE' });
    setBusy(false);
    if (!result.ok) return toast.error(result.error.message);
    toast.success('Ressource retirée.');
    setRemoving(null);
    reload();
  }

  const tab = (value: string, label: string, n?: number) => (
    <button
      key={value || 'all'}
      type="button"
      onClick={() => {
        setCategory(value);
        setPage(1);
      }}
      className={`w-full rounded-md px-4 py-3 text-center text-sm transition ${
        category === value
          ? 'bg-[#61CE70] font-medium text-white'
          : 'bg-[#F0F1F3] text-[#54595F] hover:bg-[#e4e6ea]'
      }`}
    >
      {label}
      {n !== undefined && <span className="ml-1 opacity-70">({n})</span>}
    </button>
  );

  return (
    <div
      className={`grid gap-6 ${variant === 'site' ? 'md:grid-cols-[260px_1fr]' : 'md:grid-cols-[240px_1fr]'}`}
    >
      {variant === 'site' ? (
        <nav
          aria-label="Matières"
          className="self-start overflow-hidden rounded-2xl bg-white shadow-[0_12px_30px_rgba(42,11,82,0.1)] ring-1 ring-[#F1EAFB]"
        >
          <p className="flex items-center gap-2.5 bg-gradient-to-r from-[#561C96] to-[#3B0F73] px-5 py-4 font-[family-name:var(--font-poppins)] text-[16px] font-semibold text-white">
            <BookOpen className="size-5" /> Parcourir par domaine
          </p>
          <ul className="divide-y divide-[#F1EAFB] px-3 py-2">
            {[
              ['', 'Tous les domaines', info.total] as const,
              ...categories.map((c) => [c, c, count.get(c) ?? 0] as const),
            ].map(([value, label, n]) => (
              <li key={value || 'all'}>
                <button
                  type="button"
                  onClick={() => {
                    setCategory(value);
                    setPage(1);
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-3 text-left text-[14px] transition ${
                    category === value
                      ? 'bg-[#F1E8FD] font-semibold text-[#561C96]'
                      : 'text-[#2A0B52] hover:bg-[#FBF8FF]'
                  }`}
                >
                  <span>
                    {label} <span className="text-[#8A84A0]">({n})</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-[#561C96]" />
                </button>
              </li>
            ))}
          </ul>
        </nav>
      ) : (
        <nav className="space-y-2" aria-label="Matières">
          {tab('', 'Toutes les matières', info.total)}
          {categories.map((c) => tab(c, c, count.get(c) ?? 0))}
        </nav>
      )}

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          {query === undefined && (
            <form
              className="relative min-w-56 flex-1"
              onSubmit={(e) => {
                e.preventDefault();
                setSearch(q.trim());
                setPage(1);
              }}
            >
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Rechercher un titre, un auteur…"
                className="h-10 w-full rounded-md border border-line bg-white pr-3 pl-9 text-sm"
              />
            </form>
          )}
          {showcase && (
            <Link
              href={loginHref}
              className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-white"
            >
              <LogIn className="size-4" />
              Se connecter pour lire
            </Link>
          )}
          {info.canManage && (
            <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
              Ajouter un livre
            </Button>
          )}
        </div>

        {showcase && (
          <p className="mt-3 text-sm text-muted">
            Les ouvrages se lisent avec votre compte EDUCORE : connectez-vous pour les ouvrir.
          </p>
        )}

        <div className="mt-5">
          {list.loading && !list.data ? (
            <Loading />
          ) : list.error ? (
            <LoadError message={list.error.message} onRetry={list.reload} />
          ) : !list.data?.data.length ? (
            <EmptyState title="Aucun ouvrage" icon={<BookOpen className="size-6" />}>
              {term || category || kind
                ? 'Aucun ouvrage ne correspond à votre recherche.'
                : info.canManage
                  ? 'Ajoutez le premier livre de la bibliothèque.'
                  : 'La bibliothèque sera bientôt enrichie.'}
            </EmptyState>
          ) : (
            <>
              {variant === 'site' ? (
                <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {list.data.data.map((r) => (
                    <li
                      key={r.id}
                      className="group relative overflow-hidden rounded-2xl bg-white shadow-[0_12px_30px_rgba(42,11,82,0.1)] ring-1 ring-[#F1EAFB]"
                    >
                      <button
                        type="button"
                        className="grid w-full grid-cols-[96px_1fr] gap-4 p-4 text-left"
                        onClick={() => open(r)}
                        title={showcase ? 'Connectez-vous pour lire cet ouvrage' : undefined}
                      >
                        <Cover r={r} base={base} />
                        <span className="flex min-w-0 flex-col">
                          <span className="w-fit rounded-full bg-[#E9F8E7] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#18862F]">
                            {r.category}
                          </span>
                          <span className="mt-2 line-clamp-3 font-[family-name:var(--font-poppins)] text-[15px] leading-snug font-bold text-[#561C96]">
                            {r.title}
                          </span>
                          {r.author && (
                            <span className="mt-1.5 line-clamp-2 text-[12.5px] text-[#54595F]">
                              {r.author}
                            </span>
                          )}
                          <span className="mt-auto pt-3 text-[12px] text-[#8A84A0]">
                            {LIBRARY_KIND_LABELS[r.kind]}
                          </span>
                        </span>
                      </button>
                      <div className="flex items-center justify-between gap-2 border-t border-[#F1EAFB] px-4 py-3">
                        <button
                          type="button"
                          onClick={() => open(r)}
                          className="inline-flex items-center gap-2 font-[family-name:var(--font-poppins)] text-[13.5px] font-semibold text-[#18862F] hover:text-[#561C96]"
                        >
                          {showcase ? 'Se connecter pour lire' : 'Consulter la ressource'}
                          <ArrowRight className="size-4" />
                        </button>
                        {r.canManage && (
                          <span className="flex gap-1">
                            <button
                              type="button"
                              className="rounded p-1 text-muted hover:bg-primary-light hover:text-primary"
                              aria-label={`Modifier ${r.title}`}
                              onClick={() => setEditing(r)}
                            >
                              <Pencil className="size-4" />
                            </button>
                            <button
                              type="button"
                              className="rounded p-1 text-muted hover:bg-red-50 hover:text-danger"
                              aria-label={`Retirer ${r.title}`}
                              onClick={() => setRemoving(r)}
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </span>
                        )}
                      </div>
                      <span
                        className="absolute right-0 bottom-0 size-10 bg-gradient-to-br from-[#8EE08A] to-[#22A33A] [clip-path:polygon(100%_0,100%_100%,0_100%)]"
                        aria-hidden
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <ul className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
                  {list.data.data.map((r) => (
                    <li key={r.id} className="group">
                      <button
                        type="button"
                        className="block w-full text-left"
                        onClick={() => open(r)}
                        title={showcase ? 'Connectez-vous pour lire cet ouvrage' : undefined}
                      >
                        <Cover r={r} base={base} />
                        <span className="mt-2 line-clamp-2 block text-sm font-semibold text-navy group-hover:text-primary">
                          {r.title}
                        </span>
                        <span className="block text-xs text-muted">
                          {[r.author, LIBRARY_KIND_LABELS[r.kind]].filter(Boolean).join(' · ')}
                        </span>
                        {r.programs.length > 0 && (
                          <span className="block truncate text-xs text-muted">
                            {r.programs.map((p) => p.name).join(', ')}
                          </span>
                        )}
                      </button>
                      {r.canManage && (
                        <div className="mt-1 flex gap-1">
                          <button
                            type="button"
                            className="rounded p-1 text-muted hover:bg-primary-light hover:text-primary"
                            aria-label={`Modifier ${r.title}`}
                            onClick={() => setEditing(r)}
                          >
                            <Pencil className="size-4" />
                          </button>
                          <button
                            type="button"
                            className="rounded p-1 text-muted hover:bg-red-50 hover:text-danger"
                            aria-label={`Retirer ${r.title}`}
                            onClick={() => setRemoving(r)}
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4">
                <Pagination meta={list.data.meta} onPage={setPage} unit="ouvrages" />
              </div>
            </>
          )}
        </div>
      </div>

      {editing && (
        <ResourceDialog
          resource={editing === 'new' ? null : editing}
          categories={categories}
          defaultCategory={category}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
      <ConfirmDialog
        open={!!removing}
        title="Retirer cet ouvrage ?"
        message={`« ${removing?.title ?? ''} » ne sera plus visible dans la bibliothèque.`}
        confirmLabel="Retirer"
        danger
        loading={busy}
        onConfirm={() => void remove()}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}

function ResourceDialog({
  resource,
  categories,
  defaultCategory,
  onClose,
  onSaved,
}: {
  resource: LibraryResourceDto | null;
  categories: string[];
  defaultCategory: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const programs = useApi<PaginatedResult<ProgramDto>>('/programs?pageSize=100');
  const [kind, setKind] = useState<LibraryKind>(resource?.kind ?? 'file');
  const [title, setTitle] = useState(resource?.title ?? '');
  const [author, setAuthor] = useState(resource?.author ?? '');
  const [category, setCategory] = useState(resource?.category ?? defaultCategory);
  const [description, setDescription] = useState(resource?.description ?? '');
  const [url, setUrl] = useState(resource?.url ?? '');
  const [programIds, setProgramIds] = useState<string[]>(resource?.programs.map((p) => p.id) ?? []);
  const [file, setFile] = useState<File | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const e = (f: string) => fieldError(error, f);

  async function save() {
    const form = new FormData();
    form.append('title', title);
    form.append('author', author);
    form.append('category', category);
    form.append('description', description);
    form.append('kind', kind);
    if (kind !== 'file') form.append('url', url);
    form.append('programIds', programIds.join(','));
    if (file) form.append('file', file);
    if (cover) form.append('cover', cover);
    setBusy(true);
    setError(null);
    const result = resource
      ? await apiForm(`/library/resources/${resource.id}`, form, 'PUT')
      : await apiForm('/library/resources', form);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    toast.success(resource ? 'Ouvrage modifié.' : 'Ouvrage ajouté à la bibliothèque.');
    onSaved();
  }

  const toggle = (id: string) =>
    setProgramIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  return (
    <Dialog
      open
      onClose={onClose}
      title={resource ? 'Modifier l’ouvrage' : 'Ajouter un livre'}
      wide
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Type"
          value={kind}
          disabled={!!resource}
          onChange={(ev) => setKind(ev.target.value as LibraryKind)}
        >
          {LIBRARY_KINDS.map((k) => (
            <option key={k} value={k}>
              {LIBRARY_KIND_LABELS[k]}
            </option>
          ))}
        </SelectField>
        <Field
          label="Matière *"
          value={category}
          list="library-categories"
          onChange={(ev) => setCategory(ev.target.value)}
          error={e('category')}
        />
        <datalist id="library-categories">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <Field
          label="Titre *"
          value={title}
          onChange={(ev) => setTitle(ev.target.value)}
          error={e('title')}
        />
        <Field
          label="Auteur"
          value={author}
          onChange={(ev) => setAuthor(ev.target.value)}
          error={e('author')}
        />
        {kind === 'file' ? (
          <Field
            label={resource ? 'Remplacer le fichier' : 'Fichier (PDF, Word, PowerPoint…) *'}
            type="file"
            accept={ACCEPT}
            onChange={(ev) => setFile(ev.target.files?.[0] ?? null)}
            error={e('file')}
            hint="50 Mo au plus."
          />
        ) : (
          <Field
            label={kind === 'video' ? 'Adresse de la vidéo *' : 'Adresse du lien *'}
            placeholder="https://"
            value={url}
            onChange={(ev) => setUrl(ev.target.value)}
            error={e('url')}
          />
        )}
        <Field
          label="Couverture (image)"
          type="file"
          accept=".jpg,.jpeg,.png,.webp"
          onChange={(ev) => setCover(ev.target.files?.[0] ?? null)}
          hint="Facultatif : sans image, une couverture est dessinée."
        />
        <div className="sm:col-span-2">
          <TextArea label="Description" value={description} onChange={setDescription} rows={3} />
        </div>
        <fieldset className="sm:col-span-2">
          <legend className="text-sm font-medium text-navy">Accès</legend>
          <p className="text-xs text-muted">
            Sans formation cochée, l’ouvrage est ouvert à tout l’établissement.
          </p>
          {programs.error ? (
            <p className="mt-2 text-xs text-muted">
              Liste des formations indisponible : l’ouvrage sera ouvert à tout l’établissement.
            </p>
          ) : (
            <div className="mt-2 grid gap-1 sm:grid-cols-2">
              {programs.data?.data.map((p) => (
                <label key={p.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="accent-primary"
                    checked={programIds.includes(p.id)}
                    onChange={() => toggle(p.id)}
                  />
                  {p.name}
                </label>
              ))}
            </div>
          )}
        </fieldset>
      </div>
      {error && (
        <div className="mt-4">
          <Alert tone="error">
            {Array.isArray(error.details) && error.details.length
              ? 'Corrigez les champs signalés.'
              : error.message}
          </Alert>
        </div>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          Annuler
        </Button>
        <Button loading={busy} onClick={() => void save()}>
          {resource ? 'Enregistrer' : 'Ajouter'}
        </Button>
      </div>
    </Dialog>
  );
}
