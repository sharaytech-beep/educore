'use client';

import {
  BULLETIN_TEMPLATES,
  BULLETIN_TEMPLATE_LABELS,
  type BulletinTemplate,
  type DeliberationSettingsDto,
} from '@educore/validation';
import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { CheckboxField } from '@/components/ui/select';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

type Form = {
  mentions: { label: string; minAverage: string }[];
  borderlineMargin: string;
  retakeEnabled: boolean;
  appreciations: string[];
  bulletinTemplate: BulletinTemplate;
};

const toText = (n: number) => String(n).replace('.', ',');
const toNum = (s: string) => Number(s.replace(',', '.'));

/** Réglages des délibérations : mentions, cas limites, rattrapage, appréciations et modèle de relevé. */
export function DeliberationSettings() {
  const toast = useToast();
  const canManage = useCan('deliberations.deliberation.manage');
  const { data, error, loading, reload } =
    useApi<DeliberationSettingsDto>('/deliberation-settings');
  const [form, setForm] = useState<Form | null>(null);
  const [saveError, setSaveError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!data) return;
    setForm({
      mentions: data.mentions.map((m) => ({ label: m.label, minAverage: toText(m.minAverage) })),
      borderlineMargin: toText(data.borderlineMargin),
      retakeEnabled: data.retakeEnabled,
      appreciations: data.appreciations,
      bulletinTemplate: data.bulletinTemplate,
    });
  }, [data]);

  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!form) return null;
  const set = (patch: Partial<Form>) => setForm((f) => (f ? { ...f, ...patch } : f));

  async function save() {
    if (!form) return;
    setBusy(true);
    setSaveError(null);
    const result = await apiFetch<DeliberationSettingsDto>('/deliberation-settings', {
      method: 'PUT',
      body: {
        mentions: form.mentions
          .filter((m) => m.label.trim())
          .map((m) => ({ label: m.label, minAverage: toNum(m.minAverage) })),
        borderlineMargin: toNum(form.borderlineMargin),
        retakeEnabled: form.retakeEnabled,
        appreciations: form.appreciations.filter((a) => a.trim()),
        bulletinTemplate: form.bulletinTemplate,
      },
    });
    setBusy(false);
    if (!result.ok) {
      setSaveError(result.error);
      return;
    }
    toast.success('Réglages enregistrés.');
    reload();
  }

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <div>
          <h3 className="font-semibold text-navy">Modèle de relevé de notes</h3>
          <p className="text-sm text-muted">
            Choisissez le modèle le plus proche de votre document. Son texte se modifie ensuite
            (en-tête, logo, colonnes, mentions légales) pour reproduire exactement votre relevé.
          </p>
        </div>
        <div className="space-y-2">
          {BULLETIN_TEMPLATES.map((t) => (
            <label
              key={t}
              className="flex items-start gap-3 rounded-lg border border-line p-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary-light"
            >
              <input
                type="radio"
                name="bulletin"
                className="mt-0.5"
                checked={form.bulletinTemplate === t}
                disabled={!canManage}
                onChange={() => set({ bulletinTemplate: t })}
              />
              <span className="flex-1 text-navy">{BULLETIN_TEMPLATE_LABELS[t]}</span>
              <Link
                href={`/documents/modeles/${t}`}
                className="flex items-center gap-1 text-primary hover:underline"
              >
                Voir et personnaliser <ExternalLink className="size-3.5" />
              </Link>
            </label>
          ))}
        </div>
        <p className="text-sm text-muted">
          L’attestation de réussite et le procès-verbal se personnalisent aussi dans{' '}
          <Link href="/documents/modeles" className="text-primary hover:underline">
            Documents → Modèles
          </Link>
          .
        </p>
      </Card>

      <Card className="space-y-4">
        <div>
          <h3 className="font-semibold text-navy">Mentions</h3>
          <p className="text-sm text-muted">
            Attribuées aux admis selon la moyenne (après points de jury).
          </p>
        </div>
        {form.mentions.map((m, i) => (
          <div key={i} className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <Field
                label="Mention"
                value={m.label}
                disabled={!canManage}
                onChange={(e) =>
                  set({
                    mentions: form.mentions.map((x, j) =>
                      j === i ? { ...x, label: e.target.value } : x,
                    ),
                  })
                }
              />
            </div>
            <div className="w-28 shrink-0 sm:w-40">
              <Field
                label="À partir de"
                inputMode="decimal"
                value={m.minAverage}
                disabled={!canManage}
                onChange={(e) =>
                  set({
                    mentions: form.mentions.map((x, j) =>
                      j === i ? { ...x, minAverage: e.target.value } : x,
                    ),
                  })
                }
              />
            </div>
            {canManage && (
              <Button
                variant="subtle"
                aria-label="Retirer"
                onClick={() => set({ mentions: form.mentions.filter((_, j) => j !== i) })}
              >
                <Trash2 className="size-4" />
              </Button>
            )}
          </div>
        ))}
        {fieldError(saveError, 'mentions') && (
          <p className="text-sm text-danger">{fieldError(saveError, 'mentions')}</p>
        )}
        {canManage && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => set({ mentions: [...form.mentions, { label: '', minAverage: '' }] })}
          >
            <Plus className="size-4" />
            Ajouter une mention
          </Button>
        )}
      </Card>

      <Card className="space-y-4">
        <h3 className="font-semibold text-navy">Jury</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Marge des cas limites"
            inputMode="decimal"
            value={form.borderlineMargin}
            disabled={!canManage}
            onChange={(e) => set({ borderlineMargin: e.target.value })}
            error={fieldError(saveError, 'borderlineMargin')}
            hint="Un étudiant à moins de cette marge du seuil est signalé au jury."
          />
        </div>
        <CheckboxField
          label="Session de rattrapage organisée (sinon, l’échec en session normale est proposé « Ajourné »)"
          checked={form.retakeEnabled}
          disabled={!canManage}
          onChange={(v) => set({ retakeEnabled: v })}
        />
        <div className="space-y-2">
          <p className="text-sm font-medium text-navy">
            Appréciations du conseil (cases du bulletin)
          </p>
          {form.appreciations.map((a, i) => (
            <div key={i} className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <Field
                  label={`Appréciation ${i + 1}`}
                  value={a}
                  disabled={!canManage}
                  onChange={(e) =>
                    set({
                      appreciations: form.appreciations.map((x, j) =>
                        j === i ? e.target.value : x,
                      ),
                    })
                  }
                />
              </div>
              {canManage && (
                <Button
                  variant="subtle"
                  aria-label="Retirer"
                  onClick={() =>
                    set({ appreciations: form.appreciations.filter((_, j) => j !== i) })
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              )}
            </div>
          ))}
          {canManage && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => set({ appreciations: [...form.appreciations, ''] })}
            >
              <Plus className="size-4" />
              Ajouter une appréciation
            </Button>
          )}
        </div>
      </Card>

      {saveError && !saveError.details && <Alert tone="error">{saveError.message}</Alert>}
      {canManage && (
        <div className="flex justify-end">
          <Button loading={busy} onClick={() => void save()}>
            Enregistrer les réglages
          </Button>
        </div>
      )}
    </div>
  );
}
