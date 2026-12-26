/**
 * I quattro stili dei graffiti: old school, bubble, wildstyle e tag con il fat cap.
 *
 * Le lettere sono disegnate qui da zero, senza caratteri di terzi e senza copiare pezzi reali. Ogni
 * funzione restituisce un pezzo in SVG centrato nell'origine, con le lettere alte 100: chi lo usa lo
 * sposta e lo scala con `put`.
 */

export const INK = {
  plum: "#33203F", petrol: "#1F6577", sky: "#58C4CF", mint: "#B9E9D6", yellow: "#FFD23F",
  orange: "#FF8A2B", red: "#F9482F", pink: "#FF7FA0", violet: "#7A4FA8", cream: "#FFF6E3",
} as const;

export type Random = () => number;
type Point = readonly [number, number];

/** Numeri casuali ripetibili: lo stesso seme dà sempre lo stesso disegno. */
export function seeded(seed: number): Random {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}

const n = (value: number) => String(Math.round(value * 100) / 100);
/** Sempre nello stesso verso: così, unite in un solo tracciato, due sagome che si incrociano non si bucano. */
function polygon(points: readonly Point[]): string {
  const area = points.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = points[(i + 1) % points.length];
    return sum + x * nextY - nextX * y;
  }, 0);
  return `M${(area < 0 ? [...points].reverse() : points).map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z`;
}
let lastId = 0;
const newId = () => `g${++lastId}`;

/** Sfumatura verticale a tappe [posizione 0..1, colore], tra due altezze del pezzo. */
function gradient(stops: readonly (readonly [number, string])[], top = -50, bottom = 50): { def: string; fill: string } {
  const id = newId();
  const marks = stops.map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`).join("");
  return { def: `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${top}" x2="0" y2="${bottom}">${marks}</linearGradient>`, fill: `url(#${id})` };
}

/** Mette un pezzo nel riquadro: centro, altezza delle lettere e rotazione (gradi). */
export function put(piece: string, x: number, y: number, height: number, turn = 0): string {
  return `<g transform="translate(${n(x)} ${n(y)}) rotate(${turn}) scale(${height / 100})">${piece}</g>`;
}

// --- Decorazioni ---------------------------------------------------------------------
/** Nuvola a bolle dietro il pezzo. */
function cloud(r: Random, width: number, height: number, color: string, edge: string): string {
  const count = Math.max(8, Math.round(width / 26));
  const puffs = Array.from({ length: count * 2 }, (_, i) => {
    const angle = (i / (count * 2)) * Math.PI * 2;
    return { x: (Math.cos(angle) * width) / 2, y: (Math.sin(angle) * height) / 2, size: 17 + r() * 13 };
  });
  const circles = (grow: number) => puffs.map((p) => `<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${n(p.size + grow)}"/>`).join("") + `<ellipse rx="${n(width / 2 + grow)}" ry="${n(height / 2 + grow)}"/>`;
  return `<g fill="${edge}">${circles(4)}</g><g fill="${color}">${circles(0)}</g>`;
}

export function star(x: number, y: number, size: number, color: string, edge: string = INK.plum): string {
  const points = Array.from({ length: 10 }, (_, i): Point => {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5 + 0.15;
    const k = i % 2 ? size * 0.44 : size;
    return [x + Math.cos(angle) * k, y + Math.sin(angle) * k];
  });
  return `<path d="${polygon(points)}" fill="${color}" stroke="${edge}" stroke-width="${n(size * 0.24)}" stroke-linejoin="round" paint-order="stroke"/>`;
}

/** Il lampo di luce a quattro punte sulle lettere. */
function glint(x: number, y: number, size: number): string {
  const k = size * 0.12;
  return `<path d="${polygon([[x, y - size], [x + k, y - k], [x + size, y], [x + k, y + k], [x, y + size], [x - k, y + k], [x - size, y], [x - k, y - k]])}" fill="${INK.cream}"/>`;
}

// --- Lettere a tratto: scheletri alti da 0 a 100 ---------------------------------------
interface Stroke { width: number; d: string; slit?: string }

