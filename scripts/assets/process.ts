/**
 * Pipeline degli asset (ADR 0004): per ogni GLB esportato in `assets-src/<categoria>/<nome>/export/`
 * controlla le convenzioni, ottimizza e scrive il risultato in `public/assets/`.
 *
 *   assets-src/locations/test-park/export/test-park.glb
 *     → public/assets/locations/test-park/test-park.glb
 *
 * Uso: npm run assets                 tutti gli asset
 *      npm run assets -- tombstoned   solo quelli indicati
 */
import { readdir, mkdir, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import type { Animation, AnimationChannel, Document, Node } from "@gltf-transform/core";
import { dedup, meshopt, prune, textureCompress } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";
import { createIO } from "./io.ts";
import { type AssetKind, externalImages, fileSizeError, validateDocument } from "./validate.ts";

const ROOT = path.resolve(import.meta.dirname, "../..");
const SOURCE_DIR = path.join(ROOT, "assets-src");
const OUTPUT_DIR = path.join(ROOT, "public", "assets");

async function findExports(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const found: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await findExports(full)));
    else if (entry.name.endsWith(".glb") && path.basename(dir) === "export") found.push(full);
  }
  return found;
}

/** assets-src/<categoria>/<nome>/export/<file>.glb → public/assets/<categoria>/<nome>/<file>.glb */
function outputPathFor(source: string): string {
  const relative = path.relative(SOURCE_DIR, source).split(path.sep).filter((part) => part !== "export");
  return path.join(OUTPUT_DIR, ...relative);
}

const KINDS: Record<string, AssetKind> = { locations: "location", characters: "character" };

/** Sotto questa differenza tra le chiavi una traccia è ferma (metri, o componenti di una rotazione). */
const STILL = 1e-5;

/**
 * Le tracce delle animazioni che non cambiano mai (dita, scale, quasi tutte le posizioni) tengono una chiave sola: stessa
 * posa, e un personaggio pesa circa un quarto in meno.
 */
function singleKeyForStillTracks(doc: Document): void {
  for (const sampler of doc.getRoot().listAnimations().flatMap((animation) => animation.listSamplers())) {
    const [input, output] = [sampler.getInput(), sampler.getOutput()];
    const [times, values] = [input?.getArray(), output?.getArray()];
    if (!input || !output || !times || !values || times.length < 2 || sampler.getInterpolation() === "CUBICSPLINE") continue;
    const size = output.getElementSize();
    if (values.some((value, i) => Math.abs(value - values[i % size]) > STILL)) continue;
    // copie: la stessa traccia può servire ad altre animazioni
    sampler.setInput(input.clone().setArray(times.slice(0, 1)));
    sampler.setOutput(output.clone().setArray(values.slice(0, size)));
  }
}

/**
 * Quello che resta fermo allo stesso modo in tutte le animazioni (dita, scale, quasi tutte le posizioni) si scrive una volta sola,
 * nell'osso: la posa è la stessa, e un personaggio con decine di animazioni pesa molto meno, perché ogni traccia occupa posto
 * anche se non si muove.
 */
function dropSharedStillTracks(doc: Document): void {
  const animations = doc.getRoot().listAnimations();
  const tracks = new Map<string, { node: Node; property: "translation" | "rotation" | "scale"; channels: { animation: Animation; channel: AnimationChannel }[] }>();
  const nodes = doc.getRoot().listNodes();
  for (const animation of animations) {
    for (const channel of animation.listChannels()) {
      const [node, property] = [channel.getTargetNode(), channel.getTargetPath()];
      if (!node || !property || property === "weights") continue;
      const key = `${nodes.indexOf(node)}/${property}`;
      const track = tracks.get(key) ?? { node, property, channels: [] };
      track.channels.push({ animation, channel });
      tracks.set(key, track);
    }
  }
  for (const { node, property, channels } of tracks.values()) {
    if (channels.length < animations.length) continue;
    const outputs = channels.map(({ channel }) => channel.getSampler()!.getOutput()!);
    const value: number[] = outputs[0].getElement(0, []);
    if (outputs.some((output) => output.getCount() !== 1 || output.getElement<number[]>(0, []).some((x, i) => Math.abs(x - value[i]) > STILL))) continue;
    if (property === "translation") node.setTranslation(value as [number, number, number]);
    else if (property === "scale") node.setScale(value as [number, number, number]);
    else node.setRotation(value as [number, number, number, number]);
    for (const { animation, channel } of channels) {
      const sampler = channel.getSampler()!;
      animation.removeChannel(channel).removeSampler(sampler);
      channel.dispose();
      sampler.dispose();
    }
  }
}

const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;

async function main(): Promise<void> {
  const io = await createIO();
  const wanted = process.argv.slice(2);
  const sources = (await findExports(SOURCE_DIR)).filter((file) => wanted.length === 0 || wanted.includes(path.basename(file, ".glb")));
  if (sources.length === 0) {
    console.log(`Nessun file trovato in assets-src/**/export/*.glb${wanted.length > 0 ? ` per: ${wanted.join(", ")}` : ""}`);
    return;
  }

  let failed = 0;
  for (const source of sources) {
    const label = path.relative(ROOT, source);
    const kind = KINDS[path.relative(SOURCE_DIR, source).split(path.sep)[0]] ?? "other";
    const doc = await io.read(source);

    const { errors, triangles } = validateDocument(doc, kind);
    const output = outputPathFor(source);
    const images = externalImages(doc);
    for (const image of images) {
      if (!existsSync(path.join(path.dirname(output), image))) errors.push(`manca l'immagine ${image} accanto a ${path.relative(ROOT, output)}`);
    }
    if (errors.length > 0) {
      failed++;
      console.error(`✗ ${label}`);
      for (const error of errors) console.error(`    - ${error}`);
      continue;
    }

    singleKeyForStillTracks(doc);
    dropSharedStillTracks(doc);
    await doc.transform(
      dedup(),
      // keepLeaves: gli Empty SPAWN_ non hanno mesh ma vanno conservati.
      // keepAttributes: le uv di un'immagine esterna sembrano inutilizzate, ma servono al gioco.
      prune({ keepLeaves: true, keepExtras: true, keepAttributes: images.length > 0 }),
      // Quantizzazione + compressione meshopt (EXT_meshopt_compression): decodificata
      // nel browser dal decoder servito in locale (src/core/loaders.ts).
      // 16 bit: una mesh unita è lunga quanto tutto il contesto, con meno si perderebbero i centimetri.
      meshopt({ encoder: MeshoptEncoder, level: "high", quantizePosition: 16 }),
      textureCompress({ encoder: sharp, targetFormat: "webp" }),
    );

    // un file troppo pesante non si scrive: nel gioco resta quello di prima
    const result = await io.writeBinary(doc);
    const tooBig = fileSizeError(result.byteLength, kind);
    if (tooBig) {
      failed++;
      console.error(`✗ ${label}\n    - ${tooBig}`);
      continue;
    }
    await mkdir(path.dirname(output), { recursive: true });
    await writeFile(output, result);
    console.log(`✓ ${label} → ${path.relative(ROOT, output)}  ${kb((await stat(source)).size)} → ${kb(result.byteLength)}, ${triangles} triangoli`);
  }

  if (failed > 0) {
    console.error(`\n${failed} file con errori: correggili in Blender e riesporta.`);
    process.exitCode = 1;
  }
}

await main();
