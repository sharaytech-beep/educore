'use client';

import { CreditCard, Printer } from 'lucide-react';
import type { GeneratedDocumentDto, PaginatedResult, StudentListItem } from '@educore/validation';
import { useEffect, useState } from 'react';
import { usePrograms, useClasses, useYearOptions } from '@/components/students/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select';
import { Card } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, type ApiError } from '@/lib/api-client';
import { downloadFile } from '@/lib/download';

/**
 * Cartes d'étudiant : toute une classe (une carte numérotée et vérifiable par étudiant actif, un seul PDF) ou un
 * seul étudiant de la classe. PDF A6 à imprimer en recto verso, une carte = deux pages (D-99).
 */
export function CardsBatch() {
  const toast = useToast();
  const { years, selected } = useYearOptions();
  const programs = usePrograms();
  const [academicYearId, setYear] = useState('');
  const [programId, setProgram] = useState('');
  const [classId, setClass] = useState('');
  const [studentId, setStudent] = useState('');
  const [students, setStudents] = useState<StudentListItem[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const yearId = academicYearId || selected?.id || '';
  const classes = useClasses(yearId, programId);
  const klass = classes.find((c) => c.id === classId);

  // Étudiants actifs de la classe, pour la carte d'une seule personne.
  useEffect(() => {
    setStudent('');
    setStudents([]);
    if (!classId || !yearId) return;
    let live = true;
    void apiFetch<PaginatedResult<StudentListItem>>(
      `/students?classId=${classId}&academicYearId=${yearId}&status=active&pageSize=100&sort=lastName`,
    ).then((r) => {
      if (live && r.ok) setStudents(r.data.data);
    });
    return () => {
      live = false;
    };
  }, [classId, yearId]);

  async function generate() {
    if (!classId) return;
    setBusy(true);
    setError(null);
    if (studentId) {
      const issued = await apiFetch<GeneratedDocumentDto>(`/students/${studentId}/card`, {
        method: 'POST',
        body: { classId },
      });
      const file = issued.ok ? await downloadFile(`/documents/${issued.data.id}/file`) : issued;
      setBusy(false);
      if (!file.ok) {
        setError(file.error);
        return;
      }
      const s = students.find((x) => x.id === studentId);
      toast.success(
        `Carte de ${s ? `${s.lastName} ${s.firstName}` : 'l’étudiant'} générée et enregistrée au registre.`,
      );
      return;
    }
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
      title="Cartes d’étudiant"
      description="Toute une classe ou un seul étudiant. Chaque carte est valable jusqu’à la fin de l’année académique ; elle se génère aussi depuis la fiche de l’étudiant."
      className="space-y-5"
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
        <SelectField
          label="Étudiant"
          value={studentId}
          disabled={!classId}
          onChange={(e) => setStudent(e.target.value)}
        >
          <option value="">Toute la classe</option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.lastName.toUpperCase()} {s.firstName} — {s.matricule}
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
          {studentId ? 'Générer la carte (PDF)' : 'Générer les cartes de la classe (PDF)'}
        </Button>
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <CreditCard className="size-4" aria-hidden />
          Format A6 (105 × 148 mm), à imprimer en recto verso : recto avec photo, verso à tamponner.
        </p>
      </div>
    </Card>
  );
}