/** Per i bubble: il pennello larghissimo le gonfia, `slit` sono i tagli che restano dei buchi. */
const BUBBLE: Readonly<Record<string, Stroke>> = {
  A: { width: 70, d: "M15 80Q24 40 35 21Q48 42 56 80M26 64H48", slit: "M35 43V52M36 76V102" },
  B: { width: 68, d: "M20 21V79M20 21H36A13 13 0 0 1 36 48H20M36 48H40A15 15 0 0 1 40 79H20", slit: "M31 35H38M31 64H41M58 48H78" },
  I: { width: 38, d: "M20 21Q17 50 20 79" },
  K: { width: 70, d: "M20 21V79M54 21Q40 42 24 50Q44 58 56 79", slit: "M39 -2V32M41 70V102M50 49H78" },
  L: { width: 58, d: "M20 21V78H46" },
  O: { width: 72, d: "M36 21C12 21 12 79 36 79C60 79 60 21 36 21Z", slit: "M36 43V57" },
  R: { width: 70, d: "M20 79V21H38A14 14 0 0 1 38 51H24M36 51Q50 60 54 79", slit: "M31 36H40M52 52H78M37 72V102" },
  S: { width: 66, d: "M50 26C36 14 14 22 19 38C24 52 48 46 50 62C52 80 28 84 14 74", slit: "M42 38H72M-6 59H24" },
  U: { width: 70, d: "M20 21V54C20 86 54 86 54 54V21", slit: "M37 -2V52" },
  0: { width: 72, d: "M36 21C12 21 12 79 36 79C60 79 60 21 36 21Z", slit: "M36 40V60" },
  8: { width: 68, d: "M34 21C14 21 14 46 34 47C56 48 58 79 34 79C10 79 12 48 34 47C54 46 54 21 34 21Z", slit: "M32 34H37M31 64H38" },
};

/** Per l'old school: stampatello squadrato, con gli angoli tagliati. */
const BLOCK: Readonly<Record<string, Stroke>> = {
  A: { width: 84, d: "M16 86V34L30 14H54L68 34V86M18 58H66" },
  B: { width: 82, d: "M18 14V86M18 14H52L62 24V40L52 50H20M52 50L66 60V76L56 86H18" },
  I: { width: 60, d: "M30 14V86M16 14H44M16 86H44" },
  K: { width: 84, d: "M18 14V86M66 14L34 50L68 86M20 50H34" },
  L: { width: 74, d: "M18 14V86H60V80" },
  M: { width: 104, d: "M16 86V14L52 56L88 14V86" },
  O: { width: 84, d: "M30 14H54L68 30V70L54 86H30L16 70V30Z" },
  R: { width: 84, d: "M18 86V14H54L66 26V42L54 54H20M44 54L68 86" },
  T: { width: 80, d: "M14 14H66M40 14V86" },
};

function row(letters: Readonly<Record<string, { width: number }>>, text: string, gap: number) {
  const widths = [...text].map((character) => {
    if (!Object.hasOwn(letters, character)) throw new Error(`Manca la lettera "${character}" per "${text}"`);
    return letters[character].width;
  });
  const total = widths.reduce((sum, width) => sum + width, 0) + gap * (text.length - 1);
  let left = -total / 2;
  const places = widths.map((width) => {
    const x = left;
    left += width + gap;
    return x;
  });
  return { places, total };
}

// --- Bubble --------------------------------------------------------------------------
export interface BubbleColors { top: string; bottom: string; line: string; glow: string; cloud?: string }

/** Throw-up: lettere gonfie che si accavallano, due colori, contorno spesso e riflessi. */
export function bubble(text: string, colors: BubbleColors, seed = 1): string {
  const r = seeded(seed * 733 + 5);
  const { places, total } = row(BUBBLE, text, -9);
  const { def, fill } = gradient([[0, colors.top], [0.42, colors.top], [0.62, colors.bottom], [1, colors.bottom]], 0, 100);
  const letters = [...text].map((character, i) => {
    const { width, d, slit } = BUBBLE[character];
    const at = `translate(${n(places[i])} ${n(-50 + (i % 2 ? 5 : -4) + (r() - 0.5) * 4)}) rotate(${n((r() - 0.5) * 14)} ${width / 2} 50)`;
    return { d, slit, at };
  });
  const all = (color: string, width: number, dx = 0, dy = 0) =>
    letters.map(({ d, at }) => `<path d="${d}" transform="translate(${dx} ${dy}) ${at}" stroke="${color}" stroke-width="${width}"/>`).join("");
  const faces = letters.map(({ d, slit, at }) => `<g transform="${at}">
    <path d="${d}" stroke="${colors.line}" stroke-width="46"/><path d="${d}" stroke="${fill}" stroke-width="36"/>
    ${slit ? `<path d="${slit}" stroke="${colors.line}" stroke-width="5.500"/>` : ""}
    <path d="M9 38Q8 24 15 14" stroke="${INK.cream}" stroke-width="5"/><path d="M9 48V49" stroke="${INK.cream}" stroke-width="5"/></g>`);
  return `<defs>${def}</defs>${colors.cloud ? cloud(r, total + 20, 78, colors.cloud, colors.line) : ""}
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">${all(colors.glow, 62, 3, 4)}${all(colors.line, 50, 7, 8)}${all(colors.line, 46)}${faces.join("")}</g>`;
}

