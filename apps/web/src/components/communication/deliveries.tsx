'use client';

import {
  DELIVERY_STATUSES,
  DELIVERY_STATUS_LABELS,
  EXTERNAL_CHANNELS,
  NOTIFICATION_CHANNEL_LABELS,
  type CommunicationSettingsDto,
  type DeliveryDto,
} from '@educore/validation';
import { RefreshCw, ScrollText } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { FilterSelect } from '@/components/ui/filter-select';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { ChannelBadge, DeliveryStatusBadge, dateTime } from './shared';

/** Journal des envois externes (e-mail, SMS, WhatsApp) : statut, tentatives, erreur, relance manuelle. */
export function DeliveriesLog() {
  const [status, setStatus] = useState('');
  const [channel, setChannel] = useState('');
  const [selected, setSelected] = useState<DeliveryDto | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const settings = useApi<CommunicationSettingsDto>('/communication/settings');
  const unavailable = (settings.data?.channels ?? []).filter((c) => !c.available);

  const columns: DataColumn<DeliveryDto>[] = [
    { key: 'createdAt', header: 'Créé le', render: (d) => dateTime(d.createdAt) },
    {
      key: 'recipient',
      header: 'Destinataire',
      render: (d) => (
        <div>
          <p className="text-navy">{d.recipientName ?? '—'}</p>
          <p className="text-xs text-muted">{d.address}</p>
        </div>
      ),
    },
    { key: 'channel', header: 'Canal', render: (d) => <ChannelBadge channel={d.channel} /> },
    {
      key: 'event',
      header: 'Événement',
      render: (d) => (
        <div>
          <p className="text-navy">{d.eventLabel}</p>
          {d.subject && <p className="max-w-xs truncate text-xs text-muted">{d.subject}</p>}
        </div>
      ),
    },
    { key: 'attempts', header: 'Tentatives', align: 'right', render: (d) => d.attempts },
    { key: 'status', header: 'Statut', render: (d) => <DeliveryStatusBadge status={d.status} /> },
  ];

  return (
    <div className="space-y-4">
      {unavailable.length > 0 && (
        <Alert tone="info">
          Canaux non configurés : {unavailable.map((c) => c.label).join(', ')}. Les envois prévus
          sur ces canaux sont marqués « Non envoyé ».
        </Alert>
      )}
      <DataTable<DeliveryDto>
        endpoint="/communication/deliveries"
        params={{ status: status || undefined, channel: channel || undefined }}
        columns={columns}
        unit="envoi(s)"
        searchPlaceholder="Destinataire, adresse, objet…"
        reloadKey={reloadKey}
        onRowClick={setSelected}
        filters={
          <>
            <FilterSelect label="Statut" value={status} onChange={setStatus}>
              <option value="">Tous les statuts</option>
              {DELIVERY_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {DELIVERY_STATUS_LABELS[s]}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect label="Canal" value={channel} onChange={setChannel}>
              <option value="">Tous les canaux</option>
              {EXTERNAL_CHANNELS.map((c) => (
                <option key={c} value={c}>
                  {NOTIFICATION_CHANNEL_LABELS[c]}
                </option>
              ))}
            </FilterSelect>
          </>
        }
        empty={{
          icon: <ScrollText className="size-5" />,
          title: 'Aucun envoi',
          description:
            'Les e-mails, SMS et messages WhatsApp envoyés par EDUCORE (relances, résultats, annonces…) apparaîtront ici.',
        }}
      />
      {selected && (
        <DeliveryDialog
          delivery={selected}
          onClose={() => setSelected(null)}
          onRetried={() => {
            setSelected(null);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}

function DeliveryDialog({
  delivery,
  onClose,
  onRetried,
}: {
  delivery: DeliveryDto;
  onClose: () => void;
  onRetried: () => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function retry() {
    setBusy(true);
    const result = await apiFetch(`/communication/deliveries/${delivery.id}/retry`, {
      method: 'POST',
    });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error.message);
      return;
    }
    toast.success('Envoi remis en file.');
    onRetried();
  }
  const rows: [string, React.ReactNode][] = [
    ['Destinataire', `${delivery.recipientName ?? '—'} · ${delivery.address}`],
    ['Canal', <ChannelBadge key="c" channel={delivery.channel} />],
    ['Événement', delivery.eventLabel],
    ['Statut', <DeliveryStatusBadge key="s" status={delivery.status} />],
    ['Tentatives', String(delivery.attempts)],
    ['Créé le', dateTime(delivery.createdAt)],
    ...(delivery.sentAt ? [['Envoyé le', dateTime(delivery.sentAt)] as [string, string]] : []),
    ...(delivery.nextAttemptAt
      ? [['Prochaine tentative', dateTime(delivery.nextAttemptAt)] as [string, string]]
      : []),
  ];
  return (
    <Dialog open onClose={onClose} title="Envoi" wide>
      <div className="space-y-4">
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt className="text-muted">{label}</dt>
              <dd className="text-right text-navy">{value}</dd>
            </div>
          ))}
        </dl>
        {delivery.lastError && (
          <Alert tone={delivery.status === 'skipped' ? 'info' : 'error'}>
            {delivery.lastError}
          </Alert>
        )}
        <div className="rounded-xl border border-line bg-surface p-4">
          {delivery.subject && <p className="mb-2 font-semibold text-navy">{delivery.subject}</p>}
          <p className="whitespace-pre-line text-sm text-navy">{delivery.body}</p>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Fermer
          </Button>
          {(delivery.status === 'failed' || delivery.status === 'skipped') && (
            <Button onClick={() => void retry()} loading={busy}>
              <RefreshCw className="size-4" aria-hidden /> Relancer l’envoi
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
