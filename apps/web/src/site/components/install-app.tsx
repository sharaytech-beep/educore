'use client';

import {
  BellRing,
  CalendarDays,
  Check,
  Copy,
  Download,
  Ellipsis,
  EllipsisVertical,
  FileText,
  GraduationCap,
  Share,
  Smartphone,
  SquarePlus,
  Wallet,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { INSTALLABLE_EVENT, type InstallPromptEvent } from '@/components/pwa-register';
import { useTr } from '../i18n/client';

type Platform = 'ios' | 'android' | 'desktop';

interface Env {
  platform: Platform;
  /** Déjà ouverte comme application (écran d'accueil). */
  standalone: boolean;
  /** Navigateur intégré d'une application (WhatsApp, Facebook, Instagram…) : pas d'installation possible. */
  inApp: boolean;
  /** Sur iPhone, autre navigateur que Safari (Chrome, Firefox, Edge) : installation possible sur iOS récent. */
  iosOtherBrowser: boolean;
}

function detect(): Env {
  const ua = navigator.userAgent;
  const ios =
    /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return {
    platform: ios ? 'ios' : android ? 'android' : 'desktop',
    standalone,
    inApp: /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|Snapchat|TikTok|MicroMessenger|; wv\)/i.test(
      ua,
    ),
    iosOtherBrowser: ios && /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua),
  };
}

const FEATURES = [
  { icon: CalendarDays, label: 'Emploi du temps' },
  { icon: GraduationCap, label: 'Notes et réclamations' },
  { icon: Wallet, label: 'Paiements' },
  { icon: FileText, label: 'Documents et cours' },
  { icon: BellRing, label: 'Notifications' },
];

/**
 * Installation de l'application EDUCORE (application web installable, sans magasin d'applications) : bouton direct
 * quand le navigateur le permet (Chrome sur Android et ordinateur), guide pas à pas sur iPhone, où Apple n'autorise
 * l'installation que par le menu Partager de Safari.
 */
