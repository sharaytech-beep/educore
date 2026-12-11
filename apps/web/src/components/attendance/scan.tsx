'use client';

import { ATTENDANCE_STATUS_LABELS, type QrScanResultDto } from '@educore/validation';
import { CheckCircle2, QrCode } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Card } from '@/components/ui/states';
import { apiFetch, type ApiError } from '@/lib/api-client';
import { frDay } from './shared';

/**
 * Pointage de l'étudiant : le QR affiché par l'enseignant ouvre cette page (`/pointer?t=…`) avec l'appareil photo
 * du téléphone ; la présence est enregistrée aussitôt. Saisie manuelle du code en secours.
 */
export function ScanAttendance({ initialToken }: { initialToken: string | null }) {
  const [token, setToken] = useState(initialToken ?? '');
  const [result, setResult] = useState<QrScanResultDto | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const sent = useRef(false);

  async function submit(value: string) {
    setBusy(true);
    setError(null);
    const res = await apiFetch<QrScanResultDto>('/attendance/qr/scan', { body: { token: value } });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setResult(res.data);
  }

  useEffect(() => {
    if (initialToken && !sent.current) {
      sent.current = true;
      void submit(initialToken);
    }
  }, [initialToken]);

  return (
    <Card className="mx-auto max-w-md space-y-4">
      {result ? (
        <div className="space-y-3 text-center">
          <CheckCircle2 className="mx-auto size-12 text-success" aria-hidden />
          <p className="text-lg font-semibold text-navy">
            Présence enregistrée : {ATTENDANCE_STATUS_LABELS[result.status].toLowerCase()}
            {result.status === 'late' && result.lateMinutes ? ` (${result.lateMinutes} min)` : ''}
          </p>
          <p className="text-sm text-muted first-letter:uppercase">
            {result.subjectName} · {result.className} · {frDay(result.date)} à {result.startTime}
          </p>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit(token);
          }}
        >
          <div className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-full bg-primary-light text-primary">
              <QrCode className="size-5" aria-hidden />
            </span>
            <p className="text-sm">
              Scannez le QR code affiché par votre enseignant avec l’appareil photo de votre
              téléphone : cette page s’ouvre et enregistre votre présence.
            </p>
          </div>
          <Field
            label="Code (si le scan ne fonctionne pas)"
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
          {error && <Alert tone="error">{error.message}</Alert>}
          <div className="flex justify-end">
            <Button type="submit" loading={busy} disabled={!token.trim()}>
              Pointer
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
