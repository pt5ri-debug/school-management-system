export function BrandingLogo({
  name,
  logoUrl,
  className = 'h-11 w-11',
}: {
  name: string;
  logoUrl: string | null;
  className?: string;
}) {
  return (
    <span
      className={`inline-grid shrink-0 place-items-center overflow-hidden rounded-2xl border border-white/15 bg-white/10 ${className}`}
    >
      {logoUrl ? (
        <img src={logoUrl} alt={name} className="h-full w-full object-contain p-1.5" />
      ) : (
        <svg
          viewBox="0 0 48 48"
          aria-hidden="true"
          className="h-7 w-7 text-amber-300"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 19 24 9l18 10-18 10L6 19Z" />
          <path d="M13 23v8c0 3 5 6 11 6s11-3 11-6v-8" />
          <path d="M42 19v11" />
        </svg>
      )}
    </span>
  );
}
