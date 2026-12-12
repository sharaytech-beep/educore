/** Marque EDUCORE : un « E » de trois barres, la dernière prolongée d'un point (D-83). */
export function EducoreMark({ className = 'size-10' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <rect width="40" height="40" rx="11" fill="#7A22E6" />
      <path
        d="M0 11A11 11 0 0 1 11 0h18a11 11 0 0 1 11 11v4C26 21 13 21 0 16Z"
        fill="#fff"
        fillOpacity=".12"
      />
      <rect x="11" y="10" width="18" height="4.5" rx="2.25" fill="#fff" />
      <rect x="11" y="17.75" width="13" height="4.5" rx="2.25" fill="#fff" fillOpacity=".85" />
      <rect x="11" y="25.5" width="9" height="4.5" rx="2.25" fill="#fff" />
      <circle cx="26.5" cy="27.75" r="2.6" fill="#C9A6FF" />
    </svg>
  );
}