// --- Old school ------------------------------------------------------------------------
export interface BlockColors { high: string; middle: string; low: string; side: string; line: string; cloud: string; accent: string }

/** Come sui treni di una volta: stampatello leggibile, blocco 3D, orizzonte dentro le lettere, nuvola e stelle. */
export function oldSchool(text: string, colors: BlockColors, seed = 1): string {
  const r = seeded(seed * 991 + 3);
  const { places, total } = row(BLOCK, text, 7);
  const { def, fill } = gradient([[0, colors.high], [0.5, colors.middle], [0.505, colors.line], [0.55, colors.line], [0.555, colors.low], [1, colors.middle]], 0, 100);
  const all = (color: string, width: number, shift = 0) =>
    [...text].map((character, i) => `<path d="${BLOCK[character].d}" transform="translate(${n(places[i] + shift)} ${n(-50 + shift)})" stroke="${color}" stroke-width="${width}"/>`).join("");
  const depth = Array.from({ length: 21 }, (_, i) => 14 - i * 0.7);
  const shines = [...text].map((_, i) => `<path d="M10 30V10H26" transform="translate(${n(places[i])} -50)" stroke="${INK.cream}" stroke-width="3"/>`).join("");
  const side = total / 2;
  const bubbles = Array.from({ length: 7 }, (_, i) => {
    const [x, y, size] = [(i / 6 - 0.5) * total * 0.96, (i % 2 ? 1 : -1) * (62 + r() * 6), 3 + r() * 5];
    return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(size)}" fill="${colors.accent}" stroke="${colors.line}" stroke-width="2.500"/>`;
  }).join("");
  return `<defs>${def}</defs>${cloud(r, total + 46, 112, colors.cloud, colors.line)}
    <g fill="none" stroke-linecap="square" stroke-linejoin="miter">${depth.map((k) => all(colors.line, 32, k)).join("")}${depth.map((k) => all(colors.side, 24, k)).join("")}
    ${all(colors.line, 32)}${all(fill, 23)}${shines}</g>${bubbles}${star(-side - 16, -34, 17, colors.accent, colors.line)}${star(side + 24, 34, 14, colors.accent, colors.line)}
    ${glint(-side + 14, -40, 13)}${glint(side - 16, -36, 9)}`;
}

// --- Wildstyle ---------------------------------------------------------------------------
/** Una lettera fatta di aste: da punto a punto con due larghezze, e frecce lungo una spezzata. */
interface Wild { width: number; bars: readonly (readonly [number, number, number, number, number, number])[]; arrows?: readonly { path: readonly Point[]; width: number; head: number }[] }

