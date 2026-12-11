'use client';

import { PAYMENT_INTENT_STATUS_LABELS, type PaymentIntentDto } from '@educore/validation';
import { formatFcfa } from '@educore/shared';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { apiFetch, type ApiError } from '@/lib/api-client';

const POLL_MS = 3000;
const MAX_POLLS = 40;

/**
 * Retour de la page de l'opérateur. Le paramètre `issue` de l'adresse n'est jamais cru : l'état vient du serveur,
 * qui interroge l'opérateur tant que la confirmation (webhook signé) n'est pas arrivée.
 */
export function PaymentReturn({ id }: { id: string | null }) {
  const [intent, setIntent] = useState<PaymentIntentDto | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [polls, setPolls] = useState(0);

  useEffect(() => {
    if (!id) return;
    if (intent && intent.status !== 'pending') return;
    if (polls >= MAX_POLLS) return;
    const t = setTimeout(
      () => {
        void apiFetch<PaymentIntentDto>(`/payment-intents/${id}`).then((r) => {
          if (r.ok) {
            setIntent(r.data);
            setError(null);
          } else setError(r.error);
          setPolls((n) => n + 1);
        });
      },
      polls === 0 ? 0 : POLL_MS,
    );
    return () => clearTimeout(t);
  }, [id, intent, polls]);

  if (!id) return <Alert tone="error">Lien de retour incomplet : paiement non précisé.</Alert>;
  if (!intent && error) {
    return <LoadError message={error.message} onRetry={() => setPolls(0)} />;
  }
  if (!intent) return <Loading label="Vérification du paiement…" />;

  const icon =
    intent.status === 'succeeded' ? (
      <CheckCircle2 className="size-10 text-success" />
    ) : intent.status === 'pending' ? (
      <Clock className="size-10 text-warning" />
    ) : (
      <XCircle className="size-10 text-danger" />
    );
  return (
    <div className="mx-auto max-w-lg py-8">
      <Card>
        <div className="flex flex-col items-center gap-3 text-center">
          {icon}
          <h1 className="text-xl font-semibold text-navy">
            {PAYMENT_INTENT_STATUS_LABELS[intent.status]}
          </h1>
          <p className="text-sm text-muted">
            {formatFcfa(intent.amount)} · facture {intent.invoiceNumber ?? '—'}
          </p>
          {intent.status === 'pending' &&
            (polls >= MAX_POLLS ? (
              <p className="text-sm text-navy">
                La confirmation de l’opérateur tarde. Le paiement sera enregistré dès sa réception ;
                vous pouvez fermer cette page.
              </p>
            ) : (
              <p className="text-sm text-navy">En attente de la confirmation de l’opérateur…</p>
            ))}
          {intent.status === 'succeeded' && intent.paymentReference && (
            <p className="text-sm text-navy">
              Reçu <b>{intent.paymentReference}</b> établi.
            </p>
          )}
          {intent.failureReason && <p className="text-sm text-danger">{intent.failureReason}</p>}
          <div className="flex flex-wrap justify-center gap-3 pt-2 text-sm">
            {intent.paymentId && (
              <Link
                href={`/finances/paiements/${intent.paymentId}`}
                className="text-primary hover:underline"
              >
                Voir le paiement
              </Link>
            )}
            <Link
              href={`/finances/factures/${intent.invoiceId}`}
              className="text-primary hover:underline"
            >
              Retour à la facture
            </Link>
          </div>
        </div>
      </Card>
    </div>
  );
}
