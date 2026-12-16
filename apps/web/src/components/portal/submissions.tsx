'use client';

import type {
  CourseMaterialDto,
  MaterialSubmissionDto,
  MaterialSubmissionsDto,
} from '@educore/validation';
import { MATERIAL_MAX_BYTES } from '@educore/validation';
import { Download, MessageSquare, Upload } from 'lucide-react';
import { useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { DateDisplay } from '@/components/ui/display';
import { LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, apiForm, fieldError, type ApiError } from '@/lib/api-client';
import { downloadFile } from '@/lib/download';
import { useApi } from '@/lib/use-api';

const ACCEPT =
  '.pdf,.jpg,.jpeg,.png,.webp,.docx,.pptx,.xlsx,application/pdf,image/jpeg,image/png,image/webp';

/** « À rendre avant le 20/12/2026 à 23:59 », ou null sans date limite. */
export function dueLabel(dueAt: string | null): string | null {
  if (!dueAt) return null;
  const d = new Date(dueAt);
  const when = `${d.toLocaleDateString('fr-FR')} à ${d.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
  return d < new Date() ? `Date limite dépassée (${when})` : `À rendre avant le ${when}`;
}

/** L'étudiant dépose (ou remplace) son travail ; l'API vérifie la classe et la date limite. */
export function SubmitDialog({
  material,
  onClose,
  onDone,
}: {
  material: CourseMaterialDto;
  onClose: () => void;
  onDone: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);
  const tooBig = file !== null && file.size > MATERIAL_MAX_BYTES;
  const due = dueLabel(material.dueAt);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || tooBig) return;
    setSaving(true);
    setError(null);
    const form = new FormData();
    if (comment.trim()) form.set('comment', comment);
    form.set('file', file);
    const result = await apiForm<MaterialSubmissionDto>(
      `/course-materials/${material.id}/submission`,
      form,
    );
    setSaving(false);
    if (!result.ok) return setError(result.error);
    onDone();
  }

  return (
    <Dialog open onClose={onClose} title={`Rendre : ${material.title}`}>
      <form className="space-y-4" onSubmit={(e) => void submit(e)}>
        {due && <p className="text-sm text-navy">{due}</p>}
        {material.mySubmission && (
          <Alert tone="info">
            Votre rendu actuel ({material.mySubmission.fileName}) sera remplacé.
          </Alert>
        )}
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-navy" htmlFor="submission-file">
            Votre travail
          </label>
          <input
            id="submission-file"
            type="file"
            accept={ACCEPT}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-sm text-navy file:mr-3 file:rounded-lg file:border-0 file:bg-primary-light file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary"
            required
          />
          <p className={tooBig ? 'text-sm text-danger' : 'text-sm text-muted'}>
            PDF, photo, Word, PowerPoint ou Excel ; {MATERIAL_MAX_BYTES / 1024 / 1024} Mo au
            maximum. Une photo prise avec le téléphone convient.
          </p>
        </div>
        <TextArea
          label="Message à l’enseignant (facultatif)"
          value={comment}
          onChange={setComment}
          rows={2}
          error={fieldError(error, 'comment')}
        />
        {error && !Array.isArray(error.details) && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            type="submit"
            loading={saving}
            disabled={!file || tooBig}
            icon={<Upload className="size-4" />}
          >
            Rendre
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Rendus d'un exercice : tous les étudiants de la classe, téléchargement et commentaire. */
export function SubmissionsDialog({
  material,
  onClose,
}: {
  material: CourseMaterialDto;
  onClose: () => void;
}) {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<MaterialSubmissionsDto>(
    `/course-materials/${material.id}/submissions`,
  );
  const [commenting, setCommenting] = useState<MaterialSubmissionDto | null>(null);
  const rendered = data?.rows.filter((r) => r.submission).length ?? 0;

  async function download(sub: MaterialSubmissionDto) {
    const result = await downloadFile(
      `/course-materials/${material.id}/submissions/${sub.id}/file`,
    );
    if (!result.ok) toast.error(result.error.message);
  }

  return (
    <Dialog open wide onClose={onClose} title={`Rendus : ${material.title}`}>
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : data ? (
        <div className="space-y-3">
          <p className="text-sm text-muted">
            {material.className} · {rendered} rendu(s) sur {data.rows.length} étudiant(s)
            {dueLabel(material.dueAt) && <> · {dueLabel(material.dueAt)}</>}
          </p>
          <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto rounded-xl border border-line">
            {data.rows.map((r) => (
              <li key={r.studentId} className="flex flex-wrap items-start gap-3 px-3 py-2.5">
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium text-navy">
                    <span className="tabular-nums text-muted">{r.matricule}</span> {r.name}
                  </p>
                  {r.submission ? (
                    <>
                      <p className="text-muted">
                        Rendu le <DateDisplay value={r.submission.submittedAt} />
                        {r.submission.late && (
                          <span className="ml-2 font-medium text-warning">en retard</span>
                        )}
                      </p>
                      {r.submission.comment && (
                        <p className="text-navy/80">« {r.submission.comment} »</p>
                      )}
                      {r.submission.feedback && (
                        <p className="mt-1 whitespace-pre-line rounded-lg bg-surface p-2 text-navy">
                          <span className="font-medium">Votre commentaire : </span>
                          {r.submission.feedback}
                        </p>
                      )}
                    </>
                  ) : (
                    <Badge>Non rendu</Badge>
                  )}
                </div>
                {r.submission && (
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<Download className="size-4" />}
                      onClick={() => void download(r.submission!)}
                    >
                      Télécharger
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<MessageSquare className="size-4" />}
                      onClick={() => setCommenting(r.submission)}
                    >
                      {r.submission.feedback ? 'Modifier' : 'Commenter'}
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className="flex justify-end">
            <Button onClick={onClose}>Fermer</Button>
          </div>
        </div>
      ) : null}
      {commenting && (
        <FeedbackDialog
          materialId={material.id}
          submission={commenting}
          onClose={() => setCommenting(null)}
          onDone={() => {
            setCommenting(null);
            toast.success('Commentaire envoyé à l’étudiant.');
            reload();
          }}
        />
      )}
    </Dialog>
  );
}

function FeedbackDialog({
  materialId,
  submission,
  onClose,
  onDone,
}: {
  materialId: string;
  submission: MaterialSubmissionDto;
  onClose: () => void;
  onDone: () => void;
}) {
  const [feedback, setFeedback] = useState(submission.feedback ?? '');
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    setError(null);
    const result = await apiFetch(
      `/course-materials/${materialId}/submissions/${submission.id}/feedback`,
      { body: { feedback } },
    );
    setSaving(false);
    if (!result.ok) return setError(result.error);
    onDone();
  }

  return (
    <Dialog open onClose={onClose} title="Commenter le rendu">
      <div className="space-y-4">
        <TextArea
          label="Commentaire *"
          value={feedback}
          onChange={setFeedback}
          rows={4}
          error={fieldError(error, 'feedback')}
          hint="L’étudiant est prévenu et lit le commentaire dans son espace. Un rendu commenté ne peut plus être remplacé."
        />
        {error && !Array.isArray(error.details) && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button loading={saving} disabled={!feedback.trim()} onClick={() => void save()}>
            Envoyer
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