const WILD: Readonly<Record<string, Wild>> = {
  A: { width: 84, bars: [[6, 106, 34, -6, 26, 18], [26, 2, 72, 104, 18, 28], [10, 66, 82, 58, 16, 12]], arrows: [{ path: [[68, 96], [92, 100], [104, 124]], width: 13, head: 19 }] },
  D: { width: 80, bars: [[20, -8, 14, 106, 20, 27], [-4, 10, 60, 6, 13, 22], [54, 0, 76, 52, 21, 26], [78, 44, 50, 98, 25, 22], [64, 90, 0, 94, 23, 18]], arrows: [{ path: [[8, 94], [-16, 98], [-22, 122]], width: 12, head: 18 }] },
  G: { width: 84, bars: [[82, 8, 12, 14, 14, 23], [22, 4, 12, 92, 24, 27], [6, 88, 78, 88, 27, 20], [70, 98, 72, 50, 24, 20], [86, 52, 40, 54, 18, 12]], arrows: [{ path: [[70, 12], [92, 4], [98, -22]], width: 13, head: 19 }] },
  I: { width: 48, bars: [[26, -10, 20, 110, 21, 28], [0, 8, 52, 0, 12, 19], [-6, 96, 50, 94, 20, 13]] },
  L: { width: 74, bars: [[20, -14, 14, 98, 20, 28], [0, 12, 44, 2, 12, 16], [4, 90, 72, 86, 27, 20]], arrows: [{ path: [[60, 88], [86, 84], [94, 52]], width: 15, head: 21 }] },
  N: { width: 84, bars: [[14, 108, 18, -8, 28, 20], [8, 0, 70, 100, 20, 27], [68, 106, 70, 8, 27, 18]], arrows: [{ path: [[70, 30], [70, -6], [88, -26]], width: 15, head: 20 }] },
  O: { width: 80, bars: [[18, 0, 12, 98, 22, 28], [2, 12, 76, 6, 15, 24], [66, -4, 72, 100, 21, 27], [84, 86, 2, 92, 17, 26]] },
  R: { width: 84, bars: [[20, -10, 14, 110, 20, 28], [-6, 14, 70, 6, 12, 24], [62, 0, 70, 54, 23, 21], [80, 46, 24, 54, 16, 20], [36, 48, 76, 102, 20, 28]], arrows: [{ path: [[66, 92], [90, 104], [116, 100]], width: 14, head: 21 }] },
  S: { width: 82, bars: [[80, 6, 12, 14, 14, 25], [22, 4, 16, 58, 25, 23], [8, 50, 76, 48, 20, 24], [66, 42, 68, 96, 23, 26], [80, 88, 2, 92, 18, 26]], arrows: [{ path: [[14, 92], [-12, 90], [-20, 64]], width: 13, head: 19 }] },
  U: { width: 82, bars: [[20, -12, 14, 98, 20, 28], [4, 90, 78, 90, 28, 25], [68, 104, 72, 12, 27, 20]], arrows: [{ path: [[71, 30], [73, -8], [54, -26]], width: 15, head: 20 }] },
};

/** Asta con le estremità tagliate in orizzontale (se sta in piedi) o in verticale (se è sdraiata). */
function bar([x0, y0, x1, y1, w0, w1]: Wild["bars"][number]): string {
  const upright = Math.abs(y1 - y0) > Math.abs(x1 - x0);
  const k = 3.5; // il taglio pende un poco: dà le punte
  const [a, b] = [w0 / 2, w1 / 2];
  return polygon(upright ? [[x0 - a, y0 + k], [x0 + a, y0 - k], [x1 + b, y1 - k], [x1 - b, y1 + k]] : [[x0 + k, y0 - a], [x0 - k, y0 + a], [x1 - k, y1 + b], [x1 + k, y1 - b]]);
}

/** Freccia: un'asta a gomito che finisce con la punta. */
function arrow(path: readonly Point[], width: number, head: number): string[] {
  const half = width / 2;
  const parts: string[] = [];
  for (let i = 0; i + 1 < path.length; i++) {
    const [[x0, y0], [x1, y1]] = [path[i], path[i + 1]];
    const length = Math.hypot(x1 - x0, y1 - y0);
    const [dx, dy] = [(x1 - x0) / length, (y1 - y0) / length];
    const more = i + 2 < path.length ? half : 0; // riempie il gomito
    const [ex, ey] = [x1 + dx * more, y1 + dy * more];
    parts.push(polygon([[x0 - dy * half, y0 + dx * half], [x0 + dy * half, y0 - dx * half], [ex + dy * half, ey - dx * half], [ex - dy * half, ey + dx * half]]));
    if (!more) {
      const back: Point = [x1 - dx * head * 0.25, y1 - dy * head * 0.25];
      parts.push(polygon([[x1 + dx * head, y1 + dy * head], [back[0] - dy * head * 0.95, back[1] + dx * head * 0.95], [x1, y1], [back[0] + dy * head * 0.95, back[1] - dx * head * 0.95]]));
    }
  }
  return parts;
}

export interface WildColors { fill: readonly [string, string, string]; side: string; line: string; glow: string; back: string; detail: string }

