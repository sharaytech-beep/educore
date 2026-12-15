'use client';

import type { CurriculumLabelsResultDto } from '@educore/validation';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Table, THead, Td, Th, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiForm } from '@/lib/api-client';

/**
 * Intitulés des UE et matières d'une formation, toutes années (D-102) : télécharger le fichier, compléter la
 * colonne « Intitulé », le déposer, vérifier l'aperçu, enregistrer.
 */
export function CurriculumLabelsDialog({
  open,
  onClose,
  programId,
  programName,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  programId: string;
  programName: string;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<CurriculumLabelsResultDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function close() {
    setFile(null);
    setPreview(null);
    setError(null);
    onClose();
  }

  async function send(apply: boolean) {
    if (!file) return;
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.append('file', file);
    form.append('apply', apply ? 'true' : 'false');
    const res = await apiForm<CurriculumLabelsResultDto>(`/programs/${programId}/labels`, form);
    setBusy(false);
    if (!res.ok) return setError(res.error.message);
    if (!apply) return setPreview(res.data);
    toast.success(
      `${res.data.changes.length} UE ou matière(s) mise(s) à jour pour toutes les années de la formation.`,
    );
    onSaved();
    close();
  }

  return (
    <Dialog open={open} onClose={close} title={`Intitulés — ${programName}`} wide>
      <div className="space-y-4">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-navy">
          <li>
            Téléchargez la liste des UE et matières de la formation, toutes années confondues.
          </li>
          <li>
            Complétez la colonne « Intitulé » (une case vide ne change rien). La colonne « Nouveau
            code » propose le vrai code des UE importées avec un simple numéro : videz-la pour le
            garder.
          </li>
          <li>Déposez le fichier, vérifiez l’aperçu puis enregistrez.</li>
        </ol>
        <a
          href={`/api/v1/programs/${programId}/labels`}
          className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
        >
          <Download className="size-4" />
          Télécharger la liste à compléter (.xlsx)
        </a>

        <div className="space-y-1.5">
          <label htmlFor="labels-file" className="block text-sm font-medium text-navy">
            Fichier complété (.xlsx)
          </label>
          <input
            id="labels-file"
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setPreview(null);
              setError(null);
            }}
            className="block w-full text-sm"
          />
        </div>

        {error && <Alert tone="error">{error}</Alert>}

        {preview && (
          <div className="space-y-3">
            {preview.changes.length === 0 ? (
              <Alert tone="info">
                Aucun intitulé à changer
                {preview.unchanged > 0 ? ` (${preview.unchanged} déjà à jour)` : ''}.
              </Alert>
            ) : (
              <div className="max-h-80 overflow-auto rounded-lg ring-1 ring-line">
                <Table>
                  <THead>
                    <Tr>
                      <Th>Code</Th>
                      <Th>Niveau · semestre</Th>
                      <Th>Intitulé actuel</Th>
                      <Th>Nouvel intitulé</Th>
                    </Tr>
                  </THead>
                  <tbody>
                    {preview.changes.map((c) => (
                      <Tr key={`${c.kind}-${c.code}-${c.after}-${c.codeAfter ?? ''}`}>
                        <Td>
                          <span className="font-medium">
                            {c.code}
                            {c.codeAfter ? ` → ${c.codeAfter}` : ''}
                          </span>
                          <span className="block text-xs text-muted">
                            {c.kind === 'unit' ? 'UE' : 'Matière'}
                            {c.occurrences > 1 ? ` · ${c.occurrences} années` : ''}
                          </span>
                        </Td>
                        <Td>
                          {c.level} · S{c.periodIndex}
                        </Td>
                        <Td className="text-muted">{c.before}</Td>
                        <Td className="font-medium">{c.after}</Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            )}
            {preview.unknownCodes.length > 0 && (
              <Alert tone="warning">
                Codes absents des maquettes de la formation, ignorés :{' '}
                {preview.unknownCodes.join(', ')}.
              </Alert>
            )}
            {preview.stillUnnamed > 0 && (
              <Alert tone="warning">
                {preview.stillUnnamed} UE ou matière(s) resteront sans intitulé : complétez-les plus
                tard avec le même fichier.
              </Alert>
            )}
            <Alert tone="info">
              Les relevés et attestations déjà émis gardent les anciens intitulés : révoquez-les
              dans « Documents » puis émettez-les à nouveau.
            </Alert>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={close}>
            Fermer
          </Button>
          {preview && preview.changes.length > 0 ? (
            <Button onClick={() => void send(true)} loading={busy}>
              Enregistrer les intitulés
            </Button>
          ) : (
            <Button onClick={() => void send(false)} loading={busy} disabled={!file}>
              Vérifier le fichier
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
