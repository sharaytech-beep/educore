'use client';

import type { SiteAnnouncementDto, SiteAnnouncementInput } from '@educore/validation';
import { ArrowDown, ArrowUp, ExternalLink, Megaphone, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { LabeledSwitch } from '@/components/ui/switch';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

const BASE = '/communication/site-announcements';

function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Dakar' }).format(new Date());
}

/** État lisible d'une annonce : affichée, programmée, expirée ou en pause. */
function state(a: SiteAnnouncementDto): { label: string; tone: 'success' | 'info' | 'neutral' } {
  if (!a.active) return { label: 'En pause', tone: 'neutral' };
  if (a.visibleToday) return { label: 'Affichée', tone: 'success' };
  if (a.startsOn && a.startsOn > today()) return { label: 'Programmée', tone: 'info' };
  return { label: 'Expirée', tone: 'neutral' };
}

function period(a: SiteAnnouncementDto): string {
  const f = (d: string) => d.split('-').reverse().join('/');
  if (a.startsOn && a.endsOn) return `du ${f(a.startsOn)} au ${f(a.endsOn)}`;
  if (a.startsOn) return `à partir du ${f(a.startsOn)}`;
  if (a.endsOn) return `jusqu’au ${f(a.endsOn)}`;
  return 'Sans limite';
}

