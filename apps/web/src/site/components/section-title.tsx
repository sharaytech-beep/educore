import type { ReactNode } from 'react';

/** Titre de section du site : surtitre vert en capitales précédé d'un trait, titre Manrope violet. */
export function SectionTitle({
  children,
  eyebrow,
  className = '',
}: {
  children: ReactNode;
  eyebrow?: string;
  className?: string;
}) {
  return (
    <div className={className}>
      {eyebrow && (
        <p className="flex items-center gap-2 font-[family-name:var(--font-poppins)] text-[13px] font-extrabold tracking-[0.18em] text-[#36A900] uppercase">
          <span className="h-[3px] w-6 rounded-full bg-[#36A900]" aria-hidden />
          {eyebrow}
        </p>
      )}
      <h2 className="mt-2 font-[family-name:var(--font-poppins)] text-[28px] leading-tight font-extrabold tracking-[-0.01em] text-[#4C075D] md:text-[34px]">
        {children}
      </h2>
    </div>
  );
}
