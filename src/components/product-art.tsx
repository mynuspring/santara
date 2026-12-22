/** The cake's photo when it has one, otherwise a simple cake-slab illustration. */
const PALETTES: Record<string, { crumb: string; top: string; bg: string }> = {
  "classic-banana": { crumb: "#e9b866", top: "#a8622c", bg: "#fbe9b7" },
  "chocolate-banana": { crumb: "#d9a35c", top: "#4a2a17", bg: "#f2dccb" },
  "walnut-banana": { crumb: "#e2ad5f", top: "#8a5a2b", bg: "#e3eedf" },
};

export function ProductArt({
  slug,
  imageUrl,
  className = "",
}: {
  slug: string;
  imageUrl?: string | null;
  className?: string;
}) {
  if (imageUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={imageUrl} alt="" loading="lazy" className={`aspect-[8/5] object-cover ${className}`} />;
  }
  const p = PALETTES[slug] ?? PALETTES["classic-banana"];
  return (
    <svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className={className}>
      <rect width="320" height="200" fill={p.bg} />
      <circle cx="270" cy="40" r="70" fill="#fff" opacity="0.35" />
      <g transform="translate(50 70)">
        <path d="M0 40 L110 0 L220 40 L110 80 Z" fill={p.top} />
        <path d="M0 40 L110 80 L110 120 L0 80 Z" fill={p.crumb} />
        <path d="M110 80 L220 40 L220 80 L110 120 Z" fill={p.crumb} opacity="0.8" />
        <path d="M0 40 L110 80 L220 40" fill="none" stroke="#2b1d14" strokeOpacity="0.12" strokeWidth="2" />
        <g fill="#2b1d14" opacity="0.12">
          <circle cx="40" cy="70" r="3" />
          <circle cx="70" cy="85" r="2.5" />
          <circle cx="150" cy="85" r="3" />
          <circle cx="185" cy="70" r="2.5" />
          <circle cx="90" cy="100" r="2" />
        </g>
        <path d="M70 30 q40 -30 80 0" fill="none" stroke="#f2c14e" strokeWidth="8" strokeLinecap="round" />
      </g>
    </svg>
  );
}
