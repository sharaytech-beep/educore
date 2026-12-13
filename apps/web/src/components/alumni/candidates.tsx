'use client';

import {
  STUDENT_STATUS_LABELS,
  type GraduateConfirmResult,
  type GraduationCandidateDto,
  type StudentStatus,
} from '@educore/validation';
import { CheckCheck, UserCheck } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Table, THead, Th, Td, Tr } from '@/components/ui/table';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

const keyOf = (c: GraduationCandidateDto) => `${c.studentId}|${c.programId}`;

/**
 * « À diplômer » : admis au dernier niveau (délibération annuelle publiée) et dossiers passés « diplômé » à la
 * main. Tout est coché par défaut ; la scolarité décoche un nom si besoin, puis confirme.
 */
export function GraduationCandidates() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<GraduationCandidateDto[]>('/alumni/candidates');
  const [unchecked, setUnchecked] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<GraduateConfirmResult | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const groups = useMemo(() => {
    const map = new Map<string, GraduationCandidateDto[]>();
    for (const c of data ?? []) {
      const k = `${c.programName} — promotion ${c.graduationYear}`;
      map.set(k, [...(map.get(k) ?? []), c]);
    }
    return [...map.entries()];
  }, [data]);
  const selectable = (data ?? []).filter((c) => !c.blocked);
  const selected = selectable.filter((c) => !unchecked.has(keyOf(c)));
  const names = new Map((data ?? []).map((c) => [c.studentId, `${c.lastName} ${c.firstName}`]));

  const toggle = (c: GraduationCandidateDto) =>
    setUnchecked((prev) => {
      const next = new Set(prev);
      if (next.has(keyOf(c))) next.delete(keyOf(c));
      else next.add(keyOf(c));
      return next;
    });

  async function confirm() {
    setBusy(true);
    setFailure(null);
    const res = await apiFetch<GraduateConfirmResult>('/alumni/candidates/confirm', {
      method: 'POST',
      body: { items: selected.map((c) => ({ studentId: c.studentId, programId: c.programId })) },
    });
    setBusy(false);
    if (!res.ok) {
      setFailure(res.error.message);
      return;
    }
    setConfirming(false);
    setResult(res.data);
    setUnchecked(new Set());
    toast.success(`${res.data.graduated} diplômé(s) enregistré(s).`);
    reload();
  }

  if (loading && !data) return <Loading />;
  if (error) return <LoadError message={error.message} onRetry={reload} />;

  return (
    <div className="space-y-6">
      {result && (
        <Alert tone={result.skipped.length ? 'warning' : 'success'}>
          <p className="font-medium">{result.graduated} diplômé(s) enregistré(s).</p>
          {result.skipped.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {result.skipped.map((s) => (
                <li key={s.studentId}>
                  {names.get(s.studentId) ?? 'Étudiant'} : {s.reason}
                </li>
              ))}
            </ul>
          )}
        </Alert>
      )}
      {!data || data.length === 0 ? (
        <Card>
          <EmptyState title="Personne à diplômer" icon={<UserCheck className="size-5" />}>
            Les admis apparaîtront ici après la publication des résultats annuels du dernier niveau
            d’une formation.
          </EmptyState>
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-5 py-4 shadow-card">
            <p className="text-sm text-navy">
              <span className="font-semibold">{selected.length}</span> étudiant(s) coché(s) sur{' '}
              {selectable.length}. Le dossier passera « diplômé » et ses inscriptions en cours
              seront closes.
            </p>
            <Button
              icon={<CheckCheck className="size-4" />}
              disabled={selected.length === 0}
              onClick={() => setConfirming(true)}
            >
              Confirmer les diplômés
            </Button>
          </div>
          {groups.map(([title, rows]) => (
            <Card key={title} title={title}>
              <Table>
                <THead>
                  <Tr>
                    <Th className="w-10">
                      <span className="sr-only">Diplômer</span>
                    </Th>
                    <Th>Étudiant</Th>
                    <Th>Origine</Th>
                    <Th>Mention</Th>
                    <Th>Dossier</Th>
                  </Tr>
                </THead>
                <tbody>
                  {rows.map((c) => (
                    <Tr key={keyOf(c)} muted={c.blocked}>
                      <Td>
                        <input
                          type="checkbox"
                          aria-label={`Diplômer ${c.lastName} ${c.firstName}`}
                          className="size-4 accent-primary"
                          checked={!c.blocked && !unchecked.has(keyOf(c))}
                          disabled={c.blocked}
                          onChange={() => toggle(c)}
                        />
                      </Td>
                      <Td>
                        <Link
                          href={`/etudiants/${c.studentId}`}
                          className="font-medium text-navy hover:text-primary"
                        >
                          {c.lastName} {c.firstName}
                        </Link>
                        <span className="block text-xs text-muted">{c.matricule}</span>
                      </Td>
                      <Td>
                        {c.source === 'deliberation'
                          ? 'Admis en délibération'
                          : 'Dossier « diplômé »'}
                      </Td>
                      <Td>{c.mention ?? '—'}</Td>
                      <Td>
                        {c.blocked ? (
                          <Badge tone="warning">
                            {STUDENT_STATUS_LABELS[c.studentStatus as StudentStatus] ??
                              c.studentStatus}{' '}
                            : à régulariser
                          </Badge>
                        ) : (
                          <Badge tone="success">Prêt</Badge>
                        )}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          ))}
        </>
      )}
      <ConfirmDialog
        open={confirming}
        title="Confirmer les diplômés"
        message={
          <p>
            {selected.length} étudiant(s) passeront « diplômé ». Leur compte reste actif pour
            l’espace anciens. Cette action ne s’annule pas.
          </p>
        }
        confirmLabel="Confirmer"
        loading={busy}
        error={failure ? <Alert tone="error">{failure}</Alert> : undefined}
        onConfirm={confirm}
        onClose={() => setConfirming(false)}
      />
    </div>
  );
}
