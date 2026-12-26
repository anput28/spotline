/**
 * Disegna le immagini del Tombstoned, separate dalla geometria: i graffiti e la rete della recinzione.
 *
 *   npm run graffiti
 *
 * Tutto è originale, lettere comprese: gli stili sono in graffiti-stili.ts, qui si decide che cosa va in
 * ogni riquadro. Lo script sovrascrive graffiti.png: se i graffiti sono stati sostituiti con un'altra immagine, non va rieseguito.
 * I riquadri dell'immagine sono in tombstoned.style.json, letto anche da build_tombstoned.py.
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp, { type Sharp } from "sharp";
import { type BlockColors, bubble, fatCapTag, INK, oldSchool, put, wildstyle, type WildColors } from "./graffiti-stili.ts";
import style from "./tombstoned.style.json" with { type: "json" };

const FOLDER = path.resolve(import.meta.dirname, "../../public/assets/locations/tombstoned");
/** Il fondo di ogni riquadro sborda un poco, così da lontano i riquadri vicini non si mescolano. */
const BLEED = 6;
const WHITE = "#FFFFFF";
/** Lato dell'immagine salvata: i riquadri sono su 4096, ma a quella misura la grafica integrata perde qualche fotogramma. */
const IMAGE_SIZE = 3072;

type RegionName = keyof typeof style.graffiti.regions;

const HOT: WildColors = { fill: [INK.yellow, INK.orange, INK.red], side: INK.petrol, line: INK.plum, glow: INK.mint, back: INK.sky, detail: INK.pink };
const COLD: WildColors = { fill: [INK.mint, INK.sky, INK.petrol], side: INK.red, line: INK.plum, glow: INK.yellow, back: INK.pink, detail: INK.violet };
const CANDY: WildColors = { fill: [INK.cream, INK.pink, INK.violet], side: INK.petrol, line: INK.plum, glow: INK.yellow, back: INK.orange, detail: INK.sky };
const SUNSET: BlockColors = { high: INK.yellow, middle: INK.orange, low: INK.red, side: INK.petrol, line: INK.plum, cloud: INK.sky, accent: INK.yellow };
const SEA: BlockColors = { high: INK.cream, middle: INK.sky, low: INK.petrol, side: INK.red, line: INK.plum, cloud: INK.yellow, accent: INK.pink };

/** Che cosa c'è in ogni riquadro (largo w, alto h): pezzi interi, con i tag negli spazi tra l'uno e l'altro. */
const PIECES: Record<RegionName, (w: number, h: number) => string[]> = {
  spalla: (w, h) => [
    put(fatCapTag("LEVANTE", INK.red, { crown: true }, 2), w * 0.17, h * 0.83, h * 0.13, -2),
    put(fatCapTag("SOUL", INK.petrol, {}, 3), w * 0.84, h * 0.82, h * 0.13, 2),
    put(oldSchool("BARI", SUNSET, 1), w * 0.165, h * 0.47, h * 0.28, -2),
    put(wildstyle("GRIND", COLD, 2), w * 0.505, h * 0.49, h * 0.33),
    put(bubble("080", { top: INK.pink, bottom: INK.red, line: INK.plum, glow: INK.cream, cloud: INK.mint }, 3), w * 0.84, h * 0.46, h * 0.36, 3),
  ],
  cimitero: (w, h) => [
    put(bubble("SOUL", { top: INK.cream, bottom: INK.sky, line: INK.plum, glow: INK.red }, 4), w * 0.1, h * 0.4, h * 0.52, -2),
    put(fatCapTag("TRULLO", INK.violet, { crown: true }, 5), w * 0.27, h * 0.44, h * 0.3, -3),
    put(oldSchool("ROLL", SEA, 5), w * 0.46, h * 0.4, h * 0.48),
    put(fatCapTag("080", INK.red, {}, 6), w * 0.62, h * 0.38, h * 0.38, 3),
    put(wildstyle("ROUND", HOT, 6), w * 0.79, h * 0.42, h * 0.38),
    put(fatCapTag("NILO", INK.petrol, { line: false }, 7), w * 0.94, h * 0.38, h * 0.26, -5),
  ],
  parete: (w, h) => [
    put(fatCapTag("BARI", INK.red, { crown: true }, 8), w * 0.085, h * 0.54, h * 0.36, -4),
    put(bubble("ROLL", { top: INK.mint, bottom: INK.sky, line: INK.plum, glow: INK.yellow }, 8), w * 0.265, h * 0.49, h * 0.6, -2),
    put(bubble("SK8", { top: INK.yellow, bottom: INK.orange, line: INK.plum, glow: INK.mint, cloud: INK.petrol }, 9), w * 0.468, h * 0.48, h * 0.54, 2),
    put(oldSchool("TOMB", SUNSET, 9), w * 0.695, h * 0.48, h * 0.44),
    put(fatCapTag("SOUL", INK.violet, {}, 10), w * 0.915, h * 0.48, h * 0.36, 4),
  ],
  // a destra questa faccia è tagliata in diagonale: il pezzo sta verso i ledge
  funboxFronte: (w, h) => [put(wildstyle("SOL", HOT, 11), w * 0.4, h * 0.52, h * 0.42)],
  funboxRetro: (w, h) => [put(oldSchool("KO", SEA, 12), w * 0.72, h * 0.5, h * 0.44, 2), put(fatCapTag("NO", INK.red, { line: false }, 12), w * 0.36, h * 0.68, h * 0.26, -4)],
  funboxLato: (w, h) => [put(bubble("BARI", { top: INK.pink, bottom: INK.violet, line: INK.plum, glow: INK.yellow }, 13), w * 0.5, h * 0.52, h * 0.62, -2)],
  ingressoSinistra: (w, h) => [put(bubble("OK", { top: INK.yellow, bottom: INK.red, line: INK.plum, glow: INK.sky }, 14), w * 0.5, h * 0.55, h * 0.52, -4)],
  ingressoDestra: (w, h) => [put(fatCapTag("SK8", INK.petrol, { crown: true, cap: 15 }, 15), w * 0.48, h * 0.6, h * 0.42, -5)],
  internoSinistra: (w, h) => [put(wildstyle("ROLL", CANDY, 16), w * 0.5, h * 0.54, h * 0.5)],
  internoDestra: (w, h) => [put(oldSchool("BLOK", SUNSET, 17), w * 0.5, h * 0.55, h * 0.44, -2)],
  miniA: (w, h) => [put(fatCapTag("VOLA", INK.red, { cap: 14 }, 18), w * 0.48, h * 0.5, h * 0.46, -3)],
  miniARetro: (w, h) => [put(bubble("SOL", { top: INK.cream, bottom: INK.yellow, line: INK.plum, glow: INK.red }, 19), w * 0.48, h * 0.52, h * 0.6, 3)],
  miniB: (w, h) => [put(wildstyle("RAID", COLD, 20), w * 0.5, h * 0.5, h * 0.42)],
  miniBRetro: (w, h) => [put(fatCapTag("LINEA", INK.violet, { cap: 14 }, 21), w * 0.5, h * 0.5, h * 0.42, -2)],
  pilaSinistra: (w, h) => [
    put(fatCapTag("SUB", INK.red, { line: false }, 22), w * 0.5, h * 0.3, h * 0.2, -6),
    put(bubble("BA", { top: INK.mint, bottom: INK.sky, line: INK.plum, glow: INK.yellow }, 22), w * 0.5, h * 0.66, h * 0.34, 3),
  ],
  pilaDestra: (w, h) => [
    put(oldSchool("RK", SUNSET, 23), w * 0.48, h * 0.62, h * 0.26, -3),
    put(fatCapTag("080", INK.petrol, { line: false }, 23), w * 0.5, h * 0.24, h * 0.18, 4),
  ],
};

