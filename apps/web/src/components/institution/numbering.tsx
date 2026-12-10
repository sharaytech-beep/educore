'use client';

import { formatNumber, numberingFormatErrors } from '@educore/shared';
import {
  NUMBERING_RESETS,
  NUMBERING_RESET_LABELS,
  type NumberingSequenceDto,
} from '@educore/validation';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { fieldError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { EntityForm } from './campuses';

/**
 * Formats de numérotation des matricules, factures, reçus et documents. Le prochain numéro réel est attribué
 * par le serveur, sans doublon ; l'aperçu ci-dessous ne fait que mettre en forme un exemple.
 */
export function Numbering() {
  const { data, error, loading, reload } = useApi<NumberingSequenceDto[]>('/numbering-sequences');
  const [editing, setEditing] = useState<NumberingSequenceDto | null>(null);

  if (loading && !data) return <Loading />;
  if (error) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;

  return (
    <div className="space-y-4">
      <Card className="text-sm text-muted">
        Jetons disponibles : <code className="text-navy">{'{PREFIX}'}</code> préfixe ·{' '}
        <code className="text-navy">{'{YYYY}'}</code> / <code className="text-navy">{'{YY}'}</code>{' '}
        année · <code className="text-navy">{'{AY}'}</code> année académique ·{' '}
        <code className="text-navy">{'{SEQ:5}'}</code> compteur sur 5 chiffres (obligatoire).
      </Card>
      <Card>
        <table className="w-full text-left text-sm">
          <thead className="bg-surface text-muted">
            <tr>
              <th className="px-3 py-2 font-medium">Usage</th>
              <th className="px-3 py-2 font-medium">Format</th>
              <th className="px-3 py-2 font-medium">Remise à zéro</th>
              <th className="px-3 py-2 font-medium">Prochain numéro</th>
              <th className="px-3 py-2 text-right font-medium">Déjà attribués</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.map((s) => (
              <tr key={s.type}>
                <td className="px-3 py-2">
                  <span className="font-medium">{s.label}</span>{' '}
                  {!s.configured && <Badge>Par défaut</Badge>}
                </td>
                <td className="px-3 py-2 font-mono text-xs">{s.format}</td>
                <td className="px-3 py-2">{NUMBERING_RESET_LABELS[s.reset]}</td>
                <td className="px-3 py-2 font-mono">{s.preview}</td>
                <td className="px-3 py-2 text-right">{s.currentValue}</td>
                <td className="px-3 py-2 text-right">
                  <button
                    type="button"
                    className="text-primary hover:underline"
                    onClick={() => setEditing(s)}
                  >
                    Modifier
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={`Numérotation — ${editing?.label ?? ''}`}
      >
        {editing && (
          <EntityForm
            key={editing.type}
            initial={{
              prefix: editing.prefix,
              format: editing.format,
              reset: editing.reset as string,
            }}
            path={`/numbering-sequences/${editing.type}`}
            method="PUT"
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              reload();
            }}
            render={(form, set, err) => {
              const problems = numberingFormatErrors(form.format);
              const example =
                problems.length === 0
                  ? formatNumber(form.format, {
                      prefix: form.prefix,
                      seq: editing.currentValue + 1,
                      year: new Date().getFullYear(),
                      academicYear: '2026-2027',
                    })
                  : null;
              return (
                <div className="grid gap-4">
                  <Field
                    label="Préfixe"
                    value={form.prefix}
                    onChange={(e) => set('prefix', e.target.value)}
                    error={fieldError(err, 'prefix')}
                  />
                  <Field
                    label="Format *"
                    value={form.format}
                    onChange={(e) => set('format', e.target.value)}
                    error={fieldError(err, 'format') ?? problems[0]}
                    className="font-mono"
                  />
                  <SelectField
                    label="Remise à zéro du compteur"
                    value={form.reset}
                    onChange={(e) => set('reset', e.target.value)}
                  >
                    {NUMBERING_RESETS.map((r) => (
                      <option key={r} value={r}>
                        {NUMBERING_RESET_LABELS[r]}
                      </option>
                    ))}
                  </SelectField>
                  <p className="text-sm text-muted">
                    Exemple : <span className="font-mono text-navy">{example ?? '—'}</span>
                  </p>
                </div>
              );
            }}
          />
        )}
      </Dialog>
    </div>
  );
}
