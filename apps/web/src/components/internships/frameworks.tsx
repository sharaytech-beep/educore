'use client';

import type { CompetencyFrameworkDto, CompetencyFrameworkInput } from '@educore/validation';
import { BadgeCheck, Eye, Hand, ListChecks, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

type Draft = CompetencyFrameworkInput['competencies'];
const act = (name: string, mode: 'observe' | 'perform', targetCount = 1) => ({
  name,
  mode,
  targetCount,
});

/**
 * Propositions de départ (modifiables) : une base de travail pour la direction des études, jamais un référentiel
 * officiel. L'école la corrige puis la valide ; sa propre liste d'actes, si elle existe, la remplace.
 */
const PROPOSALS: Record<string, { label: string; competencies: Draft }> = {
  nurse: {
    label: 'Soins infirmiers (proposition)',
    competencies: [
      {
        code: 'C1',
        name: 'Évaluer l’état de santé et les besoins de la personne',
        acts: [
          act('Recueil de données à l’admission', 'perform', 3),
          act('Prise des constantes', 'perform', 10),
          act('Transmissions écrites et orales', 'perform', 5),
        ],
      },
      {
        code: 'C2',
        name: 'Réaliser les soins sur prescription',
        acts: [
          act('Injection intramusculaire ou sous-cutanée', 'perform', 5),
          act('Pose de voie veineuse périphérique', 'perform', 3),
          act('Pansement simple', 'perform', 5),
        ],
      },
      {
        code: 'C3',
        name: 'Appliquer l’hygiène et la prévention des infections',
        acts: [
          act('Lavage et friction hydro-alcoolique des mains', 'perform', 10),
          act('Gestion des déchets d’activités de soins', 'perform', 3),
        ],
      },
      {
        code: 'C4',
        name: 'Éduquer et accompagner le patient',
        acts: [
          act('Séance d’éducation pour la santé', 'observe', 2),
          act('Accueil et installation d’un patient', 'perform', 3),
        ],
      },
    ],
  },
  midwife: {
    label: 'Sage-femme (proposition)',
    competencies: [
      {
        code: 'C1',
        name: 'Assurer le suivi prénatal',
        acts: [
          act('Consultation prénatale', 'perform', 5),
          act('Mesure de la hauteur utérine', 'perform', 5),
          act('Auscultation des bruits du cœur fœtal', 'perform', 5),
        ],
      },
      {
        code: 'C2',
        name: 'Surveiller le travail et l’accouchement',
        acts: [
          act('Tenue du partogramme', 'perform', 3),
          act('Accouchement eutocique', 'observe', 3),
          act('Délivrance', 'observe', 2),
        ],
      },
      {
        code: 'C3',
        name: 'Prendre en charge le nouveau-né',
        acts: [
          act('Examen du nouveau-né', 'perform', 3),
          act('Soins immédiats au nouveau-né', 'perform', 3),
        ],
      },
      {
        code: 'C4',
        name: 'Assurer les soins du post-partum et la planification familiale',
        acts: [
          act('Surveillance du post-partum', 'perform', 3),
          act('Conseil en planification familiale', 'observe', 2),
        ],
      },
    ],
  },
  biology: {
    label: 'Biologie médicale (proposition)',
    competencies: [
      {
        code: 'C1',
        name: 'Réaliser les prélèvements',
        acts: [
          act('Prélèvement veineux', 'perform', 10),
          act('Identification et étiquetage des échantillons', 'perform', 10),
        ],
      },
      {
        code: 'C2',
        name: 'Réaliser les analyses courantes',
        acts: [
          act('Numération formule sanguine', 'perform', 5),
          act('Glycémie', 'perform', 5),
          act('Examen parasitologique des selles', 'perform', 3),
        ],
      },
      {
        code: 'C3',
        name: 'Appliquer la qualité et la biosécurité',
        acts: [
          act('Contrôle qualité interne', 'observe', 2),
          act('Décontamination du poste de travail', 'perform', 5),
        ],
      },
    ],
  },
};

/** Référentiels de compétences du carnet de stage, par formation (et niveau). */
export function Frameworks() {
  const toast = useToast();
  const canValidate = useCan('health.logbook.validate');
  const list = useApi<CompetencyFrameworkDto[]>('/clinical/frameworks');
  const [creating, setCreating] = useState(false);
  if (list.loading && !list.data) return <Loading />;
  if (list.error) return <LoadError message={list.error.message} onRetry={list.reload} />;

  async function validate(id: string) {
    const r = await apiFetch(`/clinical/frameworks/${id}/validate`, { body: {} });
    if (!r.ok) return toast.error(r.error.message);
    toast.success('Référentiel validé.');
    list.reload();
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
          Nouveau référentiel
        </Button>
      </div>
      {list.data?.length ? (
        list.data.map((f) => (
          <Card
            key={f.id}
            title={f.name}
            description={[
              f.programName ?? 'Toutes formations',
              f.levelRank ? `niveau ${f.levelRank}` : 'tous niveaux',
            ].join(' · ')}
            actions={
              f.validated ? (
                <Badge tone="success">Validé</Badge>
              ) : (
                <div className="flex items-center gap-2">
                  <Badge tone="warning">Proposition à valider</Badge>
                  {canValidate && (
                    <Button
                      size="sm"
                      icon={<BadgeCheck className="size-4" />}
                      onClick={() => void validate(f.id)}
                    >
                      Valider
                    </Button>
                  )}
                </div>
              )
            }
          >
            <div className="grid gap-4 md:grid-cols-2">
              {f.competencies.map((c) => (
                <div key={c.id} className="rounded-lg border border-line p-4">
                  <p className="font-medium text-navy">
                    <span className="text-muted">{c.code}</span> · {c.name}
                  </p>
                  <ul className="mt-2 space-y-1 text-sm">
                    {c.acts.map((a) => (
                      <li key={a.id} className="flex items-center justify-between gap-2 text-navy">
                        <span className="flex items-center gap-2">
                          {a.mode === 'observe' ? (
                            <Eye className="size-4 text-muted" />
                          ) : (
                            <Hand className="size-4 text-muted" />
                          )}
                          {a.name}
                        </span>
                        <span className="text-muted">×{a.targetCount}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Card>
        ))
      ) : (
        <EmptyState title="Aucun référentiel" icon={<ListChecks className="size-6" />}>
          Créez le référentiel de compétences d’une formation : le carnet de stage de ses étudiants
          s’en servira.
        </EmptyState>
      )}
      {creating && (
        <FrameworkDialog
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            list.reload();
          }}
        />
      )}
    </div>
  );
}

function FrameworkDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const programs = useApi<{ data: Array<{ id: string; name: string }> }>('/programs?pageSize=100');
  const [name, setName] = useState('');
  const [programId, setProgramId] = useState('');
  const [levelRank, setLevelRank] = useState('');
  const [competencies, setCompetencies] = useState<Draft>([
    { code: 'C1', name: '', acts: [act('', 'perform')] },
  ]);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const update = (i: number, patch: Partial<Draft[number]>) =>
    setCompetencies(competencies.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  async function save() {
    setBusy(true);
    const r = await apiFetch('/clinical/frameworks', {
      body: {
        name,
        programId: programId || null,
        levelRank: levelRank ? Number(levelRank) : null,
        competencies: competencies.map((c) => ({
          ...c,
          acts: c.acts.filter((a) => a.name.trim()),
        })),
      },
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onSaved();
  }

  return (
    <Dialog open onClose={onClose} title="Nouveau référentiel de compétences" wide>
      <div className="space-y-5">
        <Alert tone="info">
          Partir d’une proposition :{' '}
          {Object.entries(PROPOSALS).map(([key, p]) => (
            <button
              key={key}
              type="button"
              className="mr-3 font-medium text-primary underline"
              onClick={() => {
                setName(p.label.replace(' (proposition)', ''));
                setCompetencies(structuredClone(p.competencies));
              }}
            >
              {p.label}
            </button>
          ))}
          <span className="block text-xs">
            À relire et corriger : c’est une base de travail, pas un référentiel officiel.
          </span>
        </Alert>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label="Nom"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={fieldError(error, 'name')}
          />
          <SelectField
            label="Formation"
            value={programId}
            onChange={(e) => setProgramId(e.target.value)}
          >
            <option value="">Toutes</option>
            {programs.data?.data.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Niveau"
            value={levelRank}
            onChange={(e) => setLevelRank(e.target.value)}
          >
            <option value="">Tous</option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                Niveau {n}
              </option>
            ))}
          </SelectField>
        </div>
        <ul className="space-y-4">
          {competencies.map((c, i) => (
            <li key={i} className="rounded-xl border border-line p-4">
              <div className="grid gap-3 sm:grid-cols-[90px_1fr_auto]">
                <Field
                  label="Code"
                  value={c.code}
                  onChange={(e) => update(i, { code: e.target.value })}
                />
                <Field
                  label="Compétence"
                  value={c.name}
                  onChange={(e) => update(i, { name: e.target.value })}
                />
                <button
                  type="button"
                  aria-label="Retirer la compétence"
                  className="mt-7 rounded p-2 text-muted hover:text-danger"
                  onClick={() => setCompetencies(competencies.filter((_, j) => j !== i))}
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
              <ul className="mt-3 space-y-2">
                {c.acts.map((a, k) => (
                  <li key={k} className="grid gap-2 sm:grid-cols-[1fr_190px_90px_auto]">
                    <input
                      aria-label="Acte"
                      value={a.name}
                      placeholder="Acte"
                      onChange={(e) =>
                        update(i, {
                          acts: c.acts.map((x, m) =>
                            m === k ? { ...x, name: e.target.value } : x,
                          ),
                        })
                      }
                      className="h-9 rounded-lg border border-line px-3 text-sm"
                    />
                    <select
                      aria-label="Mode"
                      value={a.mode}
                      onChange={(e) =>
                        update(i, {
                          acts: c.acts.map((x, m) =>
                            m === k ? { ...x, mode: e.target.value as 'observe' | 'perform' } : x,
                          ),
                        })
                      }
                      className="h-9 rounded-lg border border-line px-2 text-sm"
                    >
                      <option value="observe">À observer</option>
                      <option value="perform">À réaliser sous supervision</option>
                    </select>
                    <input
                      aria-label="Nombre visé"
                      type="number"
                      min={1}
                      max={100}
                      value={a.targetCount}
                      onChange={(e) =>
                        update(i, {
                          acts: c.acts.map((x, m) =>
                            m === k ? { ...x, targetCount: Number(e.target.value) } : x,
                          ),
                        })
                      }
                      className="h-9 rounded-lg border border-line px-3 text-sm"
                    />
                    <button
                      type="button"
                      aria-label="Retirer l’acte"
                      className="rounded p-2 text-muted hover:text-danger"
                      onClick={() => update(i, { acts: c.acts.filter((_, m) => m !== k) })}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
              <Button
                size="sm"
                variant="ghost"
                className="mt-2"
                icon={<Plus className="size-4" />}
                onClick={() => update(i, { acts: [...c.acts, act('', 'perform')] })}
              >
                Ajouter un acte
              </Button>
            </li>
          ))}
        </ul>
        <Button
          size="sm"
          variant="secondary"
          icon={<Plus className="size-4" />}
          onClick={() =>
            setCompetencies([
              ...competencies,
              { code: `C${competencies.length + 1}`, name: '', acts: [act('', 'perform')] },
            ])
          }
        >
          Ajouter une compétence
        </Button>
        {error && (
          <Alert tone="error">
            {error.code === 'VALIDATION_ERROR'
              ? 'Vérifiez les champs : chaque compétence a un code et un nom.'
              : error.message}
          </Alert>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button loading={busy} onClick={() => void save()}>
            Enregistrer
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
