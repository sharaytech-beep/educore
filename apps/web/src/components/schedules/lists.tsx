'use client';

import type {
  AcademicYearDto,
  ClassDto,
  PaginatedResult,
  RoomBookingDto,
  RoomDto,
  ScheduleDto,
} from '@educore/validation';
import { Archive, CalendarRange, DoorOpen, Plus, Repeat, X } from 'lucide-react';
import { useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { DateDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { CheckboxField, SelectField } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { SeriesDialog } from './dialogs';
import { frDay, todayIso } from './shared';

// ─── Emplois du temps par classe ───────────────────────────────────────────────

export function SchedulesTable() {
  const toast = useToast();
  const canManage = useCan('schedules.schedule.manage');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const [series, setSeries] = useState<ScheduleDto | null>(null);
  const [archiving, setArchiving] = useState<ScheduleDto | null>(null);
  const [archiveError, setArchiveError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  async function archive() {
    if (!archiving) return;
    setBusy(true);
    setArchiveError(undefined);
    const result = await apiFetch(`/schedules/${archiving.id}/archive`, { body: {} });
    setBusy(false);
    if (!result.ok) {
      setArchiveError(result.error.message);
      return;
    }
    toast.success('Emploi du temps archivé.');
    setArchiving(null);
    reload();
  }

  const columns: DataColumn<ScheduleDto>[] = [
    {
      key: 'name',
      header: 'Emploi du temps',
      sortKey: 'name',
      render: (s) => (
        <div>
          <p className="font-medium text-navy">{s.name}</p>
          <p className="text-xs text-muted">
            {s.className} · {s.academicYearName}
            {s.academicPeriodName ? ` · ${s.academicPeriodName}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'period',
      header: 'Période',
      sortKey: 'startDate',
      render: (s) => (
        <span>
          <DateDisplay value={s.startDate} /> → <DateDisplay value={s.endDate} />
        </span>
      ),
    },
    {
      key: 'sessions',
      header: 'Séances',
      align: 'right',
      render: (s) => <span className="tabular-nums">{s.sessionsCount}</span>,
    },
    {
      key: 'state',
      header: 'État',
      render: (s) =>
        s.archivedAt ? <Badge tone="neutral">Archivé</Badge> : <Badge tone="success">Actif</Badge>,
    },
    ...(canManage
      ? [
          {
            key: 'actions',
            header: '',
            align: 'right' as const,
            render: (s: ScheduleDto) =>
              s.archivedAt ? null : (
                <div className="flex justify-end gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setSeries(s)}>
                    <Repeat className="size-4" />
                    Ajouter une série
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Archiver ${s.name}`}
                    onClick={() => {
                      setArchiveError(undefined);
                      setArchiving(s);
                    }}
                  >
                    <Archive className="size-4" />
                  </Button>
                </div>
              ),
          },
        ]
      : []),
  ];

  return (
    <>
      <DataTable<ScheduleDto>
        endpoint="/schedules"
        columns={columns}
        params={{ includeArchived: includeArchived ? 'true' : undefined }}
        defaultSort="name"
        unit="emploi(s) du temps"
        searchPlaceholder="Rechercher une classe…"
        reloadKey={reloadKey}
        actions={
          canManage ? (
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" />
              Nouvel emploi du temps
            </Button>
          ) : undefined
        }
        filters={
          <div className="pb-2">
            <CheckboxField
              label="Afficher les archivés"
              checked={includeArchived}
              onChange={setIncludeArchived}
            />
          </div>
        }
        empty={{
          icon: <CalendarRange className="size-5" />,
          title: 'Aucun emploi du temps',
          description:
            'Un emploi du temps est créé par classe pour l’année académique (ou un semestre), puis rempli de séries de cours.',
        }}
      />
      {creating && (
        <ScheduleDialog
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            reload();
          }}
        />
      )}
      {series && (
        <SeriesDialog
          initialScheduleId={series.id}
          onClose={() => setSeries(null)}
          onSaved={() => {
            setSeries(null);
            reload();
          }}
        />
      )}
      <ConfirmDialog
        open={archiving !== null}
        title="Archiver l’emploi du temps"
        message={`« ${archiving?.name ?? ''} » ne pourra plus recevoir de séances. Les séances existantes restent visibles.`}
        confirmLabel="Archiver"
        danger
        loading={busy}
        error={archiveError}
        onConfirm={() => void archive()}
        onClose={() => setArchiving(null)}
      />
    </>
  );
}

function ScheduleDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const classes =
    useApi<PaginatedResult<ClassDto>>('/classes?pageSize=100&sort=name').data?.data ?? [];
  const [classId, setClassId] = useState('');
  const klass = classes.find((c) => c.id === classId);
  const periods =
    useApi<AcademicYearDto>(klass ? `/academic-years/${klass.academicYearId}` : null).data
      ?.periods ?? [];
  const [academicPeriodId, setPeriodId] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<ScheduleDto>('/schedules', {
      body: { classId, academicPeriodId: academicPeriodId || null, name },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(`Emploi du temps « ${result.data.name} » créé.`);
    onSaved();
  }

  return (
    <Dialog open onClose={onClose} title="Nouvel emploi du temps">
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <SelectField
          label="Classe *"
          value={classId}
          onChange={(e) => {
            setClassId(e.target.value);
            setPeriodId('');
          }}
          error={fieldError(error, 'classId')}
        >
          <option value="">Choisir…</option>
          {classes
            .filter((c) => !c.archivedAt)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} — {c.academicYearName}
              </option>
            ))}
        </SelectField>
        <SelectField
          label="Période"
          value={academicPeriodId}
          onChange={(e) => setPeriodId(e.target.value)}
          disabled={!klass}
          hint="Vide : toute l’année académique de la classe."
          error={fieldError(error, 'academicPeriodId')}
        >
          <option value="">Toute l’année</option>
          {periods.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </SelectField>
        <Field
          label="Nom"
          placeholder={klass ? `${klass.name} — ${klass.academicYearName}` : 'Nom par défaut'}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={fieldError(error, 'name')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            Créer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

// ─── Réservations de salles ────────────────────────────────────────────────────

export function RoomBookingsTable() {
  const toast = useToast();
  const rooms = useApi<PaginatedResult<RoomDto>>('/rooms?pageSize=100&sort=name').data?.data ?? [];
  const [roomId, setRoomId] = useState('');
  const [includeCancelled, setIncludeCancelled] = useState(false);
  const [creating, setCreating] = useState(false);
  const [cancelling, setCancelling] = useState<RoomBookingDto | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  const columns: DataColumn<RoomBookingDto>[] = [
    {
      key: 'date',
      header: 'Date',
      render: (b) => (
        <div>
          <p className="text-navy first-letter:uppercase">{frDay(b.date, { year: 'numeric' })}</p>
          <p className="text-xs text-muted tabular-nums">
            {b.startTime}–{b.endTime}
          </p>
        </div>
      ),
    },
    {
      key: 'room',
      header: 'Salle',
      render: (b) => <span className="font-medium text-navy">{b.roomName}</span>,
    },
    {
      key: 'title',
      header: 'Objet',
      render: (b) => (
        <div>
          <p>{b.title}</p>
          {b.notes && <p className="text-xs text-muted">{b.notes}</p>}
        </div>
      ),
    },
    {
      key: 'by',
      header: 'Réservée par',
      render: (b) => b.createdByName ?? <span className="text-muted">—</span>,
    },
    {
      key: 'state',
      header: 'État',
      render: (b) =>
        b.cancelledAt ? (
          <div>
            <Badge tone="neutral">Annulée</Badge>
            {b.cancelReason && <p className="mt-1 text-xs text-muted">{b.cancelReason}</p>}
          </div>
        ) : (
          <Badge tone="info">Confirmée</Badge>
        ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (b) =>
        b.cancelledAt ? null : (
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Annuler la réservation ${b.title}`}
            onClick={() => setCancelling(b)}
          >
            <X className="size-4" />
          </Button>
        ),
    },
  ];

  return (
    <>
      <DataTable<RoomBookingDto>
        endpoint="/room-bookings"
        columns={columns}
        params={{
          roomId: roomId || undefined,
          from: includeCancelled ? undefined : todayIso(),
          includeCancelled: includeCancelled ? 'true' : undefined,
        }}
        unit="réservation(s)"
        searchPlaceholder="Rechercher un objet…"
        reloadKey={reloadKey}
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" />
            Réserver une salle
          </Button>
        }
        filters={
          <div className="filter-row flex flex-wrap items-end gap-3">
            <div className="w-44">
              <SelectField label="Salle" value={roomId} onChange={(e) => setRoomId(e.target.value)}>
                <option value="">Toutes</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </SelectField>
            </div>
            <div className="pb-2">
              <CheckboxField
                label="Historique complet (passées et annulées)"
                checked={includeCancelled}
                onChange={setIncludeCancelled}
              />
            </div>
          </div>
        }
        empty={{
          icon: <DoorOpen className="size-5" />,
          title: 'Aucune réservation à venir',
          description:
            'Réservez une salle pour un examen, une réunion ou un événement : un cours ne pourra plus y être planifié sur ce créneau.',
        }}
      />
      {creating && (
        <BookingDialog
          rooms={rooms.filter((r) => !r.archivedAt)}
          onClose={() => setCreating(false)}
          onSaved={() => {
            toast.success('Salle réservée.');
            setCreating(false);
            reload();
          }}
        />
      )}
      {cancelling && (
        <CancelBookingDialog
          booking={cancelling}
          onClose={() => setCancelling(null)}
          onSaved={() => {
            toast.success('Réservation annulée.');
            setCancelling(null);
            reload();
          }}
        />
      )}
    </>
  );
}

function BookingDialog({
  rooms,
  onClose,
  onSaved,
}: {
  rooms: RoomDto[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    roomId: '',
    title: '',
    date: todayIso(),
    startTime: '08:00',
    endTime: '12:00',
    notes: '',
  });
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch('/room-bookings', { body: form });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved();
  }

  return (
    <Dialog open onClose={onClose} title="Réserver une salle">
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <SelectField
          label="Salle *"
          value={form.roomId}
          onChange={(e) => set('roomId')(e.target.value)}
          error={fieldError(error, 'roomId')}
        >
          <option value="">Choisir…</option>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name} — {r.campusName} ({r.capacity} places)
            </option>
          ))}
        </SelectField>
        <Field
          label="Objet *"
          placeholder="Examen, réunion, soutenance…"
          value={form.title}
          onChange={(e) => set('title')(e.target.value)}
          error={fieldError(error, 'title')}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label="Date *"
            type="date"
            value={form.date}
            onChange={(e) => set('date')(e.target.value)}
            error={fieldError(error, 'date')}
          />
          <Field
            label="Début *"
            type="time"
            step={300}
            value={form.startTime}
            onChange={(e) => set('startTime')(e.target.value)}
            error={fieldError(error, 'startTime')}
          />
          <Field
            label="Fin *"
            type="time"
            step={300}
            value={form.endTime}
            onChange={(e) => set('endTime')(e.target.value)}
            error={fieldError(error, 'endTime')}
          />
        </div>
        <TextArea
          label="Notes"
          value={form.notes}
          onChange={set('notes')}
          rows={2}
          error={fieldError(error, 'notes')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            Réserver
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function CancelBookingDialog({
  booking,
  onClose,
  onSaved,
}: {
  booking: RoomBookingDto;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch(`/room-bookings/${booking.id}/cancel`, { body: { reason } });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved();
  }

  return (
    <Dialog open onClose={onClose} title="Annuler la réservation">
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="text-sm">
          {booking.title} — {booking.roomName}, le {frDay(booking.date)} de {booking.startTime} à{' '}
          {booking.endTime}. Le créneau redevient disponible pour les cours.
        </p>
        <TextArea
          label="Motif *"
          value={reason}
          onChange={setReason}
          rows={2}
          error={fieldError(error, 'reason')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Retour
          </Button>
          <Button type="submit" variant="danger" loading={busy}>
            Annuler la réservation
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
