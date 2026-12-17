'use client';

import type { ImportMode, ImportPreview, ImportResult, ImportRowReport } from '@educore/validation';
import { Download, Eye, FileUp } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select';
import { Card } from '@/components/ui/states';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiForm } from '@/lib/api-client';
import { downloadFile } from '@/lib/download';
import { useClasses, useYearOptions } from './shared';

/** Import d'une liste d'étudiants : modèle, aperçu ligne par ligne, puis import tout ou rien ou ligne par ligne. */
export function StudentsImport() {
  const toast = useToast();
  const { years, selected } = useYearOptions();
  const params = useSearchParams();
  const [yearId, setYearId] = useState(params.get('annee') ?? '');
  const [classId, setClassId] = useState(params.get('classe') ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<ImportMode>('all_or_nothing');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [rows, setRows] = useState<ImportRowReport[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'preview' | 'import' | null>(null);
  const academicYearId = yearId || selected?.id || '';
  const classes = useClasses(academicYearId);

  function form() {
    const data = new FormData();
    if (academicYearId) data.append('academicYearId', academicYearId);
    if (classId) data.append('classId', classId);
    data.append('mode', mode);
    data.append('file', file!);
    return data;
  }

  async function runPreview() {
    setBusy('preview');
    setError(null);
    setResult(null);
    const res = await apiForm<ImportPreview>('/students/import/preview', form());
    setBusy(null);
    if (!res.ok) return setError(res.error.message);
    setPreview(res.data);
    setRows(res.data.rows);
  }

  async function runImport() {
    setBusy('import');
    setError(null);
    const res = await apiForm<ImportResult>('/students/import', form());
    setBusy(null);
    if (!res.ok) {
      setError(res.error.message);
      const details = res.error.details as unknown as { rows?: ImportRowReport[] } | undefined;
      if (details?.rows) setRows(details.rows);
      return;
    }
    setResult(res.data);
    setRows(res.data.rows);
    setPreview(null);
    toast.success(`${res.data.created} dossier(s) créé(s).`);
  }

  async function template() {
    const res = await downloadFile('/students/import/template');
    if (!res.ok) toast.error(res.error.message);
  }

  return (
    <div className="space-y-6">
      <Card
        title="Importer une liste d’étudiants"
        description="Remplissez le modèle Excel (une ligne par étudiant). Choisissez leur classe ici, ou indiquez son code dans le fichier si la liste mélange plusieurs classes."
        actions={
          <Button
            variant="secondary"
            icon={<Download className="size-4" />}
            onClick={() => void template()}
          >
            Télécharger le modèle
          </Button>
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          <SelectField
            label="Année des inscriptions"
            value={academicYearId}
            onChange={(e) => {
              setYearId(e.target.value);
              setClassId('');
              setPreview(null);
            }}
          >
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Classe des étudiants"
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value);
              setPreview(null);
            }}
            hint="Pour toutes les lignes sans « Code de la classe »."
          >
            <option value="">Indiquée dans le fichier</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-navy">Fichier (.xlsx ou .csv)</span>
            <input
              type="file"
              accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setPreview(null);
                setResult(null);
                setRows([]);
              }}
              className="block w-full text-sm text-navy file:mr-3 file:rounded-md file:border-0 file:bg-surface file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary"
            />
          </div>
          <SelectField
            label="Mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as ImportMode)}
          >
            <option value="all_or_nothing">Tout ou rien (aucune ligne si une erreur)</option>
            <option value="row_by_row">Ligne par ligne (les lignes en erreur sont ignorées)</option>
          </SelectField>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            variant="secondary"
            loading={busy === 'preview'}
            disabled={!file}
            icon={<Eye className="size-4" />}
            onClick={() => void runPreview()}
          >
            Vérifier le fichier
          </Button>
          <Button
            loading={busy === 'import'}
            disabled={!file || !preview || preview.valid === 0}
            icon={<FileUp className="size-4" />}
            onClick={() => void runImport()}
          >
            Importer
          </Button>
        </div>
        {error && (
          <Alert tone="error" className="mt-4">
            {error}
          </Alert>
        )}
        {preview && (
          <Alert tone={preview.invalid > 0 ? 'warning' : 'success'} className="mt-4">
            {preview.total} ligne(s) : {preview.valid} prête(s) à importer, {preview.invalid} en
            erreur.
            {preview.invalid > 0 &&
              mode === 'all_or_nothing' &&
              ' Corrigez le fichier ou passez en mode « ligne par ligne ».'}
          </Alert>
        )}
        {result && (
          <Alert tone="success" className="mt-4">
            {result.created} dossier(s) créé(s), dont {result.enrolled} inscrit(s) ;{' '}
            {result.skipped} ligne(s) ignorée(s).
          </Alert>
        )}
      </Card>
      {rows.length > 0 && (
        <Card title="Rapport ligne par ligne">
          <Table>
            <THead>
              <tr>
                <Th>Ligne</Th>
                <Th>Étudiant</Th>
                <Th>Résultat</Th>
              </tr>
            </THead>
            <tbody>
              {rows.map((r) => (
                <Tr key={r.line}>
                  <Td className="tabular-nums">{r.line}</Td>
                  <Td>{r.name || '—'}</Td>
                  <Td>
                    {r.errors.length === 0 ? (
                      <Badge tone="success">{result ? 'Importée' : 'Valide'}</Badge>
                    ) : (
                      <ul className="space-y-0.5 text-sm text-danger">
                        {r.errors.map((e) => (
                          <li key={e}>{e}</li>
                        ))}
                      </ul>
                    )}
                    {r.duplicates.length > 0 && (
                      <p className="mt-1 text-xs text-muted">
                        Ressemble à : {r.duplicates.join(' ; ')}
                      </p>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}
    </div>
  );
}