export function InstallApp({ qrSvg, url }: { qrSvg: string; url: string }) {
  const T = useTr();
  const [env, setEnv] = useState<Env | null>(null);
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    setEnv(detect());
    const sync = () => {
      setPrompt(window.__educoreInstall ?? null);
      if (window.__educoreInstall === null) setInstalled(true);
    };
    sync();
    window.addEventListener(INSTALLABLE_EVENT, sync);
    return () => window.removeEventListener(INSTALLABLE_EVENT, sync);
  }, []);

  async function install() {
    if (!prompt) return;
    await prompt.prompt();
    const choice = await prompt.userChoice;
    if (choice.outcome === 'accepted') {
      window.__educoreInstall = null;
      setPrompt(null);
      setInstalled(true);
    }
  }

  const order: Platform[] =
    env?.platform === 'ios'
      ? ['ios', 'android']
      : env?.platform === 'android'
        ? ['android', 'ios']
        : ['android', 'ios'];

  return (
    <div className="space-y-10">
      <div className="grid items-center gap-8 lg:grid-cols-[1.3fr_1fr]">
        <div>
          <p className="text-[15px] font-semibold tracking-wide text-[#0ABA00] uppercase">
            {T('Gratuit · Android et iPhone')}
          </p>
          <h2 className="mt-2 font-[family-name:var(--font-poppins)] text-[28px] leading-tight font-semibold text-[#1E0B3D]">
            {T('Toute votre scolarité dans votre poche')}
          </h2>
          <p className="mt-4 text-left text-[17px] leading-[1.6] text-[#54595F]">
            {T(
              'L’application EDUCORE de l’IUP-Santé s’installe directement depuis cette page, sans passer par le Play Store ni l’App Store. Elle prend peu de place et se met à jour toute seule.',
            )}
          </p>
          <ul className="mt-5 flex flex-wrap gap-2">
            {FEATURES.map((f) => (
              <li
                key={f.label}
                className="flex items-center gap-2 rounded-full bg-[#F4EEFD] px-3 py-1.5 text-[14px] font-medium text-[#670CD7]"
              >
                <f.icon className="size-4" /> {T(f.label)}
              </li>
            ))}
          </ul>
        </div>
        {env?.platform === 'desktop' ? (
          <div className="mx-auto w-full max-w-[300px] rounded-2xl border border-[#E5DAFB] bg-white p-5 text-center shadow-[0_10px_30px_rgba(103,12,215,0.10)]">
            <div
              className="mx-auto w-[200px] [&_svg]:h-auto [&_svg]:w-full"
              aria-label={T('Code QR de cette page')}
              role="img"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
            <p className="mt-3 text-[15px] font-semibold text-[#1E0B3D]">
              {T('Scannez avec votre téléphone')}
            </p>
            <p className="mt-1 text-[13px] text-[#7a7a7a]">
              {T('Ouvrez l’appareil photo et visez le code : cette page s’ouvre sur le téléphone.')}
            </p>
          </div>
        ) : (
          <div className="hidden lg:block" />
        )}
      </div>

      {env && (env.standalone || installed) && (
        <Notice tone="success">
          <Check className="size-5 shrink-0" />
          <span>
            {T(
              'L’application est installée. Ouvrez-la depuis l’écran d’accueil de votre téléphone (icône EDUCORE) et connectez-vous avec l’adresse e-mail de votre invitation.',
            )}
          </span>
        </Notice>
      )}

      {env?.inApp && (
        <Notice tone="warning">
          <Smartphone className="size-5 shrink-0" />
          <div className="space-y-2">
            <p>
              {T(
                'Vous avez ouvert cette page depuis une application (WhatsApp, Facebook…), qui ne permet pas l’installation. Copiez le lien puis ouvrez-le dans',
              )}{' '}
              <strong>{env.platform === 'ios' ? 'Safari' : 'Chrome'}</strong>.
            </p>
            <CopyLink url={url} />
          </div>
        </Notice>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {order.map((p) =>
          p === 'android' ? (
            <PlatformCard
              key="android"
              title="Android"
              mine={env?.platform === 'android'}
              action={
                prompt && !installed ? (
                  <button
                    type="button"
                    onClick={() => void install()}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-[#0ABA00] px-5 py-3.5 text-[16px] font-semibold text-white shadow-[0_8px_20px_rgba(10,186,0,0.25)] transition hover:bg-[#089A00]"
                  >
                    <Download className="size-5" /> {T('Installer l’application')}
                  </button>
                ) : null
              }
              steps={[
                {
                  icon: <Smartphone className="size-5" />,
                  text: T('Ouvrez cette page dans Chrome.'),
                },
                {
                  icon: <EllipsisVertical className="size-5" />,
                  text: T('Touchez le menu ⋮ en haut à droite.'),
                },
                {
                  icon: <Download className="size-5" />,
                  text: T(
                    'Choisissez « Installer l’application » (ou « Ajouter à l’écran d’accueil »).',
                  ),
                },
                {
                  icon: <Check className="size-5" />,
                  text: T('Confirmez : l’icône EDUCORE apparaît sur l’écran d’accueil.'),
                },
              ]}
            />
          ) : (
            <PlatformCard
              key="ios"
              title="iPhone et iPad"
              mine={env?.platform === 'ios'}
              note={T(
                'Apple ne permet pas d’installer une application web en un seul bouton : l’installation se fait par le menu Partager. C’est rapide et sans risque.',
              )}
              steps={[
                {
                  icon: <Smartphone className="size-5" />,
                  text: env?.iosOtherBrowser
                    ? T(
                        'Ouvrez cette page dans Safari (conseillé) : avec Chrome, le bouton Partager est en haut à droite.',
                      )
                    : T('Ouvrez cette page dans Safari.'),
                },
                {
                  icon: <Share className="size-5" />,
                  text: T(
                    'Touchez le bouton Partager (carré avec une flèche vers le haut), en bas de l’écran. Sur les iPhone récents, touchez d’abord « ··· » en bas à droite.',
                  ),
                  extra: <Ellipsis className="size-5" />,
                },
                {
                  icon: <SquarePlus className="size-5" />,
                  text: T(
                    'Faites défiler et choisissez « Sur l’écran d’accueil » (touchez « Afficher plus » s’il n’apparaît pas).',
                  ),
                },
                {
                  icon: <Check className="size-5" />,
                  text: T(
                    'Touchez « Ajouter » en haut à droite : l’icône EDUCORE apparaît sur l’écran d’accueil.',
                  ),
                },
              ]}
            />
          ),
        )}
      </div>

      <div className="rounded-2xl bg-[#F3F5F9] p-6 text-left text-[16px] leading-[1.6] text-[#54595F]">
        <p className="font-semibold text-[#1E0B3D]">{T('Et ensuite ?')}</p>
        <p className="mt-1">
          {T(
            'Ouvrez EDUCORE depuis l’écran d’accueil et connectez-vous. Étudiants : utilisez l’adresse e-mail à laquelle la scolarité vous a envoyé l’invitation ; vous n’avez pas encore reçu d’invitation ? Adressez-vous à la scolarité.',
          )}
        </p>
      </div>
    </div>
  );
}

function PlatformCard({
  title,
  mine,
  steps,
  note,
  action,
}: {
  title: string;
  mine: boolean | undefined;
  steps: { icon: ReactNode; text: string; extra?: ReactNode }[];
  note?: string;
  action?: ReactNode;
}) {
  const T = useTr();
  return (
    <section
      className={`rounded-2xl border bg-white p-6 ${
        mine ? 'border-[#670CD7] shadow-[0_12px_34px_rgba(103,12,215,0.14)]' : 'border-[#E8E8EE]'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-[family-name:var(--font-poppins)] text-[22px] font-semibold text-[#1E0B3D]">
          {T(title)}
        </h3>
        {mine && (
          <span className="rounded-full bg-[#0ABA00]/10 px-3 py-1 text-[13px] font-semibold text-[#0A8A00]">
            {T('Votre téléphone')}
          </span>
        )}
      </div>
      {action && <div className="mt-5">{action}</div>}
      {action && (
        <p className="mt-4 text-[14px] text-[#7a7a7a]">{T('Ou, depuis le menu de Chrome :')}</p>
      )}
      <ol className="mt-4 space-y-4">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#670CD7] text-[15px] font-semibold text-white">
              {i + 1}
            </span>
            <div className="flex flex-1 items-start gap-3 pt-1.5">
              <p className="flex-1 text-left text-[16px] leading-[1.5] text-[#333]">{s.text}</p>
              <span className="flex shrink-0 gap-1 text-[#670CD7]" aria-hidden>
                {s.icon}
                {s.extra}
              </span>
            </div>
          </li>
        ))}
      </ol>
      {note && <p className="mt-5 text-left text-[14px] leading-[1.5] text-[#7a7a7a]">{note}</p>}
    </section>
  );
}

function Notice({ tone, children }: { tone: 'success' | 'warning'; children: ReactNode }) {
  return (
    <div
      role="status"
      className={`flex items-start gap-3 rounded-2xl p-5 text-left text-[16px] leading-[1.5] ${
        tone === 'success' ? 'bg-[#0ABA00]/10 text-[#0A6A00]' : 'bg-[#F59E0B]/15 text-[#1E0B3D]'
      }`}
    >
      {children}
    </div>
  );
}

function CopyLink({ url }: { url: string }) {
  const T = useTr();
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(url).then(() => setCopied(true));
      }}
      className="flex items-center gap-2 rounded-full bg-[#670CD7] px-4 py-2 text-[14px] font-semibold text-white"
    >
      {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
      {copied ? T('Lien copié') : T('Copier le lien')}
    </button>
  );
}
