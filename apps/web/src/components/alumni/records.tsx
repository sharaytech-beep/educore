'use client';

import {
  ALUMNI_SOURCES,
  ALUMNI_SOURCE_LABELS,
  type AlumniImportResult,
  type AlumniRecordDto,
} from '@educore/validation';
import { FileDown, GraduationCap, Pencil, Trash2, Upload } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { FilterSelect } from '@/components/ui/filter-select';
import { useToast } from '@/components/ui/toast';
import { apiFetch, apiForm, fieldError, type ApiError } from '@/lib/api-client';
import { downloadFile } from '@/lib/download';
import { useAlumniOverview } from './common';

/** Correction des coordonnées et de la mention d'une fiche. */
function RecordDialog({
  record,
  onClose,
  onSaved,
}: {
  record: AlumniRecordDto;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({
    email: record.email ?? '',
    phone: record.phone ?? '',
    mention: record.mention ?? '',
  });
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const res = await apiFetch(`/alumni/records/${record.id}`, { method: 'PATCH', body: form });
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    toast.success('Fiche enregistrée.');
    onSaved();
  }
  return (
    <Dialog open onClose={onClose} title={`${record.lastName} ${record.firstName}`}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm text-muted">
          {record.programName}, promotion {record.graduationYear}. Le diplôme lui-même ne se modifie
          pas.
        </p>
        <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
          <Field
            label="E-mail"
            type="email"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            error={fieldError(error, 'email')}
          />
          <Field
            label="Téléphone"
            value={form.phone}
            onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            error={fieldError(error, 'phone')}
          />
          <Field
            label="Mention"
            value={form.mention}
            onChange={(e) => setForm((f) => ({ ...f, mention: e.target.value }))}
            error={fieldError(error, 'mention')}
          />
        </fieldset>
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Annuler
          </Button>
          <Button type="submit" loading={saving}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Import des anciens d'avant EDUCORE : fichier modèle, envoi, compte rendu ligne par ligne. */
function ImportDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AlumniImportResult | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!file) {
      setError('Choisissez le fichier à importer.');
      return;
    }
    setBusy(true);
    setError(null);
    const data = new FormData();
    data.set('file', file);
    const res = await apiForm<AlumniImportResult>('/alumni/records/import', data);
    setBusy(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    setResult(res.data);
    toast.success(`${res.data.created} ancien(s) importé(s).`);
    onDone();
  }

  return (
    <Dialog open onClose={onClose} title="Importer des anciens" wide>
      {result ? (
        <div className="space-y-4">
          <Alert tone={result.errors.length ? 'warning' : 'success'}>
            {result.created} fiche(s) créée(s), {result.duplicates} doublon(s) ignoré(s),{' '}
            {result.errors.length} ligne(s) en erreur.
          </Alert>
          {result.errors.length > 0 && (
            <ul className="max-h-64 list-disc overflow-y-auto pl-5 text-sm text-navy">
              {result.errors.map((e) => (
                <li key={e.line}>
                  Ligne {e.line} : {e.message}
                </li>
              ))}
            </ul>
          )}
          <div className="flex justify-end">
            <Button onClick={onClose}>Fermer</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <p className="text-sm text-navy">
            Pour les diplômés d’avant EDUCORE : nom, prénom, formation, année du diplôme, et si
            possible matricule, e-mail et téléphone. Les lignes déjà présentes (même nom, formation
            et année) sont ignorées.
          </p>
          <Button
            type="button"
            variant="secondary"
            icon={<FileDown className="size-4" />}
            onClick={async () => {
              const res = await downloadFile('/alumni/records/import/template');
              if (!res.ok) setError(res.error.message);
            }}
          >
            Télécharger le fichier modèle
          </Button>
          <div className="space-y-1.5">
            <label htmlFor="alumni-file" className="block text-sm font-medium text-navy">
              Fichier rempli (Excel ou CSV) *
            </label>
            <input
              id="alumni-file"
              type="file"
              accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="block w-full text-sm text-navy file:mr-3 file:rounded-lg file:border-0 file:bg-primary-light file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary"
            />
            <p className="text-sm text-muted">5 Mo et 2 000 lignes au plus.</p>
          </div>
          {error && <Alert tone="error">{error}</Alert>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
              Annuler
            </Button>
            <Button type="submit" loading={busy} icon={<Upload className="size-4" />}>
              Importer
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

/** Registre des diplômés : recherche, filtres, export, import, corrections. */
export function AlumniRecords() {
  const toast = useToast();
  const overview = useAlumniOverview();
  const [programId, setProgramId] = useState('');
  const [year, setYear] = useState('');
  const [source, setSource] = useState('');
  const [editing, setEditing] = useState<AlumniRecordDto | null>(null);
  const [removing, setRemoving] = useState<AlumniRecordDto | null>(null);
  const [importing, setImporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  async function remove() {
    if (!removing) return;
    setBusy(true);
    const res = await apiFetch(`/alumni/records/${removing.id}`, { method: 'DELETE' });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Fiche retirée.');
    setRemoving(null);
    reload();
  }

  const columns: DataColumn<AlumniRecordDto>[] = [
    {
      key: 'name',
      header: 'Diplômé',
      render: (r) => (
        <div>
          <p className="font-medium text-navy">
            {r.lastName} {r.firstName}
          </p>
          <p className="text-xs text-muted">{r.matricule ?? 'Sans matricule'}</p>
        </div>
      ),
    },
    {
      key: 'program',
      header: 'Formation',
      render: (r) => (
        <div>
          <p className="text-navy">{r.programName}</p>
          <p className="text-xs text-muted">
            Promotion {r.graduationYear}
            {r.mention ? ` · ${r.mention}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      render: (r) => (
        <div className="text-xs">
          <p className="text-navy">{r.email ?? '—'}</p>
          {r.phone && <p className="text-muted">{r.phone}</p>}
        </div>
      ),
    },
    {
      key: 'space',
      header: 'Espace anciens',
      render: (r) =>
        r.hasProfile ? (
          <Badge tone="success">Profil rempli</Badge>
        ) : r.hasAccount ? (
          <Badge tone="info">Compte actif</Badge>
        ) : (
          <Badge>Sans compte</Badge>
        ),
    },
    {
      key: 'source',
      header: 'Origine',
      render: (r) => ALUMNI_SOURCE_LABELS[r.source],
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button
            size="sm"
            variant="subtle"
            icon={<Pencil className="size-4" />}
            aria-label={`Modifier ${r.lastName} ${r.firstName}`}
            onClick={(e) => {
              e.stopPropagation();
              setEditing(r);
            }}
          />
          {r.source === 'import' && (
            <Button
              size="sm"
              variant="subtle"
              icon={<Trash2 className="size-4" />}
              aria-label={`Retirer ${r.lastName} ${r.firstName}`}
              onClick={(e) => {
                e.stopPropagation();
                setRemoving(r);
              }}
            />
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <DataTable
        endpoint="/alumni/records"
        exportPath="/alumni/records/export"
        columns={columns}
        params={{
          programId: programId || undefined,
          year: year || undefined,
          source: source || undefined,
        }}
        reloadKey={reloadKey}
        unit="diplômé(s)"
        searchPlaceholder="Nom, matricule, e-mail, formation…"
        filters={
          <>
            <FilterSelect label="Formation" value={programId} onChange={setProgramId}>
              <option value="">Toutes les formations</option>
              {overview.data?.programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect label="Promotion" value={year} onChange={setYear}>
              <option value="">Toutes les promotions</option>
              {overview.data?.years.map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect label="Origine" value={source} onChange={setSource}>
              <option value="">Toutes les origines</option>
              {ALUMNI_SOURCES.map((s) => (
                <option key={s} value={s}>
                  {ALUMNI_SOURCE_LABELS[s]}
                </option>
              ))}
            </FilterSelect>
          </>
        }
        actions={
          <Button
            variant="secondary"
            icon={<Upload className="size-4" />}
            onClick={() => setImporting(true)}
          >
            Importer des anciens
          </Button>
        }
        empty={{
          icon: <GraduationCap className="size-6" />,
          title: 'Aucun diplômé',
          description:
            'Confirmez les diplômés dans « À diplômer », ou importez les anciens d’avant EDUCORE.',
        }}
      />
      {editing && (
        <RecordDialog
          record={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
      {importing && (
        <ImportDialog
          onClose={() => setImporting(false)}
          onDone={() => {
            reload();
            overview.reload();
          }}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        title="Retirer cette fiche importée ?"
        message={
          <p>
            {removing?.lastName} {removing?.firstName} ({removing?.programName},{' '}
            {removing?.graduationYear}) sera retiré du registre. À utiliser pour corriger une erreur
            d’import.
          </p>
        }
        confirmLabel="Retirer"
        danger
        loading={busy}
        onConfirm={remove}
        onClose={() => setRemoving(null)}
      />
    </>
  );
}
