'use client';

import {
  PROGRAM_FORMAT_PRESETS,
  type AcademicYearOption,
  type ProgramImportResultDto,
} from '@educore/validation';
import { Download, FileUp } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Table, THead, Td, Th, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiForm } from '@/lib/api-client';
import { downloadFile } from '@/lib/download';

const STATUS = {
  create: { label: 'À créer', tone: 'success' },
  exists: { label: 'Déjà enregistrée, ignorée', tone: 'neutral' },
  error: { label: 'À corriger', tone: 'danger' },
} as const;

/** Import Excel des filières : modèle, aperçu dès le choix du fichier, puis enregistrement. */
export function ProgramsImportDialog({
  open,
  onClose,
  year,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  /** Année des classes créées ; absente ou clôturée : filières et niveaux seulement. */
  year: AcademicYearOption | undefined;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ProgramImportResultDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const count = (status: keyof typeof STATUS) =>
    preview?.rows.filter((r) => r.status === status).length ?? 0;

  function close() {
    setFile(null);
    setPreview(null);
    setError(null);
    onClose();
  }

  async function send(target: File, apply: boolean) {
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.append('apply', String(apply));
    if (year) form.append('academicYearId', year.id);
    form.append('file', target);
    const res = await apiForm<ProgramImportResultDto>('/programs/import', form);
    setBusy(false);
    if (!res.ok) return setError(res.error.message);
    if (!apply) return setPreview(res.data);
    toast.success(
      `${res.data.created} filière(s) et ${res.data.classesCreated} classe(s) créée(s).`,
    );
    onSaved();
    close();
  }

  async function template() {
    const res = await downloadFile('/programs/import/template');
    if (!res.ok) toast.error(res.error.message);
  }

  return (
    <Dialog open={open} onClose={close} title="Importer des filières (Excel)" wide>
      <div className="space-y-5">
        <div className="space-y-2">
          <p className="text-sm font-semibold text-navy">1. Remplissez le modèle</p>
          <p className="text-sm text-muted">
            Une ligne par filière : son nom et son type (licence, 10 mois…). Les niveaux
            {year ? ` et les classes de ${year.name}` : ''} sont créés automatiquement.
          </p>
          <Button
            variant="secondary"
            size="sm"
            icon={<Download className="size-4" />}
            onClick={() => void template()}
          >
            Télécharger le modèle Excel
          </Button>
        </div>
        <div className="space-y-2">
          <label htmlFor="programs-file" className="block text-sm font-semibold text-navy">
            2. Choisissez le fichier rempli
          </label>
          <input
            id="programs-file"
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => {
              const next = e.target.files?.[0] ?? null;
              setFile(next);
              setPreview(null);
              setError(null);
              if (next) void send(next, false);
            }}
            className="block w-full text-sm text-navy file:mr-3 file:rounded-md file:border-0 file:bg-surface file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary"
          />
        </div>
        {error && <Alert tone="error">{error}</Alert>}
        {preview && (
          <div className="space-y-3">
            <p className="text-sm font-semibold text-navy">3. Vérifiez puis enregistrez</p>
            {count('error') > 0 && (
              <Alert tone="warning">
                {count('error')} ligne(s) à corriger dans le fichier. Rien ne sera enregistré tant
                qu’il reste une erreur.
              </Alert>
            )}
            <div className="max-h-80 overflow-auto rounded-lg ring-1 ring-line">
              <Table>
                <THead>
                  <Tr>
                    <Th>Filière</Th>
                    <Th>Code</Th>
                    <Th>Type</Th>
                    <Th align="right">Classes</Th>
                    <Th>Résultat</Th>
                  </Tr>
                </THead>
                <tbody>
                  {preview.rows.map((r) => (
                    <Tr key={r.line}>
                      <Td>{r.name || `Ligne ${r.line}`}</Td>
                      <Td>{r.code || '—'}</Td>
                      <Td>{r.format ? PROGRAM_FORMAT_PRESETS[r.format].label : '—'}</Td>
                      <Td align="right">{r.status === 'create' ? r.classes : '—'}</Td>
                      <Td>
                        <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge>
                        {r.errors.map((e) => (
                          <p key={e} className="mt-1 text-xs text-danger">
                            Ligne {r.line} : {e}
                          </p>
                        ))}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </div>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={close}>
            Annuler
          </Button>
          <Button
            icon={<FileUp className="size-4" />}
            loading={busy}
            disabled={!file || !preview || count('error') > 0 || count('create') === 0}
            onClick={() => file && void send(file, true)}
          >
            {count('create') > 0 ? `Créer ${count('create')} filière(s)` : 'Créer les filières'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
