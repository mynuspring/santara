export type Flavour = "banana" | "pandan" | "cempedak" | "gula-melaka";

const BG: Record<Flavour, string> = {
  banana: "#fbe9b7",
  pandan: "#dfeacb",
  cempedak: "#f7d98a",
  "gula-melaka": "#ecd3bd",
};

/** Ingredient illustrations for the homepage story. Decorative: the name sits beside each one. */
export function FlavourArt({ flavour, className = "" }: { flavour: Flavour; className?: string }) {
  return (
    <svg viewBox="0 0 240 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className={className}>
      <rect x="-120" y="-120" width="480" height="480" fill={BG[flavour]} />
      <Drawing flavour={flavour} />
    </svg>
  );
}

/* Kept inside x 40-200, y 40-200 so nothing is cropped in either frame. */
function Drawing({ flavour }: { flavour: Flavour }) {
  switch (flavour) {
    case "banana":
      return (
        <g strokeLinejoin="round">
          <path d="M84 58 C56 104 74 172 150 188 C162 190 168 182 160 176 C118 156 100 112 102 60 Z" fill="#dda53c" />
          <path d="M92 56 C80 112 112 164 178 164 C190 163 192 154 183 150 C140 140 114 104 110 56 Z" fill="#edbd50" />
          <path d="M100 55 C104 102 140 138 190 128 C201 125 200 115 190 114 C152 114 126 90 118 53 Z" fill="#f6d271" />
          <path d="M82 62 L88 40 Q98 34 108 39 L120 56 Q101 68 82 62 Z" fill="#7a5a22" />
        </g>
      );
    case "pandan":
      return (
        <g>
          {[-42, 42, -22, 22, 0].map((deg, i) => (
            <g key={deg} transform={`rotate(${deg} 120 196)`}>
              <path d="M112 196 C104 130 110 78 120 44 C130 78 136 130 128 196 Z" fill={["#5f8a45", "#5f8a45", "#76a052", "#76a052", "#8fb566"][i]} />
              <path d="M120 60 V192" stroke="#3f6530" strokeOpacity="0.45" strokeWidth="2" />
            </g>
          ))}
          <rect x="104" y="172" width="32" height="12" rx="4" fill="#b8743a" />
        </g>
      );
    case "cempedak":
      return (
        <g>
          <path d="M120 40 V62" stroke="#6b4a1f" strokeWidth="9" strokeLinecap="round" />
          <ellipse cx="120" cy="128" rx="62" ry="74" fill="#a9812f" />
          <ellipse cx="120" cy="128" rx="51" ry="63" fill="#fbeec4" />
          {[
            [120, 88, 0],
            [94, 110, -28],
            [146, 110, 28],
            [94, 148, 28],
            [146, 148, -28],
            [120, 170, 0],
          ].map(([x, y, r]) => (
            <g key={`${x}-${y}`} transform={`rotate(${r} ${x} ${y})`}>
              <ellipse cx={x} cy={y} rx="14" ry="19" fill="#eda92f" />
              <ellipse cx={x} cy={y + 3} rx="6" ry="9" fill="#8a5a24" />
            </g>
          ))}
          <ellipse cx="120" cy="129" rx="7" ry="20" fill="#f3dc9c" />
        </g>
      );
    case "gula-melaka":
      return (
        <g>
          <path d="M66 142 v34 q0 18 54 18 t54 -18 v-34 Z" fill="#6d3a1a" />
          <ellipse cx="120" cy="142" rx="54" ry="18" fill="#8f5228" />
          <path d="M74 88 v34 q0 17 50 17 t50 -17 v-34 Z" fill="#7d4520" />
          <ellipse cx="124" cy="88" rx="50" ry="17" fill="#a9652f" />
          <path d="M92 86 q30 -12 60 -2" fill="none" stroke="#d29a5c" strokeWidth="4" strokeLinecap="round" />
          <path d="M150 62 l20 -14 l16 12 l-6 18 l-22 2 Z" fill="#a9652f" />
          <path d="M150 62 l20 -14 l-2 20 l-10 12 Z" fill="#c4824a" />
        </g>
      );
  }
}
