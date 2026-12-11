'use client';

import { CreditCard, Printer } from 'lucide-react';
import { useState } from 'react';
import { usePrograms, useClasses, useYearOptions } from '@/components/students/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select';
import { Card } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import type { ApiError } from '@/lib/api-client';
import { downloadFile } from '@/lib/download';

/**
 * Cartes d'étudiant d'une classe : chaque étudiant actif reçoit une carte numérotée et vérifiable (QR), puis la
 * planche A4 (10 cartes par page, repères de coupe) est téléchargée pour l'impression.
 */
export function CardsBatch() {
  const toast = useToast();
  const { years, selected } = useYearOptions();
  const programs = usePrograms();
  const [academicYearId, setYear] = useState('');
  const [programId, setProgram] = useState('');
  const [classId, setClass] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const yearId = academicYearId || selected?.id || '';
  const classes = useClasses(yearId, programId);
  const klass = classes.find((c) => c.id === classId);

  async function generate() {
    if (!classId) return;
    setBusy(true);
    setError(null);
    const result = await downloadFile('/cards/batch', { method: 'POST', body: { classId } });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(`Cartes de ${klass?.name ?? 'la classe'} générées et enregistrées au registre.`);
  }

  return (
    <Card
      title="Cartes d’une classe"
      description="Une carte par étudiant actif de la classe, valable jusqu’à la fin de l’année académique. Une carte isolée se génère depuis la fiche de l’étudiant."
      className="space-y-5"
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          label="Année académique"
          value={yearId}
          onChange={(e) => {
            setYear(e.target.value);
            setClass('');
          }}
        >
          {years.map((y) => (
            <option key={y.id} value={y.id}>
              {y.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Formation"
          value={programId}
          onChange={(e) => {
            setProgram(e.target.value);
            setClass('');
          }}
        >
          <option value="">Toutes</option>
          {programs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </SelectField>
        <SelectField label="Classe *" value={classId} onChange={(e) => setClass(e.target.value)}>
          <option value="">Choisir une classe…</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.campusName ? ` — ${c.campusName}` : ''}
            </option>
          ))}
        </SelectField>
      </div>
      {error && <Alert tone="error">{error.message}</Alert>}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          icon={<Printer className="size-4" />}
          disabled={!classId}
          loading={busy}
          onClick={() => void generate()}
        >
          Générer la planche (PDF)
        </Button>
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <CreditCard className="size-4" aria-hidden />
          Format carte bancaire (CR80, 85,6 × 54 mm), recto avec photo et QR de vérification.
        </p>
      </div>
    </Card>
  );
}