/** Lettere spigolose, incastrate una nell'altra, con frecce, blocco 3D e alone. */
export function wildstyle(text: string, colors: WildColors, seed = 1): string {
  const r = seeded(seed * 577 + 11);
  const { places, total } = row(WILD, text, -8);
  const { def, fill } = gradient([[0, colors.fill[0]], [0.4, colors.fill[1]], [1, colors.fill[2]]], -8, 108);
  const letters = [...text].map((character, i) => {
    const { bars, arrows = [] } = WILD[character];
    return {
      at: `translate(${n(places[i])} ${n(-50 + (i % 2 ? 7 : -6))}) rotate(${n((r() - 0.5) * 9)} 40 50)`,
      parts: [...arrows.flatMap((a) => arrow(a.path, a.width, a.head)), ...bars.map(bar)],
      // l'ultima asta di alcune lettere torna sopra la lettera seguente: è l'incastro
      over: bar(bars[bars.length - 1]),
    };
  });
  const shapes = (parts: readonly string[], look: string) => parts.map((d) => `<path d="${d}" ${look}/>`).join("");
  const outline = (color: string, width: number) => `fill="${color}" stroke="${color}" stroke-width="${width}"`;
  const all = (color: string, width: number, dx = 0, dy = 0) => `<g transform="translate(${dx} ${dy})">${letters.map(({ at, parts }) => `<g transform="${at}">${shapes(parts, outline(color, width))}</g>`).join("")}</g>`;

  const face = (parts: readonly string[], details: string) => {
    const id = newId();
    return `${shapes(parts, outline(colors.line, 8))}<clipPath id="${id}"><path d="${parts.join("")}"/></clipPath>
      <g clip-path="url(#${id})">${shapes(parts, `fill="${INK.cream}"`)}<g transform="translate(2.200 2.600)">${shapes(parts, `fill="${fill}"`)}</g>${details}</g>`;
  };
  const details = () => {
    const chips = Array.from({ length: 5 }, () => {
      const [x, y, s] = [r() * 78, r() * 100, 6 + r() * 9];
      return `<path d="${polygon([[x, y], [x + s * 1.7, y - s * 0.5], [x + s * 0.9, y + s], [x - s * 0.5, y + s * 1.2]])}" fill="${colors.detail}"/>`;
    });
    const dots = Array.from({ length: 5 }, (_, i) => `<circle cx="${n(12 + i * 2)}" cy="${n(62 + i * 8)}" r="${n(3.4 - i * 0.4)}" fill="${INK.cream}"/>`);
    return chips.join("") + dots.join("");
  };
  const depth = Array.from({ length: 20 }, (_, i) => i * 0.7 - 14); // il blocco scende a sinistra
  // schegge dietro al pezzo: danno la spinta in avanti
  const shards = Array.from({ length: 9 }, (_, i) => {
    const x = (i / 8 - 0.5) * total * 1.05;
    const [up, down, lean] = [74 + r() * 26, 70 + r() * 20, (r() - 0.3) * 50];
    return polygon([[x - 30, -10], [x + lean, -up], [x + 30, -6], [x - lean * 0.7, down]]);
  });
  return `<defs>${def}</defs><g stroke-linejoin="miter" stroke-miterlimit="3">
    ${shapes(shards, outline(colors.back, 12))}
    ${all(colors.glow, 26, -5, 5)}
    ${depth.map((k) => all(colors.line, 10, k, -k)).join("")}${depth.map((k) => all(colors.side, 2, k, -k)).join("")}
    ${letters.map(({ at, parts }) => `<g transform="${at}">${face(parts, details())}</g>`).join("")}
    ${letters.slice(0, -1).map(({ at, over }, i) => (i % 2 ? "" : `<g transform="${at}">${face([over], "")}</g>`)).join("")}
    ${glint(-total / 2 + 22, -48, 15)}${glint(total * 0.22, -36, 11)}</g>`;
}