/** Un riquadro alla volta, tutti insieme: più rapido che disegnare l'immagine intera. */
async function graffiti(): Promise<Sharp> {
  const { size, regions } = style.graffiti;
  const layers = (Object.keys(regions) as RegionName[]).map(async (name) => {
    const { rect, background } = regions[name];
    const [x, y, w, h] = rect;
    const [left, top] = [Math.max(0, x - BLEED), Math.max(0, y - BLEED)];
    const [width, height] = [Math.min(size, x + w + BLEED) - left, Math.min(size, y + h + BLEED) - top];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${style.colors[background as keyof typeof style.colors]}"/>
      <g transform="translate(${x - left} ${y - top})">${PIECES[name](w, h).join("")}</g></svg>`;
    return { input: await sharp(Buffer.from(svg), { unlimited: true }).png({ compressionLevel: 1 }).toBuffer(), left, top };
  });
  return sharp({ create: { width: size, height: size, channels: 3, background: WHITE } }).composite(await Promise.all(layers));
}

/** Rete a rombi, una sola maglia che si ripete: bianca, il colore lo dà il file 3D. */
const NET_SIZE = 128;
function net(): string {
  const lines = [-1, 0, 1, 2].flatMap((k) => [`M${k * 64 - 64}-64L${k * 64 + 192} 192`, `M${k * 64 - 64} 192L${k * 64 + 192}-64`]);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${NET_SIZE}" height="${NET_SIZE}"><path d="${lines.join("")}" stroke="${WHITE}" stroke-width="7"/></svg>`;
}

await mkdir(FOLDER, { recursive: true });
const png = { compressionLevel: 9 } as const;
const graffitiFile = path.join(FOLDER, style.graffiti.image);
await sharp(await (await graffiti()).png({ compressionLevel: 1 }).toBuffer()).resize(IMAGE_SIZE).removeAlpha().png({ ...png, palette: true, quality: 100, effort: 4 }).toFile(graffitiFile);

// Bianco anche dove è trasparente: altrimenti da lontano i fili si sporcano di nero.
const wires = await sharp(Buffer.from(net())).extractChannel("alpha").toBuffer();
const netFile = path.join(FOLDER, style.fence.image);
await sharp({ create: { width: NET_SIZE, height: NET_SIZE, channels: 3, background: WHITE } }).joinChannel(wires).png(png).toFile(netFile);
console.log(`✓ ${graffitiFile}\n✓ ${netFile}`);
