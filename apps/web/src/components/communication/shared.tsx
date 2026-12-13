'use client';

import {
  DELIVERY_STATUS_LABELS,
  NOTIFICATION_CHANNEL_LABELS,
  type DeliveryStatusKey,
  type NotificationChannelKey,
} from '@educore/validation';
import { FileText, Globe, Megaphone, MessagesSquare, ScrollText, Settings2 } from 'lucide-react';
import { useCan } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { SectionTabs } from '@/components/ui/section-tabs';

export function CommunicationTabs() {
  const canMessage = useCan('communication.message.send');
  const canTemplates = useCan('communication.template.manage');
  const canDeliveries = useCan('communication.delivery_log.read');
  const canSite = useCan('communication.site.manage');
  return (
    <SectionTabs
      label="Sections de la communication"
      tabs={[
        { href: '/communication', label: 'Annonces', icon: Megaphone },
        ...(canMessage
          ? [{ href: '/communication/messages', label: 'Messages', icon: MessagesSquare }]
          : []),
        ...(canTemplates
          ? [{ href: '/communication/modeles', label: 'Modèles de messages', icon: FileText }]
          : []),
        ...(canDeliveries
          ? [{ href: '/communication/envois', label: 'Journal des envois', icon: ScrollText }]
          : []),
        ...(canSite
          ? [{ href: '/communication/bandeau-du-site', label: 'Bandeau du site', icon: Globe }]
          : []),
        ...(canTemplates
          ? [{ href: '/communication/reglages', label: 'Réglages', icon: Settings2 }]
          : []),
      ]}
    />
  );
}

const DELIVERY_TONES: Record<DeliveryStatusKey, 'neutral' | 'info' | 'success' | 'danger'> = {
  pending: 'info',
  sent: 'success',
  failed: 'danger',
  skipped: 'neutral',
};

export function DeliveryStatusBadge({ status }: { status: DeliveryStatusKey }) {
  return <Badge tone={DELIVERY_TONES[status]}>{DELIVERY_STATUS_LABELS[status]}</Badge>;
}

export function ChannelBadge({ channel }: { channel: NotificationChannelKey }) {
  return <Badge tone="neutral">{NOTIFICATION_CHANNEL_LABELS[channel]}</Badge>;
}

/** Date et heure courtes (jj/mm/aaaa hh:mm), fuseau du navigateur. */
export function dateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('fr-SN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** « à l'instant », « il y a 5 min », « 14:32 » (aujourd'hui) ou la date. */
export function relative(iso: string): string {
  const d = new Date(iso);
  const minutes = Math.round((Date.now() - d.getTime()) / 60_000);
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes} min`;
  if (d.toDateString() === new Date().toDateString()) {
    return d.toLocaleTimeString('fr-SN', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString('fr-SN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export { LabeledSwitch } from '@/components/ui/switch';
