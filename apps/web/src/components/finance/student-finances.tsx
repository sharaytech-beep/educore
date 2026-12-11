'use client';

import {
  type FeeStructureDto,
  type InvoiceDetail,
  type PaginatedResult,
  type StudentDetail,
  type StudentFinanceDto,
} from '@educore/validation';
import { AlarmClock, FilePlus2, FileText, HandCoins, Receipt, Wallet } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { MoneyDisplay } from '@/components/ui/display';
import { KpiCard } from '@/components/ui/kpi-card';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { apiFetch, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { DiscountsTable } from './discounts';
import { InvoiceEditor } from './invoices';
import { PaymentDialog, PaymentStatusBadge } from './payments';
import { InvoiceStatusBadge, frDay } from './shared';

/** Facturation d'une inscription selon une grille (la plus précise par défaut) et un plan d'échéances. */
function FromStructureDialog({
  student,
  onClose,
  onSaved,
}: {
  student: StudentDetail;
  onClose: () => void;
  onSaved: (invoice: InvoiceDetail) => void;
}) {
  const enrollments = student.enrollments.filter((e) => e.status === 'active');
  const [enrollmentId, setEnrollmentId] = useState(enrollments[0]?.id ?? '');
  const enrollment = enrollments.find((e) => e.id === enrollmentId);
  const structures =
    useApi<PaginatedResult<FeeStructureDto>>(
      enrollment
        ? `/finance/fee-structures?pageSize=100&academicYearId=${enrollment.academicYearId}`
        : null,
    ).data?.data.filter((s) => s.active) ?? [];
  const [structureId, setStructureId] = useState('');
  const [planId, setPlanId] = useState('');
  const plans = structures.find((s) => s.id === structureId)?.plans ?? [];
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<InvoiceDetail>('/invoices/from-structure', {
      method: 'POST',
      body: { enrollmentId, structureId: structureId || null, planId: planId || null, issue: true },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved(result.data);
  }
  return (
    <Dialog open onClose={onClose} title="Facturer l’inscription">
      <div className="space-y-4">
        {enrollments.length === 0 ? (
          <Alert tone="warning">Aucune inscription active : inscrivez d’abord l’étudiant.</Alert>
        ) : (
          <>
            <SelectField
              label="Inscription *"
              value={enrollmentId}
              onChange={(e) => setEnrollmentId(e.target.value)}
            >
              {enrollments.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.academicYearName} — {e.programName} {e.levelName}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Grille tarifaire"
              value={structureId}
              onChange={(e) => {
                setStructureId(e.target.value);
                setPlanId('');
              }}
            >
              <option value="">La plus précise pour cette inscription</option>
              {structures.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </SelectField>
            {structureId && (
              <SelectField
                label="Plan d’échéances"
                value={planId}
                onChange={(e) => setPlanId(e.target.value)}
              >
                <option value="">Plan par défaut</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </SelectField>
            )}
            <p className="text-sm text-muted">
              La facture sera émise aussitôt, avec son numéro définitif.
            </p>
          </>
        )}
        {error && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button
            type="button"
            loading={busy}
            disabled={!enrollmentId}
            onClick={() => void submit()}
          >
            Facturer
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/** Onglet « Finances » de la fiche étudiant : soldes, factures, échéances et remises. */
export function StudentFinances({ student }: { student: StudentDetail }) {
  const router = useRouter();
  const canCreate = useCan('finance.invoice.create');
  const { data, error, loading, reload } = useApi<StudentFinanceDto>(
    `/students/${student.id}/finances`,
  );
  const canPay = useCan('finance.payment.create');
  const canReadPayments = useCan('finance.payment.read');
  const [dialog, setDialog] = useState<'structure' | 'manual' | 'pay' | null>(null);
  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  const open = (id: string) => router.push(`/finances/factures/${id}`);
  const upcoming = data.installments.filter((i) => i.remaining > 0);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Facturé"
          value={<MoneyDisplay amount={data.invoiced} />}
          icon={<Receipt className="size-5" />}
          tone="navy"
        />
        <KpiCard
          label="Avoirs et remises"
          value={<MoneyDisplay amount={data.credited} />}
          icon={<FileText className="size-5" />}
          tone="primary"
        />
        <KpiCard
          label="Reste dû"
          value={<MoneyDisplay amount={data.balance} />}
          icon={<Wallet className="size-5" />}
          tone="success"
        />
        <KpiCard
          label="En retard"
          value={<MoneyDisplay amount={data.overdue} />}
          icon={<AlarmClock className="size-5" />}
          tone="warning"
        />
      </div>

      <Card
        title="Factures et avoirs"
        actions={
          canCreate && (
            <>
              <Button variant="secondary" onClick={() => setDialog('manual')}>
                <FilePlus2 className="size-4" />
                Facture manuelle
              </Button>
              <Button onClick={() => setDialog('structure')}>
                <Receipt className="size-4" />
                Facturer l’inscription
              </Button>
            </>
          )
        }
      >
        {data.invoices.length === 0 ? (
          <EmptyState icon={<Receipt className="size-5" />} title="Aucune facture">
            Les factures sont établies à l’inscription selon la grille tarifaire applicable.
          </EmptyState>
        ) : (
          <Table>
            <THead>
              <Tr>
                <Th>Numéro</Th>
                <Th>Date</Th>
                <Th>Objet</Th>
                <Th align="right">Total</Th>
                <Th align="right">Reste dû</Th>
                <Th>Statut</Th>
              </Tr>
            </THead>
            <tbody>
              {data.invoices.map((i) => (
                <Tr key={i.id} className="cursor-pointer" onClick={() => open(i.id)}>
                  <Td className="font-medium text-primary">
                    {i.number ?? 'Brouillon'}
                    {i.kind === 'credit_note' && (
                      <span className="ml-1.5 text-xs text-muted">avoir</span>
                    )}
                  </Td>
                  <Td>{frDay(i.issueDate)}</Td>
                  <Td>
                    {i.label ?? '—'}
                    {i.thirdPartyName && (
                      <p className="text-xs text-muted">Payé par {i.thirdPartyName}</p>
                    )}
                  </Td>
                  <Td align="right">
                    <MoneyDisplay amount={i.total} />
                  </Td>
                  <Td align="right">
                    {i.kind === 'invoice' ? <MoneyDisplay amount={i.balance} /> : '—'}
                  </Td>
                  <Td>
                    <InvoiceStatusBadge status={i.status} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {upcoming.length > 0 && (
        <Card title="Échéances à venir et en retard">
          <Table>
            <THead>
              <Tr>
                <Th>Date limite</Th>
                <Th>Échéance</Th>
                <Th>Facture</Th>
                <Th align="right">Reste à payer</Th>
              </Tr>
            </THead>
            <tbody>
              {upcoming.map((i) => (
                <Tr key={i.id} className="cursor-pointer" onClick={() => open(i.invoiceId)}>
                  <Td className={i.overdue ? 'font-medium text-danger' : undefined}>
                    {frDay(i.dueDate)}
                    {i.overdue && ' · en retard'}
                  </Td>
                  <Td>{i.label}</Td>
                  <Td>{i.invoiceNumber}</Td>
                  <Td align="right">
                    <MoneyDisplay amount={i.remaining} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      {canReadPayments && (
        <Card
          title="Paiements"
          description={
            data.credit > 0
              ? `Trop-perçu disponible : ${data.credit.toLocaleString('fr-SN')} FCFA (à affecter ou à rembourser depuis le paiement).`
              : undefined
          }
          actions={
            canPay && (
              <Button onClick={() => setDialog('pay')}>
                <HandCoins className="size-4" />
                Enregistrer un paiement
              </Button>
            )
          }
        >
          {data.payments.length === 0 ? (
            <EmptyState icon={<Wallet className="size-5" />} title="Aucun paiement">
              Les paiements reçus au guichet ou en ligne apparaissent ici avec leur reçu.
            </EmptyState>
          ) : (
            <Table>
              <THead>
                <Tr>
                  <Th>Reçu</Th>
                  <Th>Date</Th>
                  <Th>Mode</Th>
                  <Th align="right">Montant</Th>
                  <Th align="right">Trop-perçu</Th>
                  <Th>Statut</Th>
                </Tr>
              </THead>
              <tbody>
                {data.payments.map((p) => (
                  <Tr
                    key={p.id}
                    className="cursor-pointer"
                    onClick={() => router.push(`/finances/paiements/${p.id}`)}
                  >
                    <Td className="font-medium text-primary">{p.reference}</Td>
                    <Td>{frDay(p.paidOn)}</Td>
                    <Td>{p.methodLabel}</Td>
                    <Td align="right">
                      <MoneyDisplay amount={p.amount} />
                    </Td>
                    <Td align="right">{p.credit > 0 ? <MoneyDisplay amount={p.credit} /> : '—'}</Td>
                    <Td>
                      <PaymentStatusBadge status={p.status} />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}

      {data.discounts.length > 0 && (
        <Card title="Remises et bourses">
          <DiscountsTable rows={data.discounts} onChanged={reload} />
        </Card>
      )}

      {dialog === 'structure' && (
        <FromStructureDialog
          student={student}
          onClose={() => setDialog(null)}
          onSaved={(inv) => open(inv.id)}
        />
      )}
      {dialog === 'pay' && (
        <PaymentDialog
          student={{
            id: student.id,
            label: `${student.lastName.toUpperCase()} ${student.firstName} — ${student.matricule}`,
          }}
          onClose={() => setDialog(null)}
          onSaved={(p) => router.push(`/finances/paiements/${p.id}`)}
        />
      )}
      {dialog === 'manual' && (
        <InvoiceEditor
          student={{
            id: student.id,
            label: `${student.lastName.toUpperCase()} ${student.firstName} — ${student.matricule}`,
          }}
          onClose={() => setDialog(null)}
          onSaved={(inv) => open(inv.id)}
        />
      )}
    </div>
  );
}
