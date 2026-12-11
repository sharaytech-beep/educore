'use client';

import {
  COMMUNICATION_GROUP_LABELS,
  NOTIFICATION_CHANNEL_LABELS,
  NOTIFICATION_CHANNELS,
  type CommunicationSettingsDto,
  type NotificationChannelKey,
  type PreferenceRowDto,
} from '@educore/validation';
import { CheckCircle2, Lock, Save, XCircle } from 'lucide-react';
import { useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { Switch } from '@/components/ui/switch';
import { LabeledSwitch } from './shared';
import { Table, Td, Th, THead } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

/** Réglages : signature et logo des e-mails, état des canaux (configurés par l'hébergeur dans l'environnement). */
export function CommunicationSettings() {
  const { data, error, loading, reload } =
    useApi<CommunicationSettingsDto>('/communication/settings');
  if (loading && !data) return <Loading />;
  if (error) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  return <SettingsForm key={JSON.stringify(data)} settings={data} />;
}

function SettingsForm({ settings }: { settings: CommunicationSettingsDto }) {
  const toast = useToast();
  const [signature, setSignature] = useState(settings.signature ?? '');
  const [includeLogo, setIncludeLogo] = useState(settings.includeLogo);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<CommunicationSettingsDto>('/communication/settings', {
      method: 'PUT',
      body: { signature: signature || null, includeLogo },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success('Réglages enregistrés.');
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title="E-mails" description="Ajoutés à tous les e-mails envoyés par l’établissement.">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <TextArea
            label="Signature"
            value={signature}
            rows={4}
            onChange={setSignature}
            hint="Par exemple : « Le service de la scolarité — 33 800 00 00 »."
            error={fieldError(error, 'signature')}
          />
          <LabeledSwitch
            checked={includeLogo}
            onChange={setIncludeLogo}
            label="Afficher le logo de l’établissement en tête des e-mails"
          />
          {error && !Array.isArray(error.details) && <Alert tone="error">{error.message}</Alert>}
          <div className="flex justify-end">
            <Button type="submit" loading={busy}>
              <Save className="size-4" aria-hidden /> Enregistrer
            </Button>
          </div>
        </form>
      </Card>
      <Card
        title="Canaux d’envoi"
        description="Les clés des fournisseurs (SMTP, Orange SMS, WhatsApp Business) sont réglées sur le serveur, jamais dans l’application."
      >
        <ul className="divide-y divide-line">
          {settings.channels.map((c) => (
            <li key={c.channel} className="flex items-start gap-3 py-3">
              {c.available ? (
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
              ) : (
                <XCircle className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden />
              )}
              <div>
                <p className="text-sm font-medium text-navy">
                  {c.label} — {c.available ? 'disponible' : 'non configuré'}
                </p>
                {c.reason && <p className="text-xs text-muted">{c.reason}</p>}
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/** Préférences de l'utilisateur connecté (Mon compte) : un interrupteur par événement et par canal. */
export function NotificationPreferences() {
  const toast = useToast();
  const { data, error, loading, reload, mutate } = useApi<PreferenceRowDto[]>(
    '/communication/preferences',
  );
  const [saving, setSaving] = useState<string | null>(null);

  async function toggle(row: PreferenceRowDto, channel: NotificationChannelKey, enabled: boolean) {
    const key = `${row.eventKey}:${channel}`;
    setSaving(key);
    const result = await apiFetch<PreferenceRowDto[]>('/communication/preferences', {
      method: 'PUT',
      body: { preferences: [{ eventKey: row.eventKey, channel, enabled }] },
    });
    setSaving(null);
    if (!result.ok) {
      toast.error(result.error.message);
      return;
    }
    mutate(result.data);
  }

  if (loading && !data)
    return (
      <Card title="Notifications">
        <Loading />
      </Card>
    );
  if (error) {
    // Module désactivé ou établissement non choisi : la carte n'a pas lieu d'être.
    if (error.status === 403 || error.code === 'MODULE_DISABLED') return null;
    return (
      <Card title="Notifications">
        <LoadError message={error.message} onRetry={reload} />
      </Card>
    );
  }
  if (!data || data.length === 0) return null;
  const used = new Set(data.flatMap((r) => r.channels.map((c) => c.channel)));
  const channels = NOTIFICATION_CHANNELS.filter((c) => used.has(c));
  const groups = [...new Set(data.map((r) => r.group))];
  return (
    <Card
      title="Notifications"
      description="Choisissez comment être prévenu. Les messages obligatoires (inscription, retards de paiement, alertes d’assiduité…) ne peuvent pas être désactivés."
    >
      <Table>
        <THead>
          <tr>
            <Th>Événement</Th>
            {channels.map((c) => (
              <Th key={c} className="text-center">
                {NOTIFICATION_CHANNEL_LABELS[c]}
              </Th>
            ))}
          </tr>
        </THead>
        <tbody>
          {groups.map((g) => [
            <tr key={g}>
              <td
                colSpan={channels.length + 1}
                className="px-4 pb-1 pt-4 text-xs font-semibold uppercase tracking-wide text-muted"
              >
                {COMMUNICATION_GROUP_LABELS[g]}
              </td>
            </tr>,
            ...data
              .filter((r) => r.group === g)
              .map((r) => (
                <tr key={r.eventKey}>
                  <Td>
                    <p className="flex items-center gap-1.5 text-navy">
                      {r.label}
                      {r.mandatory && (
                        <Lock className="size-3.5 text-muted" aria-label="Obligatoire" />
                      )}
                    </p>
                    <p className="text-xs text-muted">{r.description}</p>
                  </Td>
                  {channels.map((c) => {
                    const cell = r.channels.find((x) => x.channel === c);
                    return (
                      <Td key={c} className="text-center">
                        {cell ? (
                          <span className="inline-flex justify-center">
                            <Switch
                              checked={cell.enabled}
                              disabled={r.mandatory || saving === `${r.eventKey}:${c}`}
                              onChange={(on) => void toggle(r, c, on)}
                              label={`${r.label} — ${NOTIFICATION_CHANNEL_LABELS[c]}`}
                            />
                          </span>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </Td>
                    );
                  })}
                </tr>
              )),
          ])}
        </tbody>
      </Table>
    </Card>
  );
}
