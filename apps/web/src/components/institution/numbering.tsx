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
import { Table, THead, Th, Td, Tr } from '@/components/ui/table';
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
        année · <code className="text-navy">{'{AY}'}</code> année académique (2026-2027) ·{' '}
        <code className="text-navy">{'{AYS}'}</code> année académique compacte (2627) ·{' '}
        <code className="text-navy">{'{PROG}'}</code> code de la formation (un compteur par
        formation) · <code className="text-navy">{'{SEQ:5}'}</code> compteur sur 5 chiffres
        (obligatoire). Exemple : <code className="text-navy">{'{AYS}{PROG}{SEQ:3}'}</code> donne
        2223LSIO-I001.
      </Card>
      <Card>
        <Table>
          <THead>
            <Tr>
              <Th>Usage</Th>
              <Th>Format</Th>
              <Th>Remise à zéro</Th>
              <Th>Prochain numéro</Th>
              <Th align="right">Déjà attribués</Th>
              <Th />
            </Tr>
          </THead>
          <tbody>
            {data.map((s) => (
              <Tr key={s.type}>
                <Td>
                  <span className="font-medium">{s.label}</span>{' '}
                  {!s.configured && <Badge>Par défaut</Badge>}
                </Td>
                <Td className="font-mono text-xs">{s.format}</Td>
                <Td>{NUMBERING_RESET_LABELS[s.reset]}</Td>
                <Td className="font-mono">{s.preview}</Td>
                <Td align="right">{s.currentValue}</Td>
                <Td align="right">
                  <button
                    type="button"
                    className="text-primary hover:underline"
                    onClick={() => setEditing(s)}
                  >
                    Modifier
                  </button>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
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
                      academicYearSpan: { start: 2026, end: 2027 },
                      programCode: 'LSIO-I',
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