/** Aperçu du bandeau tel qu'il apparaît en haut du site (mêmes couleurs, une annonce à la fois). */
function BannerPreview({ items }: { items: SiteAnnouncementDto[] }) {
  const visible = items.filter((a) => a.visibleToday);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (visible.length < 2) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % visible.length), 3000);
    return () => clearInterval(timer);
  }, [visible.length]);
  const current = visible[index % Math.max(visible.length, 1)];
  return (
    <div className="overflow-hidden rounded-lg bg-[#2A0B52] px-4 py-2.5 text-[13px] text-white/90 shadow-sm">
      <div className="flex items-center gap-2">
        <Megaphone className="size-4 shrink-0 text-[#22A33A]" aria-hidden />
        <span className="min-w-0 flex-1 truncate font-semibold" aria-live="polite">
          {current ? current.text : 'Aucune annonce affichée aujourd’hui : le bandeau est masqué.'}
        </span>
        {visible.length > 1 && (
          <span className="shrink-0 text-xs text-white/60 tabular-nums">
            {(index % visible.length) + 1} / {visible.length}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Bandeau d'annonces du site public (D-92) : texte court, lien facultatif, période facultative, ordre de passage.
 * Le site lit ces annonces en direct ; seules celles « Affichée » apparaissent.
 */
export function SiteBannerManager() {
  const { data, error, loading, reload } = useApi<SiteAnnouncementDto[]>(BASE);
  const toast = useToast();
  const [editing, setEditing] = useState<SiteAnnouncementDto | 'new' | null>(null);
  const [deleting, setDeleting] = useState<SiteAnnouncementDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const rows = data ?? [];

  async function move(index: number, step: -1 | 1) {
    const a = rows[index];
    const b = rows[index + step];
    if (!a || !b) return;
    setBusy(true);
    // Échange des positions ; si elles sont égales, on écarte d'abord.
    const [pa, pb] =
      a.position === b.position ? [b.position + step, a.position] : [b.position, a.position];
    const body = (x: SiteAnnouncementDto, position: number): SiteAnnouncementInput => ({
      text: x.text,
      textEn: x.textEn,
      href: x.href,
      startsOn: x.startsOn,
      endsOn: x.endsOn,
      active: x.active,
      position,
    });
    const r1 = await apiFetch(`${BASE}/${a.id}`, { method: 'PUT', body: body(a, pa) });
    const r2 = r1.ok ? await apiFetch(`${BASE}/${b.id}`, { method: 'PUT', body: body(b, pb) }) : r1;
    setBusy(false);
    if (!r2.ok) toast.error(r2.error.message);
    reload();
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    const res = await apiFetch(`${BASE}/${deleting.id}`, { method: 'DELETE' });
    setBusy(false);
    if (!res.ok) {
      setDeleteError(res.error.message);
      return;
    }
    toast.success('Annonce supprimée du bandeau.');
    setDeleting(null);
    reload();
  }

  return (
    <div className="space-y-6">
      <Card
        title="Bandeau du site public"
        description="Annonces qui défilent en haut de toutes les pages du site, une à la fois. Les changements sont visibles sur le site immédiatement."
        actions={
          <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
            Nouvelle annonce
          </Button>
        }
      >
        <div className="mb-5">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
            Aperçu du site
          </p>
          <BannerPreview items={rows} />
        </div>

        {loading && !data ? (
          <Loading />
        ) : error && !data ? (
          <LoadError message={error.message} onRetry={reload} />
        ) : rows.length === 0 ? (
          <EmptyState title="Aucune annonce">
            Ajoutez une première annonce : rentrée, inscriptions, numéros des campus…
          </EmptyState>
        ) : (
          <Table>
            <THead>
              <tr>
                <Th className="w-20">Ordre</Th>
                <Th>Annonce</Th>
                <Th>Période</Th>
                <Th>État</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </THead>
            <tbody>
              {rows.map((a, i) => {
                const s = state(a);
                return (
                  <Tr key={a.id}>
                    <Td>
                      <div className="flex gap-1">
                        <Button
                          variant="subtle"
                          size="sm"
                          aria-label="Monter"
                          disabled={busy || i === 0}
                          onClick={() => void move(i, -1)}
                          icon={<ArrowUp className="size-3.5" />}
                        />
                        <Button
                          variant="subtle"
                          size="sm"
                          aria-label="Descendre"
                          disabled={busy || i === rows.length - 1}
                          onClick={() => void move(i, 1)}
                          icon={<ArrowDown className="size-3.5" />}
                        />
                      </div>
                    </Td>
                    <Td>
                      <p className="font-medium text-navy">{a.text}</p>
                      {a.href && (
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                          <ExternalLink className="size-3" aria-hidden />
                          {a.href}
                        </p>
                      )}
                    </Td>
                    <Td className="text-sm text-muted">{period(a)}</Td>
                    <Td>
                      <Badge tone={s.tone}>{s.label}</Badge>
                    </Td>
                    <Td className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="subtle"
                          size="sm"
                          aria-label={`Modifier « ${a.text} »`}
                          onClick={() => setEditing(a)}
                          icon={<Pencil className="size-3.5" />}
                        />
                        <Button
                          variant="subtle"
                          size="sm"
                          aria-label={`Supprimer « ${a.text} »`}
                          onClick={() => {
                            setDeleteError(null);
                            setDeleting(a);
                          }}
                          icon={<Trash2 className="size-3.5" />}
                        />
                      </div>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>

      {editing && (
        <AnnouncementDialog
          initial={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title="Supprimer l’annonce"
        message={
          <>
            « {deleting?.text} » disparaîtra du site. Pour la masquer sans la perdre, modifiez-la et
            mettez-la en pause.
          </>
        }
        confirmLabel="Supprimer"
        danger
        loading={busy}
        error={deleteError ?? undefined}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}

function AnnouncementDialog({
  initial,
  onClose,
  onSaved,
}: {
  initial: SiteAnnouncementDto | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [text, setText] = useState(initial?.text ?? '');
  const [textEn, setTextEn] = useState(initial?.textEn ?? '');
  const [href, setHref] = useState(initial?.href ?? '');
  const [startsOn, setStartsOn] = useState(initial?.startsOn ?? '');
  const [endsOn, setEndsOn] = useState(initial?.endsOn ?? '');
  const [active, setActive] = useState(initial?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body: SiteAnnouncementInput = {
      text,
      textEn: textEn.trim() || null,
      href: href.trim() || null,
      startsOn: startsOn || null,
      endsOn: endsOn || null,
      active,
      ...(initial ? { position: initial.position } : {}),
    };
    const res = initial
      ? await apiFetch(`${BASE}/${initial.id}`, { method: 'PUT', body })
      : await apiFetch(BASE, { method: 'POST', body });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    toast.success(initial ? 'Annonce modifiée.' : 'Annonce ajoutée au bandeau.');
    onSaved();
  }

  return (
    <Dialog open onClose={onClose} title={initial ? 'Modifier l’annonce' : 'Nouvelle annonce'}>
      <form className="space-y-4" onSubmit={(e) => void submit(e)}>
        <Field
          label="Texte *"
          value={text}
          maxLength={160}
          onChange={(e) => setText(e.target.value)}
          hint={`${text.length} / 160 caractères : une phrase courte, lisible d’un coup d’œil.`}
          error={fieldError(error, 'text')}
        />
        <Field
          label="Texte en anglais"
          value={textEn}
          maxLength={160}
          onChange={(e) => setTextEn(e.target.value)}
          hint="Facultatif : affiché aux visiteurs qui lisent le site en anglais (EN). Vide : le texte français est repris."
          error={fieldError(error, 'textEn')}
        />
        <Field
          label="Lien"
          value={href}
          onChange={(e) => setHref(e.target.value)}
          placeholder="/admission, https://…, tel:+221338201096"
          hint="Facultatif : page du site, adresse web, numéro de téléphone (tel:) ou e-mail (mailto:)."
          error={fieldError(error, 'href')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Afficher à partir du"
            type="date"
            value={startsOn}
            onChange={(e) => setStartsOn(e.target.value)}
            error={fieldError(error, 'startsOn')}
          />
          <Field
            label="Jusqu’au"
            type="date"
            value={endsOn}
            onChange={(e) => setEndsOn(e.target.value)}
            error={fieldError(error, 'endsOn')}
          />
        </div>
        <LabeledSwitch
          checked={active}
          onChange={setActive}
          label="Annonce active (décochez pour la mettre en pause sans la supprimer)"
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" disabled={busy || !text.trim()}>
            {initial ? 'Enregistrer' : 'Ajouter'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
