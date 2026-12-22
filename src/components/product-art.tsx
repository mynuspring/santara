import type { Category } from "@/lib/pricing";

/** The item's photo when it has one, otherwise a simple illustration of its kind. */
type Shape = "loaf" | "rounds" | "ring" | "jar" | "shards";
interface Art {
  shape: Shape;
  bg: string;
  main: string;
  top: string;
}

const ART: Record<string, Art> = {
  "banana-butter-loaf": { shape: "loaf", bg: "#fbe9b7", main: "#e9b866", top: "#a8622c" },
  "chocolate-banana-loaf": { shape: "loaf", bg: "#f2dccb", main: "#8a5633", top: "#4a2a17" },
  "cempedak-loaf": { shape: "loaf", bg: "#fdf0c4", main: "#f0c04e", top: "#b9772a" },
  "santara-trio": { shape: "loaf", bg: "#e3eedf", main: "#dfae62", top: "#7a3e1d" },
  "pandan-coconut-bun": { shape: "rounds", bg: "#e3eedf", main: "#a9c47f", top: "#6f8f4a" },
  "pandan-chiffon-cake": { shape: "ring", bg: "#eef3dc", main: "#b5cf86", top: "#86a656" },
  "peanut-mochi": { shape: "rounds", bg: "#f6e7d3", main: "#f3dfc0", top: "#c9995c" },
  "strawberry-rosella-jam": { shape: "jar", bg: "#f9dedb", main: "#b3263a", top: "#7a3e1d" },
  "black-sesame-gula-melaka-spread": { shape: "jar", bg: "#e9e1d8", main: "#453b38", top: "#a8622c" },
  "mamas-pineapple-tarts": { shape: "rounds", bg: "#fbe9b7", main: "#efc572", top: "#cf8a26" },
  "onde-onde-gems": { shape: "rounds", bg: "#e3eedf", main: "#8fb064", top: "#f7f3e6" },
  "pineapple-gems": { shape: "rounds", bg: "#fdf0c4", main: "#f0c04e", top: "#cf8a26" },
  "gula-melaka-brittles": { shape: "shards", bg: "#f2dccb", main: "#b8743a", top: "#8a4f22" },
  "sea-salt-chocolate-cookies": { shape: "rounds", bg: "#ecdfd2", main: "#6b4128", top: "#3b2114" },
};
const FALLBACK: Record<Category, Art> = {
  fresh: ART["banana-butter-loaf"],
  spreads: ART["strawberry-rosella-jam"],
  snacks: ART["mamas-pineapple-tarts"],
};

export function ProductArt({
  slug,
  category = "fresh",
  imageUrl,
  className = "",
}: {
  slug: string;
  category?: Category;
  imageUrl?: string | null;
  className?: string;
}) {
  if (imageUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={imageUrl} alt="" loading="lazy" className={`aspect-[8/5] object-cover ${className}`} />;
  }
  const a = ART[slug] ?? FALLBACK[category];
  return (
    <svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className={className}>
      <rect width="320" height="200" fill={a.bg} />
      <circle cx="205" cy="55" r="70" fill="#fff" opacity="0.35" />
      <ellipse cx="160" cy="156" rx="68" ry="7" fill="#2b1d14" opacity="0.1" />
      <Drawing {...a} />
    </svg>
  );
}

/* Kept inside x 95-225 so nothing is cropped in the tall 4:5 frame. */
function Drawing({ shape, main, top }: Art) {
  switch (shape) {
    case "loaf":
      return (
        <g>
          <path d="M100 100 h120 l-8 48 q-1 6 -7 6 h-90 q-6 0 -7 -6 Z" fill={main} />
          <path d="M96 100 q-2 -36 34 -38 q30 -10 60 0 q36 2 34 38 q-2 6 -8 6 h-112 q-6 0 -8 -6 Z" fill={top} />
          <path d="M122 82 q38 -16 76 0" fill="none" stroke={main} strokeWidth="6" strokeLinecap="round" />
        </g>
      );
    case "rounds":
      return (
        <g>
          {[
            [128, 126],
            [192, 126],
            [160, 86],
          ].map(([x, y]) => (
            <g key={x}>
              <circle cx={x} cy={y} r="30" fill={main} />
              <circle cx={x} cy={y} r="30" fill="none" stroke="#2b1d14" strokeOpacity="0.12" strokeWidth="2" />
              <circle cx={x} cy={y - 3} r="13" fill={top} />
            </g>
          ))}
        </g>
      );
    case "ring":
      return (
        <g>
          <path d="M98 92 v44 q0 20 62 20 t62 -20 v-44 Z" fill={main} />
          <ellipse cx="160" cy="92" rx="62" ry="24" fill={top} />
          <ellipse cx="160" cy="92" rx="17" ry="7" fill="#2b1d14" opacity="0.35" />
        </g>
      );
    case "jar":
      return (
        <g>
          <rect x="120" y="66" width="80" height="90" rx="14" fill={main} />
          <rect x="124" y="46" width="72" height="22" rx="5" fill={top} />
          <rect x="120" y="94" width="80" height="36" fill="#fffaf2" />
          <path d="M136 106 h48 M146 118 h28" stroke="#2b1d14" strokeOpacity="0.45" strokeWidth="3" strokeLinecap="round" />
        </g>
      );
    case "shards":
      return (
        <g>
          <path d="M100 140 l22 -52 l44 14 l-10 50 Z" fill={main} />
          <path d="M160 146 l14 -58 l48 22 l-12 40 Z" fill={top} />
          <path d="M132 84 l34 -32 l34 26 l-28 24 Z" fill={main} />
          <g fill="#fffaf2" opacity="0.7">
            <circle cx="128" cy="122" r="3" />
            <circle cx="144" cy="110" r="2.5" />
            <circle cx="188" cy="122" r="3" />
            <circle cx="166" cy="74" r="2.5" />
          </g>
        </g>
      );
  }
}
