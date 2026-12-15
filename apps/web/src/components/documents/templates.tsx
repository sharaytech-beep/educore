'use client';

import type { DocumentTemplateDetail, DocumentTemplateSummary } from '@educore/validation';
import { ArrowLeft, Eye, LayoutTemplate, RotateCcw, Save } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { openPdf } from '@/lib/download';
import { useApi } from '@/lib/use-api';
import { frDateTime } from './shared';

/** Modèles personnalisables de l'établissement (certificats, attestation, carte). */
export function TemplatesList() {
  const { data, error, loading, reload } = useApi<DocumentTemplateSummary[]>('/document-templates');
  const [opening, setOpening] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  /** Aperçu sur des données d'exemple, marqué SPÉCIMEN : rien n'est émis ni enregistré. */
  async function preview(key: string) {
    setOpening(key);
    setPreviewError(null);
    const result = await openPdf(`/document-templates/${encodeURIComponent(key)}/preview`);
    setOpening(null);
    if (!result.ok) setPreviewError(result.error.message);
  }

  if (loading && !data) return <Loading />;
  if (error) return <LoadError message={error.message} onRetry={reload} />;
  if (!data || data.length === 0) {
    return (
      <EmptyState icon={<LayoutTemplate className="size-5" />} title="Aucun modèle">
        Aucun modèle personnalisable n’est disponible.
      </EmptyState>
    );
  }
  return (
    <Card
      title="Modèles de documents"
      description="Chaque document part d’un modèle fourni par EDUCORE. Vous pouvez adapter son titre, son texte et sa mise en forme ; l’en-tête, le logo, la signature et le QR de vérification sont ajoutés automatiquement."
    >
      <Table>
        <THead>
          <Th>Modèle</Th>
          <Th>Format</Th>
          <Th>Version</Th>
          <Th>Dernière modification</Th>
          <Th className="text-right">Actions</Th>
        </THead>
        <tbody>
          {data.map((t) => (
            <Tr key={t.key}>
              <Td className="font-medium text-navy">{t.label}</Td>
              <Td>
                {t.format === 'A6' ? 'A6, recto verso' : t.format === 'A4L' ? 'A4 paysage' : 'A4'}
              </Td>
              <Td>
                {t.customized ? (
                  <Badge tone="info">Personnalisé · v{t.version}</Badge>
                ) : (
                  <Badge tone="neutral">Modèle par défaut</Badge>
                )}
              </Td>
              <Td>{t.updatedAt ? frDateTime(t.updatedAt) : '—'}</Td>
              <Td className="text-right">
                <div className="flex items-center justify-end gap-4">
                  <button
                    type="button"
                    onClick={() => void preview(t.key)}
                    disabled={opening !== null}
                    className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline disabled:opacity-50"
                  >
                    <Eye className="size-4" aria-hidden />
                    {opening === t.key ? 'Ouverture…' : 'Aperçu'}
                  </button>
                  <Link
                    href={`/documents/modeles/${encodeURIComponent(t.key)}`}
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    Personnaliser
                  </Link>
                </div>
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
      {previewError && (
        <Alert tone="error" className="mt-3">
          {previewError}
        </Alert>
      )}
    </Card>
  );
}

/** Éditeur d'un modèle : texte HTML à variables, aperçu spécimen, enregistrement versionné, retour au défaut. */
export function TemplateEditor({ templateKey }: { templateKey: string }) {
  const { data, error, loading, reload, mutate } = useApi<DocumentTemplateDetail>(
    `/document-templates/${encodeURIComponent(templateKey)}`,
  );
  if (loading && !data) return <Loading />;
  if (error) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  return <EditorForm key={`${data.key}-${data.version ?? 0}`} template={data} onSaved={mutate} />;
}

function EditorForm({
  template,
  onSaved,
}: {
  template: DocumentTemplateDetail;
  onSaved: (t: DocumentTemplateDetail) => void;
}) {
  const toast = useToast();
  const [title, setTitle] = useState(template.title);
  const [body, setBody] = useState(template.body);
  const [css, setCss] = useState(template.css ?? '');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<'save' | 'preview' | 'reset' | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const dirty = title !== template.title || body !== template.body || css !== (template.css ?? '');

  const payload = () => ({ title, body, css: css || undefined });

  async function save() {
    setBusy('save');
    setError(null);
    const result = await apiFetch<DocumentTemplateDetail>(
      `/document-templates/${encodeURIComponent(template.key)}`,
      { method: 'PUT', body: payload() },
    );
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(`Modèle enregistré (version ${result.data.version}).`);
    onSaved(result.data);
  }

  async function preview() {
    setBusy('preview');
    setError(null);
    const result = await openPdf(
      `/document-templates/${encodeURIComponent(template.key)}/preview`,
      {
        method: 'POST',
        body: payload(),
      },
    );
    setBusy(null);
    if (!result.ok) setError(result.error);
  }

  async function reset() {
    setBusy('reset');
    const result = await apiFetch<DocumentTemplateDetail>(
      `/document-templates/${encodeURIComponent(template.key)}`,
      { method: 'DELETE' },
    );
    setBusy(null);
    setConfirmReset(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success('Le modèle par défaut s’applique de nouveau.');
    onSaved(result.data);
  }

  function insert(name: string) {
    const area = bodyRef.current?.querySelector('textarea');
    const token = `{{${name}}}`;
    if (!area) {
      setBody((b) => b + token);
      return;
    }
    const start = area.selectionStart ?? body.length;
    const end = area.selectionEnd ?? body.length;
    const next = body.slice(0, start) + token + body.slice(end);
    setBody(next);
    requestAnimationFrame(() => {
      area.focus();
      area.setSelectionRange(start + token.length, start + token.length);
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <Card
        title={template.label}
        description={
          template.customized
            ? `Version personnalisée n° ${template.version}. Les documents déjà émis gardent le texte de leur version.`
            : 'Modèle par défaut fourni par EDUCORE. Votre première modification crée la version 1.'
        }
        className="space-y-4"
      >
        <Field
          label="Titre *"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={fieldError(error, 'title')}
        />
        <div ref={bodyRef} className="font-mono">
          <TextArea
            label="Texte (HTML) *"
            value={body}
            onChange={setBody}
            rows={18}
            error={fieldError(error, 'body')}
            hint="Les variables entre {{ }} sont remplacées par les données du document. Bloc conditionnel : {{#if variable}} … {{else}} … {{/if}}."
          />
        </div>
        <TextArea
          label="Mise en forme (CSS, facultatif)"
          value={css}
          onChange={setCss}
          rows={4}
          error={fieldError(error, 'css')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex flex-wrap justify-between gap-2">
          <Link
            href="/documents/modeles"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-navy"
          >
            <ArrowLeft className="size-4" /> Retour aux modèles
          </Link>
          <div className="flex flex-wrap gap-2">
            {template.customized && (
              <Button
                variant="secondary"
                icon={<RotateCcw className="size-4" />}
                onClick={() => setConfirmReset(true)}
                disabled={busy !== null}
              >
                Revenir au modèle par défaut
              </Button>
            )}
            <Button
              variant="secondary"
              icon={<Eye className="size-4" />}
              loading={busy === 'preview'}
              disabled={busy !== null && busy !== 'preview'}
              onClick={() => void preview()}
            >
              Aperçu (PDF)
            </Button>
            <Button
              icon={<Save className="size-4" />}
              loading={busy === 'save'}
              disabled={!dirty || (busy !== null && busy !== 'save')}
              onClick={() => void save()}
            >
              Enregistrer
            </Button>
          </div>
        </div>
      </Card>
      <Card
        title="Variables"
        description="Cliquez pour insérer à l’emplacement du curseur."
        className="h-fit"
      >
        <ul className="max-h-[560px] space-y-1 overflow-y-auto">
          {template.variables.map((v) => (
            <li key={v.name}>
              <button
                type="button"
                onClick={() => insert(v.name)}
                className="w-full rounded-md px-2 py-1.5 text-left hover:bg-primary-light"
              >
                <span className="block font-mono text-xs text-primary">{`{{${v.name}}}`}</span>
                <span className="block text-xs text-muted">{v.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </Card>
      <ConfirmDialog
        open={confirmReset}
        title="Revenir au modèle par défaut"
        message="Votre personnalisation sera retirée ; les prochains documents utiliseront le texte fourni par EDUCORE. Les documents déjà émis ne changent pas."
        confirmLabel="Revenir au défaut"
        loading={busy === 'reset'}
        onConfirm={() => void reset()}
        onClose={() => setConfirmReset(false)}
      />
    </div>
  );
}
