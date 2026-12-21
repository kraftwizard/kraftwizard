/**
 * The KraftWizard mark (internal/brand/): three form fields as the stem, a
 * workflow branch as the arms, and the orange spark step. Its colours come
 * from the theme tokens, so it follows light and dark.
 */
export function BrandMark({ className = 'kw-brand-mark' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <rect x="9" y="8" width="13" height="13" rx="4" style={{ fill: 'var(--kw-forms)' }} />
      <rect x="9" y="25.5" width="13" height="13" rx="4" style={{ fill: 'var(--kw-forms)' }} />
      <rect x="9" y="43" width="13" height="13" rx="4" style={{ fill: 'var(--kw-forms)' }} />
      <path
        d="M20 32H26C34 32 35.5 15 43 15M20 32H26C34 32 35.5 49 43 49"
        fill="none"
        style={{ stroke: 'var(--kw-flow)' }}
        strokeWidth="7.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="49.5" cy="15" r="6.5" style={{ fill: 'var(--kw-spark)' }} />
      <circle cx="49.5" cy="49" r="6.5" style={{ fill: 'var(--kw-flow)' }} />
    </svg>
  );
}
