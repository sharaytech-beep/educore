/* eslint-disable @next/next/no-img-element -- images WebP déjà optimisées dans public/images, servies telles quelles */
import type { ReactNode } from 'react';

/** Capture d'écran dans une fenêtre de navigateur (barre d'adresse sobre). */
export function BrowserFrame({
  src,
  alt,
  priority = false,
  className = '',
}: {
  src: string;
  alt: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`overflow-hidden rounded-2xl bg-white shadow-[0_30px_80px_-20px_rgba(30,11,61,0.35)] ring-1 ring-navy/10 ${className}`}
    >
      <div className="flex items-center gap-2 border-b border-line bg-[#FBFAFE] px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-[#F87171]" />
        <span className="size-2.5 rounded-full bg-[#FBBF24]" />
        <span className="size-2.5 rounded-full bg-[#34D399]" />
        <span className="ml-3 hidden h-6 flex-1 items-center rounded-md bg-surface px-3 text-[11px] text-muted sm:flex">
          educore.sharay.tech
        </span>
      </div>
      <img
        src={src}
        alt={alt}
        width={1600}
        height={1000}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding="async"
        className="block h-auto w-full"
      />
    </div>
  );
}

/** Capture d'un portail mobile dans un cadre de téléphone. */
export function PhoneFrame({
  src,
  alt,
  className = '',
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  return (
    <div
      className={`rounded-[2.2rem] bg-navy p-2 shadow-[0_30px_60px_-15px_rgba(30,11,61,0.45)] ring-1 ring-white/10 ${className}`}
    >
      <div className="overflow-hidden rounded-[1.75rem] bg-white">
        <img
          src={src}
          alt={alt}
          width={560}
          height={1212}
          loading="lazy"
          decoding="async"
          className="block h-auto w-full"
        />
      </div>
    </div>
  );
}

/** Photographie recadrée, coins arrondis. */
export function Photo({
  src,
  alt,
  className = '',
  position = 'center',
}: {
  src: string;
  alt: string;
  className?: string;
  position?: string;
}) {
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      style={{ objectPosition: position }}
      className={`block size-full object-cover ${className}`}
    />
  );
}

/** Titre de section : surtitre, titre, chapeau. */
export function SectionTitle({
  eyebrow,
  title,
  lead,
  center = false,
  inverse = false,
}: {
  eyebrow: string;
  title: ReactNode;
  lead?: ReactNode;
  center?: boolean;
  inverse?: boolean;
}) {
  return (
    <div className={center ? 'mx-auto max-w-3xl text-center' : 'max-w-3xl'}>
      <p
        className={`text-sm font-bold uppercase tracking-[0.18em] ${inverse ? 'text-[#C9A6FF]' : 'text-primary'}`}
      >
        {eyebrow}
      </p>
      <h2
        className={`mt-3 text-3xl font-bold leading-tight tracking-tight sm:text-[2.6rem] ${inverse ? 'text-white' : 'text-navy'}`}
      >
        {title}
      </h2>
      {lead && (
        <p className={`mt-4 text-lg leading-relaxed ${inverse ? 'text-white/70' : 'text-muted'}`}>
          {lead}
        </p>
      )}
    </div>
  );
}
