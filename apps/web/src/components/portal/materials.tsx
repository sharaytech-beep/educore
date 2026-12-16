'use client';

import type {
  AssignmentDto,
  CourseMaterialDto,
  CourseMaterialKind,
  PaginatedResult,
} from '@educore/validation';
import { COURSE_MATERIAL_KIND_LABELS, MATERIAL_MAX_BYTES } from '@educore/validation';
import {
  ClipboardList,
  Download,
  FileText,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, ConfirmDialog } from '@/components/ui/dialog';
import { DateDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Pagination } from '@/components/ui/pagination';
import { SelectField } from '@/components/ui/select';
import { EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, apiForm, fieldError, type ApiError } from '@/lib/api-client';
import { downloadFile } from '@/lib/download';
import { useApi } from '@/lib/use-api';
import { Badge } from '@/components/ui/badge';
import { SubmissionsDialog, SubmitDialog, dueLabel } from './submissions';

const ACCEPT =
  '.pdf,.jpg,.jpeg,.png,.webp,.docx,.pptx,.xlsx,application/pdf,image/jpeg,image/png,image/webp';

function size(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${(bytes / 1024 / 1024).toLocaleString('fr-SN', { maximumFractionDigits: 1 })} Mo`;
}

function kind(mime: string): string {
  if (mime === 'application/pdf') return 'PDF';
  if (mime.startsWith('image/')) return 'Image';
  if (mime.includes('wordprocessing')) return 'Word';
  if (mime.includes('presentation')) return 'PowerPoint';
  if (mime.includes('spreadsheet')) return 'Excel';
  return 'Fichier';
}

/**
 * Supports de cours (prompt 17) : l'enseignant publie pour ses classes et ses matières ; l'étudiant voit ceux de sa
 * classe. La visibilité est décidée par l'API (affectations en cours, inscription active).
 */
export function CourseMaterials({ teacherId }: { teacherId?: string }) {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [classId, setClassId] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [submitting, setSubmitting] = useState<CourseMaterialDto | null>(null);
  const [reviewing, setReviewing] = useState<CourseMaterialDto | null>(null);
  const [removing, setRemoving] = useState<CourseMaterialDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const params = new URLSearchParams({ page: String(page), pageSize: '20' });
  if (search) params.set('q', search);
  if (classId) params.set('classId', classId);
  const { data, error, loading, reload } = useApi<PaginatedResult<CourseMaterialDto>>(
    `/course-materials?${params.toString()}`,
  );
  const assignments = useApi<PaginatedResult<AssignmentDto>>(
    teacherId ? `/teaching-assignments?teacherId=${teacherId}&pageSize=100` : null,
  );
  const classes = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of assignments.data?.data ?? []) map.set(a.classId, a.className);
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [assignments.data]);

  async function download(m: CourseMaterialDto) {
    const result = await downloadFile(`/course-materials/${m.id}/file`);
    if (!result.ok) toast.error(result.error.message);
  }

  async function remove() {
    if (!removing) return;
    setBusy(true);
    setRemoveError(null);
    const result = await apiFetch(`/course-materials/${removing.id}`, { method: 'DELETE' });
    setBusy(false);
    if (!result.ok) {
      setRemoveError(result.error.message);
      return;
    }
    setRemoving(null);
    toast.success('Support retiré.');
    reload();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <form
          className="relative min-w-48 flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setSearch(q.trim());
          }}
        >
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Rechercher un support"
            aria-label="Rechercher un support"
            className="h-10 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </form>
        {teacherId && classes.length > 1 && (
          <select
            value={classId}
            onChange={(e) => {
              setPage(1);
              setClassId(e.target.value);
            }}
            aria-label="Classe"
            className="h-10 rounded-lg border border-line bg-white px-3 text-sm"
          >
            <option value="">Toutes mes classes</option>
            {classes.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        )}
        {teacherId && (
          <Button
            type="button"
            icon={<Plus className="size-4" />}
            onClick={() => setPublishing(true)}
          >
            Publier un support
          </Button>
        )}
      </div>

      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : (data?.data ?? []).length === 0 ? (
        <EmptyState title={search ? 'Aucun support trouvé' : 'Aucun support de cours'}>
          {teacherId
            ? 'Publiez un PDF, une présentation ou un document pour vos classes.'
            : 'Les supports publiés par vos enseignants apparaîtront ici.'}
        </EmptyState>
      ) : (
        <ul className="space-y-2">
          {data!.data.map((m) => (
            <li
              key={m.id}
              className="flex items-start gap-3 rounded-xl border border-line bg-white p-3 shadow-card"
            >
              <span
                className={
                  m.kind === 'exercise'
                    ? 'flex size-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-warning'
                    : 'flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-light text-primary'
                }
              >
                {m.kind === 'exercise' ? (
                  <ClipboardList className="size-5" aria-hidden />
                ) : (
                  <FileText className="size-5" aria-hidden />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-medium text-navy">
                  {m.title}
                  {m.kind === 'exercise' && <Badge tone="warning">Exercice à rendre</Badge>}
                </p>
                <p className="text-sm text-muted">
                  {m.subjectName ?? 'Tous cours'} · {m.className}
                </p>
                {m.description && (
                  <p className="mt-1 whitespace-pre-line text-sm text-navy/80">{m.description}</p>
                )}
                <p className="mt-1 text-xs text-muted">
                  {kind(m.mimeType)} · {size(m.sizeBytes)} · {m.authorName} ·{' '}
                  <DateDisplay value={m.createdAt} />
                </p>
                {m.kind === 'exercise' && (
                  <ExerciseStatus
                    material={m}
                    student={!teacherId}
                    onSubmit={() => setSubmitting(m)}
                    onReview={() => setReviewing(m)}
                  />
                )}
              </div>
              <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={<Download className="size-4" />}
                  onClick={() => void download(m)}
                  aria-label={`Télécharger ${m.title}`}
                >
                  <span className="hidden sm:inline">Télécharger</span>
                </Button>
                {m.canDelete && (
                  <Button
                    type="button"
                    variant="subtle"
                    size="sm"
                    icon={<Trash2 className="size-4" />}
                    onClick={() => {
                      setRemoveError(null);
                      setRemoving(m);
                    }}
                    aria-label={`Retirer ${m.title}`}
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {data && data.meta.totalPages > 1 && (
        <Pagination meta={data.meta} onPage={setPage} unit="supports" />
      )}

      {submitting && (
        <SubmitDialog
          material={submitting}
          onClose={() => setSubmitting(null)}
          onDone={() => {
            setSubmitting(null);
            toast.success('Travail rendu : votre enseignant le verra dans ses rendus.');
            reload();
          }}
        />
      )}
      {reviewing && (
        <SubmissionsDialog
          material={reviewing}
          onClose={() => {
            setReviewing(null);
            reload();
          }}
        />
      )}
      {teacherId && (
        <PublishDialog
          open={publishing}
          assignments={assignments.data?.data ?? []}
          onClose={() => setPublishing(false)}
          onDone={() => {
            setPublishing(false);
            toast.success('Publié : les étudiants de la classe sont prévenus.');
            setPage(1);
            reload();
          }}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        title="Retirer ce support ?"
        message={`« ${removing?.title ?? ''} » ne sera plus visible par les étudiants.`}
        confirmLabel="Retirer"
        danger
        loading={busy}
        error={removeError}
        onConfirm={() => void remove()}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}

function PublishDialog({
  open,
  assignments,
  onClose,
  onDone,
}: {
  open: boolean;
  assignments: AssignmentDto[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [assignment, setAssignment] = useState('');
  const [materialKind, setMaterialKind] = useState<CourseMaterialKind>('material');
  const [dueAt, setDueAt] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);
  const chosen = assignments.find((a) => a.id === assignment);
  const tooBig = file !== null && file.size > MATERIAL_MAX_BYTES;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!chosen || !file || tooBig) return;
    setSaving(true);
    setError(null);
    const form = new FormData();
    form.set('classId', chosen.classId);
    form.set('subjectId', chosen.subjectId);
    form.set('title', title);
    form.set('description', description);
    form.set('kind', materialKind);
    if (materialKind === 'exercise' && dueAt) form.set('dueAt', new Date(dueAt).toISOString());
    form.set('file', file);
    const result = await apiForm<CourseMaterialDto>('/course-materials', form);
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setAssignment('');
    setMaterialKind('material');
    setDueAt('');
    setTitle('');
    setDescription('');
    setFile(null);
    onDone();
  }

  return (
    <Dialog open={open} onClose={onClose} title="Publier un support ou un exercice">
      <form className="space-y-4" onSubmit={(e) => void submit(e)}>
        {error && !Array.isArray(error.details) && <Alert tone="error">{error.message}</Alert>}
        <SelectField
          label="Classe et matière"
          value={assignment}
          onChange={(e) => setAssignment(e.target.value)}
          error={fieldError(error, 'classId') ?? fieldError(error, 'subjectId')}
          required
        >
          <option value="">Choisir…</option>
          {assignments.map((a) => (
            <option key={a.id} value={a.id}>
              {a.subjectName} — {a.className}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Type"
          value={materialKind}
          onChange={(e) => setMaterialKind(e.target.value as CourseMaterialKind)}
        >
          {(Object.keys(COURSE_MATERIAL_KIND_LABELS) as CourseMaterialKind[]).map((k) => (
            <option key={k} value={k}>
              {COURSE_MATERIAL_KIND_LABELS[k]}
            </option>
          ))}
        </SelectField>
        {materialKind === 'exercise' && (
          <Field
            label="À rendre avant le (facultatif)"
            type="datetime-local"
            value={dueAt}
            onChange={(e) => setDueAt(e.target.value)}
            error={fieldError(error, 'dueAt')}
            hint="Les étudiants déposent leur travail dans leur espace ; un rendu après cette date est marqué en retard."
          />
        )}
        <Field
          label="Titre"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={fieldError(error, 'title')}
          maxLength={200}
          required
        />
        <TextArea
          label="Description (facultatif)"
          value={description}
          onChange={setDescription}
          error={fieldError(error, 'description')}
          rows={3}
        />
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-navy" htmlFor="material-file">
            Fichier
          </label>
          <input
            id="material-file"
            type="file"
            accept={ACCEPT}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-sm text-navy file:mr-3 file:rounded-lg file:border-0 file:bg-primary-light file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary"
            required
          />
          <p className={tooBig ? 'text-sm text-danger' : 'text-sm text-muted'}>
            PDF, image, Word, PowerPoint ou Excel ; {MATERIAL_MAX_BYTES / 1024 / 1024} Mo au
            maximum.
          </p>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            type="submit"
            loading={saving}
            disabled={!chosen || !file || tooBig || !title.trim()}
            icon={<Upload className="size-4" />}
          >
            Publier
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** État d'un exercice : rendu de l'étudiant, ou décompte des rendus pour l'enseignant. */
function ExerciseStatus({
  material: m,
  student,
  onSubmit,
  onReview,
}: {
  material: CourseMaterialDto;
  student: boolean;
  onSubmit: () => void;
  onReview: () => void;
}) {
  const due = dueLabel(m.dueAt);
  const passed = m.dueAt !== null && new Date(m.dueAt) < new Date();
  const mine = m.mySubmission;
  const canReplace = mine ? !passed && !mine.reviewedAt : true;
  return (
    <div className="mt-2 space-y-2 rounded-lg bg-surface p-2.5 text-sm">
      {due && <p className={passed ? 'text-danger' : 'text-navy'}>{due}</p>}
      {student && (
        <>
          {mine ? (
            <p className="text-success">
              Rendu le <DateDisplay value={mine.submittedAt} /> ({mine.fileName})
              {mine.late && <span className="ml-1 text-warning">— en retard</span>}
            </p>
          ) : (
            <p className="text-muted">Pas encore rendu.</p>
          )}
          {mine?.feedback && (
            <p className="whitespace-pre-line rounded-lg bg-white p-2 text-navy">
              <span className="font-medium">Commentaire de l’enseignant : </span>
              {mine.feedback}
            </p>
          )}
          {canReplace && (
            <Button size="sm" icon={<Upload className="size-4" />} onClick={onSubmit}>
              {mine ? 'Remplacer mon rendu' : 'Rendre mon travail'}
            </Button>
          )}
        </>
      )}
      {m.submissions && (
        <Button
          size="sm"
          variant="secondary"
          icon={<Users className="size-4" />}
          onClick={onReview}
        >
          Rendus : {m.submissions.submitted} / {m.submissions.total}
        </Button>
      )}
    </div>
  );
}
