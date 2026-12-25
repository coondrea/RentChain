// Ilustrația unui NFT, desenată în SVG din nume și id. Nu se salvează nicăieri:
// același obiect arată mereu la fel, fiindcă depinde doar de datele lui.

const PALETTES = [
  { ground: "#23407a", main: "#e9eef9", accent: "#f0b93a" },
  { ground: "#17694b", main: "#f5e6bb", accent: "#e98b2a" },
  { ground: "#7d2f50", main: "#f6d3c4", accent: "#f0b93a" },
  { ground: "#1c6076", main: "#d3eef4", accent: "#f0a35b" },
  { ground: "#8a4a17", main: "#ffe6bd", accent: "#5fb7a6" },
  { ground: "#47408f", main: "#dcd9ff", accent: "#f2a0b5" },
];

const SHAPES = {
  sword: ({ main, accent }) => (
    <g transform="rotate(45 48 48)">
      <path d="M48 6 L54 17 V60 H42 V17 Z" fill={main} />
      <rect x="31" y="60" width="34" height="6" rx="3" fill={accent} />
      <rect x="45" y="66" width="6" height="15" fill={main} />
      <circle cx="48" cy="85" r="5" fill={accent} />
    </g>
  ),
  shield: ({ main, accent }) => (
    <>
      <path d="M48 13 L77 23 V46 C77 65 64 77 48 85 C32 77 19 65 19 46 V23 Z" fill={main} />
      <path d="M48 13 L77 23 V46 H48 Z M48 46 V85 C32 77 19 65 19 46 Z" fill={accent} />
    </>
  ),
  map: ({ ground, main, accent }) => (
    <>
      <path d="M15 27 L37 19 V70 L15 78 Z M59 27 L81 19 V70 L59 78 Z" fill={main} />
      <path d="M37 19 L59 27 V78 L37 70 Z" fill={main} opacity="0.75" />
      <path
        d="M23 64 C31 46 42 66 49 50 S60 42 65 40"
        fill="none"
        stroke={ground}
        strokeWidth="3"
        strokeDasharray="5 4"
      />
      <path d="M66 31 L75 40 M75 31 L66 40" stroke={accent} strokeWidth="4.5" />
    </>
  ),
  ring: ({ main, accent }) => (
    <>
      <circle cx="48" cy="58" r="22" fill="none" stroke={main} strokeWidth="8" />
      <path d="M34 22 L41 12 H55 L62 22 L48 39 Z" fill={accent} />
    </>
  ),
  helmet: ({ ground, main, accent }) => (
    <>
      <path d="M48 4 C60 8 66 16 66 26 H48 Z" fill={accent} />
      <path d="M21 54 C21 30 32 17 48 17 C64 17 75 30 75 54 V80 H21 Z" fill={main} />
      <path d="M30 46 H66 V53 H52 V80 H44 V53 H30 Z" fill={ground} />
    </>
  ),
  bow: ({ main, accent }) => (
    <>
      <path d="M34 11 C78 26 78 70 34 85" fill="none" stroke={main} strokeWidth="7" />
      <path d="M34 11 V85" stroke={main} strokeWidth="2" />
      <path d="M13 48 H76" stroke={accent} strokeWidth="4" />
      <path d="M86 48 L73 40 V56 Z" fill={accent} />
    </>
  ),
  spear: ({ main, accent }) => (
    <g transform="rotate(45 48 48)">
      <rect x="45" y="28" width="6" height="66" fill={main} />
      <path d="M48 0 L59 21 L48 36 L37 21 Z" fill={accent} />
    </g>
  ),
};

// Cuvinte din nume care aleg un desen anume.
const KEYWORDS = [
  [/\b(sabie|sabia|spada|palos)\b/, "sword"],
  [/\b(scut|scutul|pavaza)\b/, "shield"],
  [/\b(harta|harti)\b/, "map"],
  [/\b(inel|inelul|verigheta)\b/, "ring"],
  [/\b(coif|coiful|casca)\b/, "helmet"],
  [/\b(arc|arcul|arbaleta)\b/, "bow"],
  [/\b(lance|lancea|sulita)\b/, "spear"],
];

function shapeFor(name) {
  const plain = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return KEYWORDS.find(([pattern]) => pattern.test(plain))?.[1];
}

/** Pentru nume fără desen propriu: un cristal cu formă calculată din nume și id. */
function Crystal({ seed, main, accent }) {
  let state = seed;
  const next = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const sides = 5 + Math.floor(next() * 4);
  const points = Array.from({ length: sides }, (_, index) => {
    const angle = (index / sides) * 2 * Math.PI - Math.PI / 2;
    const radius = 25 + next() * 13;
    return [48 + radius * Math.cos(angle), 48 + radius * Math.sin(angle)];
  });
  return points.map(([x, y], index) => {
    const [nextX, nextY] = points[(index + 1) % sides];
    return (
      <path
        key={index}
        d={`M48 48 L${x} ${y} L${nextX} ${nextY} Z`}
        fill={index % 2 ? accent : main}
        opacity={0.7 + next() * 0.3}
      />
    );
  });
}

export default function ItemArt({ name, tokenId }) {
  const id = Number(tokenId);
  const palette = PALETTES[(id - 1) % PALETTES.length];
  const Shape = SHAPES[shapeFor(name)];
  const seed = [...name].reduce((sum, char) => (sum * 31 + char.codePointAt(0)) % 1000003, id) + 1;

  return (
    <svg className="art" viewBox="0 0 96 96" aria-hidden="true">
      <rect width="96" height="96" fill={palette.ground} />
      {Shape ? <Shape {...palette} /> : <Crystal seed={seed} {...palette} />}
    </svg>
  );
}