// --- Tag con il fat cap -------------------------------------------------------------------
/** Corsivo a mano: un gesto per tratto, senza riempimento. `drip` sono i punti da cui cola. */
const HAND: Readonly<Record<string, { width: number; strokes: readonly string[]; drip?: readonly Point[] }>> = {
  A: { width: 72, strokes: ["M0 98C16 70 30 32 38 4C44 38 52 72 66 100", "M-6 68C18 56 44 56 78 62"], drip: [[66, 100]] },
  B: { width: 68, strokes: ["M16 4C14 36 12 66 12 98", "M0 16C36 -8 66 6 54 30C48 42 30 47 18 47C54 42 74 60 58 82C46 98 18 100 -4 88"], drip: [[42, 95]] },
  E: { width: 62, strokes: ["M60 10C30 -2 8 12 14 30C18 44 34 47 44 44C18 46 0 62 8 80C18 102 48 96 66 80"], drip: [[30, 97]] },
  I: { width: 34, strokes: ["M20 6C14 40 14 70 16 98"], drip: [[16, 98]] },
  K: { width: 74, strokes: ["M14 2L8 98", "M68 0C50 28 32 44 12 54C34 58 52 80 84 102"], drip: [[8, 98]] },
  L: { width: 60, strokes: ["M22 0C14 40 10 70 8 92C28 82 48 86 68 96"], drip: [[8, 92]] },
  N: { width: 72, strokes: ["M4 100C10 60 12 30 8 4C26 40 44 70 60 96C60 60 62 30 70 -4"], drip: [[60, 96]] },
  O: { width: 68, strokes: ["M42 6C4 8 -4 92 34 94C74 94 76 12 32 10"], drip: [[34, 94]] },
  R: { width: 72, strokes: ["M16 4L8 100", "M0 18C30 -6 70 2 62 28C56 48 30 51 16 51C36 56 52 78 84 100"], drip: [[8, 100]] },
  S: { width: 62, strokes: ["M64 12C40 -4 10 12 18 32C26 50 66 46 62 70C58 96 20 100 -2 82"], drip: [[32, 94]] },
  T: { width: 66, strokes: ["M-4 14C24 2 50 12 78 2", "M38 10C32 44 30 70 28 100"], drip: [[28, 100]] },
  U: { width: 66, strokes: ["M8 6C2 60 6 94 30 94C54 94 60 50 62 4C60 40 60 70 66 98"], drip: [[30, 94]] },
  V: { width: 66, strokes: ["M0 2C12 40 22 72 30 98C40 60 52 28 72 -4"], drip: [[30, 98]] },
  0: { width: 68, strokes: ["M42 6C4 8 -4 92 34 94C74 94 76 12 32 10", "M66 -6L6 106"], drip: [[34, 94]] },
  8: { width: 64, strokes: ["M58 16C40 -8 4 8 18 32C30 52 68 56 58 82C48 106 2 98 12 70C20 50 56 44 58 16"], drip: [[36, 97]] },
};

/** Tag: tratto largo e tondo, bordo sfumato dalla vernice, colature, schizzi, corona e sottolineatura. */
export function fatCapTag(text: string, color: string, options: { crown?: boolean; line?: boolean; cap?: number } = {}, seed = 1): string {
  const r = seeded(seed * 389 + 7);
  const { crown = false, line = true, cap = 13 } = options;
  const { places, total } = row(HAND, text, 5);
  const strokes: string[] = [];
  const drips: string[] = [];
  [...text].forEach((character, i) => {
    const { strokes: own, drip = [] } = HAND[character];
    const at = `translate(${n(places[i])} ${n(-50 + (r() - 0.5) * 14)}) rotate(${n((r() - 0.5) * 10)} 30 50)`;
    strokes.push(...own.map((d) => `<path d="${d}" transform="${at}"/>`));
    for (const [x, y] of drip) {
      if (r() < 0.3) continue;
      const length = 16 + r() * 34;
      drips.push(`<path d="M${x} ${y}V${n(y + length)}" transform="${at}" stroke-width="3.200"/><circle cx="${x}" cy="${n(y + length)}" r="2.700" transform="${at}" fill="${color}" stroke="none"/>`);
    }
  });
  const [left, right] = [-total / 2, total / 2];
  if (crown) strokes.push(`<path d="M${n(left + 4)} -70L${n(left - 4)} -98L${n(left + 16)} -82L${n(left + 28)} -106L${n(left + 40)} -82L${n(left + 60)} -98L${n(left + 52)} -70Z"/>`);
  if (line) strokes.push(`<path d="M${n(right + 8)} 60C${n(right * 0.3)} 70 ${n(left * 0.4)} 66 ${n(left - 12)} 78C${n(left * 0.3)} 76 ${n(right * 0.5)} 80 ${n(right + 20)} 74"/>`);
  else strokes.push(`<path d="M${n(right + 12)} -48L${n(right + 9)} -30M${n(right + 28)} -46L${n(right + 24)} -28"/>`);
  const specks = Array.from({ length: 34 }, () => {
    const [x, y] = [(r() - 0.5) * (total + 50), (r() - 0.5) * 150];
    return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(0.5 + r() ** 3 * 2.4)}"/>`;
  });
  const id = newId();
  // skewX inclina la scritta in avanti, ma le colature restano dritte quasi del tutto
  return `<defs><filter id="${id}" x="-20%" y="-30%" width="140%" height="160%"><feGaussianBlur stdDeviation="3.200"/></filter></defs>
    <g transform="skewX(-9)" fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round">
    <g stroke-width="${cap + 7}" opacity=".5" filter="url(#${id})">${strokes.join("")}</g>
    <g stroke-width="${cap}">${strokes.join("")}</g>${drips.join("")}<g fill="${color}" stroke="none" opacity=".75">${specks.join("")}</g></g>`;
}
