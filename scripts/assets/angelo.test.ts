import { statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadGrindCatalog } from "../../src/sim/tricks/catalog.ts";
import { loadGrabCatalog } from "../../src/sim/tricks/grabs.ts";
import { ANIMATION_TUNING, CLIPS, type ClipName, GRAB_CLIPS, grabClip, GRIND_CLIPS, grindClip } from "../../src/view/characterAnimation.ts";
import { COPING_REST } from "../../src/view/grindStance.ts";
import { boneTwist, type Frame, framesOf, gazeAngles, shoulderTwist } from "./clipSampler.ts";
import { createIO } from "./io.ts";
import { fileSizeError, validateDocument } from "./validate.ts";

/** Il file pubblicato, quello che carica il gioco. */
const FILE = path.resolve(import.meta.dirname, "../../public/assets/characters/angelo/angelo.glb");
const published = await (await createIO()).read(FILE);

/** Le animazioni in fakie a terra e in aria; quelle sui grind hanno i loro controlli. */
const FAKIE_CLIPS = CLIPS.filter((clip) => clip.includes("fakie") && !GRIND_CLIPS.includes(clip));

/** La spalla oltre cui guarda in fakie: la sinistra (1); solo ruotando a destra è l'altra, perché la testa guida la rotazione. */
const backSide = (clip: ClipName) => (clip === "spin_rotate_mirror_fakie" ? -1 : 1);

describe("Angelo pubblicato", () => {
  it("supera il controllo dei personaggi", () => {
    expect(validateDocument(published, "character").errors).toEqual([]);
    expect(fileSizeError(statSync(FILE).size, "character")).toBeNull();
  });

  it("è a tinte unite: nessuna immagine, un solo materiale con i colori nei vertici", () => {
    expect(published.getRoot().listTextures()).toEqual([]);
    expect(published.getRoot().listMaterials()).toHaveLength(1);
    const primitives = published.getRoot().listMeshes().flatMap((mesh) => mesh.listPrimitives());
    expect(primitives.every((primitive) => primitive.getAttribute("COLOR_0") !== null)).toBe(true);
  });

  it.each(FAKIE_CLIPS)("%s: spalle girate verso dove guarda di 50-60 gradi rispetto ai fianchi", (clip) => {
    const twists = framesOf(published, clip).map((frame) => shoulderTwist(frame) * backSide(clip));
    expect(Math.min(...twists)).toBeGreaterThanOrEqual(50);
    expect(Math.max(...twists)).toBeLessThanOrEqual(60);
  });
});

describe("Angelo pubblicato, sguardo in fakie", () => {
  it.each(FAKIE_CLIPS)("%s: guarda oltre la spalla, dove va, e non in alto", (clip) => {
    for (const { turn, up } of framesOf(published, clip).map(gazeAngles)) {
      expect(turn * backSide(clip)).toBeGreaterThan(112);
      expect(turn * backSide(clip)).toBeLessThan(130);
      expect(up).toBeGreaterThan(-5);
      expect(up).toBeLessThan(27);
    }
  });
});

describe.each<ClipName>(["idle", "push", "push_fakie", "brake", "brake_fakie"])("Angelo pubblicato, %s", (clip) => {
  const frames = framesOf(published, clip);

  it("si ripete senza scatti: posizioni e velocità tornano quelle dell'inizio", () => {
    const last = frames.length - 1;
    for (const bone of ["head", "pelvis", "hand_l", "hand_r", "foot_l", "foot_r"]) {
      expect(distance(frames[0].bone(bone), frames[last].bone(bone))).toBeLessThan(0.001);
      const jump = distance(step(frames[last - 1], frames[last], bone), step(frames[0], frames[1], bone));
      expect(jump, bone).toBeLessThan(0.012);
    }
  });

  it("un pattino è sempre in appoggio, e nessuno affonda", () => {
    for (const frame of frames) {
      const lowest = Math.min(frame.skate("l")[1], frame.skate("r")[1]);
      expect(lowest).toBeGreaterThan(-0.004);
      expect(lowest).toBeLessThan(0.004);
    }
  });

  it.runIf(clip !== "push")("tutti e due i pattini restano a terra", () => {
    for (const frame of frames) {
      expect(Math.max(frame.skate("l")[1], frame.skate("r")[1])).toBeLessThan(0.004);
    }
  });

  it("in ogni momento un pattino in appoggio porta il peso, senza scivolare di lato", () => {
    for (let i = 0; i < frames.length - 1; i++) {
      const steady = (["l", "r"] as const).some((side) =>
        frames[i].skate(side)[1] < 0.004 && Math.abs(step(frames[i], frames[i + 1], `foot_${side}`)[0]) < 0.002);
      expect(steady, `fotogramma ${i}`).toBe(true);
    }
  });
});

describe.each([
  { clip: "turn_left", side: 1, inside: "l", outside: "r" },
  { clip: "turn_right", side: -1, inside: "r", outside: "l" },
] as const)("Angelo pubblicato, $clip", ({ clip, side, inside, outside }) => {
  const frames = framesOf(published, clip);
  const down = (frame: Frame, foot: "l" | "r") => frame.skate(foot)[1] < 0.003;
  /** Un punto visto da terra: nel gioco intanto tutto il corpo gira. */
  const onGround = ([x, , z]: number[], i: number) => {
    const angle = (side * ANIMATION_TUNING.turnStepRate * i) / 30;
    return [x * Math.cos(angle) + z * Math.sin(angle), 0, z * Math.cos(angle) - x * Math.sin(angle)] as const;
  };

  it("si ripete senza scatti: dove ricomincia non cambia velocità più che nel resto del passo", () => {
    const last = frames.length - 1;
    const change = (bone: string, i: number, j: number) => distance(step(frames[i - 1], frames[i], bone), step(frames[j], frames[j + 1], bone));
    for (const bone of ["head", "pelvis", "hand_l", "hand_r", "foot_l", "foot_r"]) {
      expect(distance(frames[0].bone(bone), frames[last].bone(bone)), bone).toBeLessThan(0.001);
      const within = frames.slice(1, last).map((_, i) => change(bone, i + 1, i + 1));
      expect(change(bone, last, 0), bone).toBeLessThan(Math.max(0.012, 1.1 * Math.max(...within)));
    }
  });

  it("i pattini si alzano uno per volta, prima quello interno, e nessuno affonda", () => {
    expect(frames[0].skate(inside)[1]).toBeGreaterThan(0.03);
    for (const frame of frames) {
      expect(down(frame, "l") || down(frame, "r")).toBe(true);
      expect(Math.min(frame.skate("l")[1], frame.skate("r")[1])).toBeGreaterThan(-0.004);
    }
    for (const foot of [inside, outside]) expect(Math.max(...frames.map((frame) => frame.skate(foot)[1]))).toBeGreaterThan(0.04);
  });

  it("il pattino in appoggio resta fermo a terra mentre il corpo gira", () => {
    for (const foot of ["l", "r"] as const) {
      const planted = frames.slice(1).flatMap((frame, i) => (down(frames[i], foot) && down(frame, foot) ? [i] : []));
      expect(planted.length).toBeGreaterThan(5);
      for (const i of planted) {
        const [before, after] = [frames[i].skateSurface(foot), frames[i + 1].skateSurface(foot)];
        // due punti lontani: così si vede anche se il pattino gira su sé stesso
        for (const k of [0, before.length - 1]) expect(distance(onGround(before[k], i), onGround(after[k], i + 1)), `fotogramma ${i}`).toBeLessThan(0.004);
      }
    }
  });

  it("i pattini non si toccano", { timeout: 30_000 }, () => {
    expect(skateGap(frames)).toBeGreaterThan(0.02);
  });
});

describe.each([
  { clip: "crossover_left", side: 1, inside: "l", outside: "r" },
  { clip: "crossover_right", side: -1, inside: "r", outside: "l" },
  { clip: "crossover_left_fakie", side: 1, inside: "l", outside: "r" },
  { clip: "crossover_right_fakie", side: -1, inside: "r", outside: "l" },
] as const)("Angelo pubblicato, $clip", ({ clip, side, inside, outside }) => {
  const frames = framesOf(published, clip);
  /** Quanto il pattino esterno sta più in fuori di quello interno: negativo a gambe incrociate (m). */
  const apart = (frame: Frame) => (frame.bone(`foot_${inside}`)[0] - frame.bone(`foot_${outside}`)[0]) * side;

  it("comincia a gambe aperte, le incrocia con l'esterno davanti e le riapre", () => {
    expect(apart(frames[0])).toBeGreaterThan(0.2);
    expect(apart(frames.at(-1)!)).toBeCloseTo(apart(frames[0]), 2);
    const crossed = frames.filter((frame) => apart(frame) < -0.1);
    expect(crossed.length).toBeGreaterThan(3);
    for (const frame of crossed) expect(frame.bone(`foot_${outside}`)[2]).toBeGreaterThan(frame.bone(`foot_${inside}`)[2] + 0.15);
  });

  it("un pattino è sempre in appoggio, nessuno affonda, e si alzano tutti e due", () => {
    for (const frame of frames) {
      const lowest = Math.min(frame.skate("l")[1], frame.skate("r")[1]);
      expect(lowest).toBeGreaterThan(-0.004);
      expect(lowest).toBeLessThan(0.004);
    }
    for (const foot of ["l", "r"] as const) expect(Math.max(...frames.map((frame) => frame.skate(foot)[1]))).toBeGreaterThan(0.03);
  });

  it("il corpo pende verso l'interno della curva", () => {
    for (const frame of frames) expect((frame.bone("head")[0] - (frame.bone("foot_l")[0] + frame.bone("foot_r")[0]) / 2) * side).toBeGreaterThan(0.08);
  });

  it("i pattini non si toccano", { timeout: 30_000 }, () => {
    expect(skateGap(frames)).toBeGreaterThan(0.015);
  });
});

describe.each(["", "_fakie"])("Angelo pubblicato, salto%s", (stance) => {
  const clip = (name: string) => framesOf(published, `${name}${stance}`);
  const lowest = (frame: Frame) => Math.min(frame.skate("l")[1], frame.skate("r")[1]);

  it.each(["jump_charge", "land_impact", "land_recover"])("%s: tutti e due i pattini a terra, senza affondare", (name) => {
    for (const frame of clip(name)) {
      expect(lowest(frame)).toBeGreaterThan(-0.004);
      expect(Math.max(frame.skate("l")[1], frame.skate("r")[1])).toBeLessThan(0.004);
    }
  });

  it("allo stacco le gambe si distendono, poi si raccolgono, senza mai affondare", () => {
    const frames = clip("jump_takeoff");
    const legs = frames.map((frame) => Math.min(extension(frame, "l"), extension(frame, "r")));
    const stretched = legs.indexOf(Math.max(...legs));
    expect(legs[stretched]).toBeGreaterThan(0.93);
    expect(stretched).toBeGreaterThan(0);
    expect(legs.at(-1)).toBeLessThan(0.75);
    for (const frame of frames) expect(lowest(frame)).toBeGreaterThan(-0.004);
  });

  it("all'impatto il bacino scende fino in fondo, poi risale", () => {
    const height = (frame: Frame) => frame.bone("pelvis")[1];
    const [impact, back] = [clip("land_impact"), clip("land_recover")];
    expect(height(impact[0]) - height(impact.at(-1)!)).toBeGreaterThan(0.2);
    expect(height(back.at(-1)!) - height(back[0])).toBeGreaterThan(0.15);
  });

  it.each([
    ["jump_charge", "jump_takeoff"],
    ["jump_takeoff", "air"],
    ["land_impact", "land_recover"],
  ])("%s finisce nella posa in cui comincia %s", (before, after) => {
    const [last, first] = [clip(before).at(-1)!, clip(after)[0]];
    for (const bone of ["head", "pelvis", "hand_l", "hand_r", "foot_l", "foot_r"]) {
      expect(distance(last.bone(bone), first.bone(bone)), bone).toBeLessThan(0.03);
    }
  });
});

/** Le ruote più indietro e più avanti di ogni pattino (numeri dei punti di skateSurface), viste da fermo con le ruote a terra. */
const wheelEnds = Object.fromEntries((["l", "r"] as const).map((side) => {
  const wheels = framesOf(published, "idle")[0].skateSurface(side).map((p, i) => ({ p, i })).filter(({ p }) => p[1] < 0.004).sort((a, b) => a.p[2] - b.p[2]);
  return [side, [wheels[0].i, wheels[wheels.length - 1].i]];
})) as Record<"l" | "r", number[]>;

/** Quanto la punta del pattino è inclinata verso il basso (gradi, negativa se è in su). */
function toesDown(frame: Frame, side: "l" | "r"): number {
  const [heel, toe] = frame.skateSurface(side, wheelEnds[side]);
  return (Math.asin((heel[1] - toe[1]) / distance(heel, toe)) * 180) / Math.PI;
}

/** Dov'è un osso rispetto a un pattino (m): verso l'esterno e verso la punta dalla caviglia, e in alto dal fondo delle ruote. */
function onSkate(frame: Frame, side: "l" | "r", bone: string): { across: number; along: number; height: number } {
  const [heel, toe] = frame.skateSurface(side, wheelEnds[side]);
  const ankle = frame.bone(`foot_${side}`);
  const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a: number[]) => a.map((x) => x / Math.hypot(...a));
  const forward = unit(from(heel, toe));
  const lift = from(heel, ankle);
  const up = unit(lift.map((x, i) => x - dot(lift, forward) * forward[i]));
  const outward = [forward[1] * up[2] - forward[2] * up[1], forward[2] * up[0] - forward[0] * up[2], forward[0] * up[1] - forward[1] * up[0]]
    .map((x) => (side === "r" ? x : -x));
  const point = frame.bone(bone);
  return { across: dot(from(ankle, point), outward), along: dot(from(ankle, point), forward), height: dot(from(heel, point), up) };
}

describe("Angelo pubblicato, punte dei pattini in volo (Angelo, 2026-12-28)", () => {
  const flying: ClipName[] = ["air", "air_fakie", "spin_rotate", "spin_rotate_fakie", "spin_rotate_mirror", "spin_rotate_mirror_fakie", ...GRAB_CLIPS];

  it.each(flying)("%s: sempre ben in basso", (clip) => {
    for (const frame of framesOf(published, clip)) for (const side of ["l", "r"] as const) expect(toesDown(frame, side), side).toBeGreaterThan(clip === "safety" ? 30 : 45); // nel Safety meno (Angelo, 2026-12-29)
  });

  it.each<ClipName>(["jump_takeoff", "jump_takeoff_fakie"])("%s: le punte scendono soltanto, fino all'inclinazione del volo", (clip) => {
    const frames = framesOf(published, clip);
    const air = framesOf(published, clip === "jump_takeoff" ? "air" : "air_fakie")[0];
    for (const side of ["l", "r"] as const) {
      const angles = frames.map((frame) => toesDown(frame, side));
      for (let i = 1; i < angles.length; i++) expect(angles[i], `${side}, fotogramma ${i}`).toBeGreaterThan(angles[i - 1] - 0.5);
      expect(Math.abs(angles.at(-1)! - toesDown(air, side)), side).toBeLessThan(2);
    }
  });

  it.each<ClipName>(["land_impact", "land_impact_fakie", "spin_land", "spin_land_mirror", "spin_land_fakie"])("%s: a terra i pattini sono piatti dal primo istante", (clip) => {
    for (const frame of framesOf(published, clip)) for (const side of ["l", "r"] as const) expect(Math.abs(toesDown(frame, side)), side).toBeLessThan(1.5);
  });
});

// `side` è la parte verso cui si gira: 1 a sinistra
describe("Angelo pubblicato, spin", () => {
  /** Quanto sono girate le spalle rispetto ai pattini (gradi, positivo a sinistra). */
  const shoulders = (frame: Frame) => {
    const [left, right] = [frame.bone("upperarm_l"), frame.bone("upperarm_r")];
    return (Math.atan2(right[2] - left[2], left[0] - right[0]) * 180) / Math.PI;
  };
  const windups = ["spin_windup", "spin_windup_mirror", "spin_windup_fakie", "spin_windup_mirror_fakie"] as const;
  const rotations = ["spin_rotate", "spin_rotate_mirror", "spin_rotate_fakie", "spin_rotate_mirror_fakie"] as const;
  const landings = ["spin_land", "spin_land_mirror", "spin_land_fakie"] as const;

  it.each([...windups, ...landings])("%s: tutti e due i pattini a terra, senza affondare", (clip) => {
    for (const frame of framesOf(published, clip)) {
      expect(Math.min(frame.skate("l")[1], frame.skate("r")[1])).toBeGreaterThan(-0.004);
      expect(Math.max(frame.skate("l")[1], frame.skate("r")[1])).toBeLessThan(0.004);
    }
  });

  it.each([{ clip: "spin_windup", side: 1 }, { clip: "spin_windup_mirror", side: -1 }] as const)("$clip: il busto si torce dalla parte opposta allo spin, lo sguardo resta avanti", ({ clip, side }) => {
    for (const frame of framesOf(published, clip)) {
      expect(shoulders(frame) * side).toBeLessThan(-35);
      expect(Math.abs(gazeAngles(frame).turn)).toBeLessThan(5);
    }
  });

  it("in fakie il busto è più aperto caricando a destra che a sinistra", () => {
    const [left, right] = (["spin_windup_fakie", "spin_windup_mirror_fakie"] as const).map((clip) => framesOf(published, clip).map(shoulders));
    expect(Math.min(...right) - Math.max(...left)).toBeGreaterThan(30);
  });

  it.each(rotations)("%s: raccolto, con le mani vicine al petto, i pattini vicini e la testa che guida", (clip) => {
    const side = clip.includes("mirror") ? -1 : 1;
    for (const frame of framesOf(published, clip)) {
      const chest = frame.bone("spine_03");
      for (const hand of ["hand_l", "hand_r"]) expect(distance(frame.bone(hand), chest)).toBeLessThan(0.42);
      expect(Math.abs(frame.bone("foot_l")[0] - frame.bone("foot_r")[0])).toBeLessThan(0.26);
      expect(gazeAngles(frame).turn * side).toBeGreaterThan(40);
    }
  });

  it.each(landings)("%s: il corpo assorbe l'impatto con le braccia aperte, poi torna alla posa di corsa", (clip) => {
    const frames = framesOf(published, clip);
    const span = (frame: Frame) => distance(frame.bone("hand_l"), frame.bone("hand_r"));
    const heights = frames.map((frame) => frame.bone("pelvis")[1]);
    const deepest = heights.indexOf(Math.min(...heights));
    expect(heights[0] - heights[deepest]).toBeGreaterThan(0.2);
    expect(heights.at(-1)! - heights[deepest]).toBeGreaterThan(0.15);
    expect(Math.max(...frames.slice(3, 12).map(span))).toBeGreaterThan(0.85);
    const glide = framesOf(published, clip === "spin_land_fakie" ? "glide_fakie" : "glide_slow")[0];
    for (const bone of ["pelvis", "foot_l", "foot_r"]) expect(distance(frames.at(-1)!.bone(bone), glide.bone(bone)), bone).toBeLessThan(0.08);
  });

  it.each([...windups, ...rotations])("%s: si ripete senza scatti", (clip) => {
    const frames = framesOf(published, clip);
    const last = frames.length - 1;
    for (const bone of ["head", "pelvis", "hand_l", "hand_r", "foot_l", "foot_r"]) {
      expect(distance(frames[0].bone(bone), frames[last].bone(bone))).toBeLessThan(0.001);
      expect(distance(step(frames[last - 1], frames[last], bone), step(frames[0], frames[1], bone)), bone).toBeLessThan(0.012);
    }
  });
});

/** Il pattino che prende la mano destra (Angelo, 2026-12-28): un grab nuovo va aggiunto qui. */
const GRABBED: Record<string, "l" | "r"> = { mute: "l", japan: "r", safety: "r", method: "r" };

describe.each(loadGrabCatalog().grabs.flatMap(({ id, samePoseInFakie }) => (samePoseInFakie ? [false] : [false, true]).map((fakie) => ({ grab: id, clip: grabClip(id, fakie), fakie }))))("Angelo pubblicato, $clip", ({ grab, clip, fakie }) => {
  const frames = framesOf(published, clip);
  const held = GRABBED[grab];

  it("la mano destra tiene il pattino giusto, per tutta la presa", () => {
    expect(held).toBeDefined();
    for (let i = 0; i < frames.length; i += 5) {
      const knuckle = frames[i].bone("middle_01_r");
      const gap = (side: "l" | "r") => frames[i].skateSurface(side).reduce((low, p) => Math.min(low, distance(p, knuckle)), Number.POSITIVE_INFINITY);
      // il palmo è spesso circa 2,4 cm
      expect(gap(held), `fotogramma ${i}`).toBeGreaterThan(0.01);
      expect(gap(held), `fotogramma ${i}`).toBeLessThan(0.04);
      expect(gap(held === "l" ? "r" : "l"), `fotogramma ${i}`).toBeGreaterThan(0.06);
    }
  });

  it("l'avambraccio destro non gira tanto da strizzare la manica", () => {
    const relaxed = framesOf(published, "idle")[0];
    for (const [i, frame] of frames.entries()) expect(Math.abs(boneTwist(relaxed, frame, "lowerarm_r")), `fotogramma ${i}`).toBeLessThan(90);
  });

  it("i pattini non si toccano", () => {
    expect(skateGap(frames)).toBeGreaterThan(0.015);
  });

  it.skipIf(fakie)("guarda avanti", () => {
    for (const frame of frames) expect(Math.abs(gazeAngles(frame).turn)).toBeLessThan(5);
  });

  it("si ripete senza scatti", () => {
    const last = frames.length - 1;
    for (const bone of ["head", "pelvis", "hand_l", "hand_r", "foot_l", "foot_r"]) {
      expect(distance(frames[0].bone(bone), frames[last].bone(bone)), bone).toBeLessThan(0.001);
      expect(distance(step(frames[last - 1], frames[last], bone), step(frames[0], frames[1], bone)), bone).toBeLessThan(0.012);
    }
  });
});

describe.each(["mute", "mute_fakie"])("Angelo pubblicato, %s come lo vuole Angelo (2026-12-28)", (clip) => {
  const frames = framesOf(published, clip);

  it("le cosce stanno a circa 90 gradi dal busto", () => {
    for (const frame of frames) for (const s of ["l", "r"]) {
      const angle = degrees(from(frame.bone("pelvis"), frame.bone("neck_01")), from(frame.bone(`thigh_${s}`), frame.bone(`calf_${s}`)));
      expect(angle, s).toBeGreaterThan(72);
      expect(angle, s).toBeLessThan(100);
    }
  });

  it("i pattini hanno la punta ben in basso", () => {
    for (const frame of frames) for (const s of ["l", "r"] as const) expect(toesDown(frame, s), s).toBeGreaterThan(50);
  });

  it("le gambe sono quasi allineate, e il busto pende poco di lato", () => {
    for (const frame of frames) {
      for (const bone of ["calf", "foot"]) for (const axis of [1, 2]) expect(Math.abs(frame.bone(`${bone}_l`)[axis] - frame.bone(`${bone}_r`)[axis]), bone).toBeLessThan(0.07);
      const [x, y] = from(frame.bone("pelvis"), frame.bone("neck_01"));
      expect(Math.abs(Math.atan2(x, y)) * 180 / Math.PI).toBeLessThan(32);
    }
  });

  it("le gambe sono unite, e il pattino destro sta poco oltre la spalla", () => {
    for (const frame of frames) {
      expect(distance(frame.bone("calf_l"), frame.bone("calf_r"))).toBeLessThan(0.26);
      expect(distance(frame.bone("foot_l"), frame.bone("foot_r"))).toBeLessThan(0.2);
      expect(frame.bone("foot_r")[0]).toBeLessThan(frame.bone("upperarm_r")[0] - 0.02);
      expect(frame.bone("foot_r")[0]).toBeGreaterThan(-0.29);
    }
  });

  it("il braccio destro passa fuori dalla gamba destra e arriva sopra il pattino, il sinistro è alzato ma non sopra la testa", () => {
    for (const frame of frames) {
      expect(frame.bone("lowerarm_r")[0]).toBeLessThan(frame.bone("calf_r")[0] - 0.15);
      expect(frame.bone("middle_01_r")[1]).toBeGreaterThan(frame.bone("ball_l")[1] + 0.03);
      expect(frame.bone("hand_l")[1]).toBeGreaterThan(frame.bone("upperarm_l")[1]);
      expect(frame.bone("hand_l")[1]).toBeLessThan(frame.bone("head")[1] + 0.2);
    }
  });
});

describe("Angelo pubblicato, safety come lo vuole Angelo (2026-12-29)", () => {
  const frames = framesOf(published, "safety" as ClipName);
  const mute = framesOf(published, "mute" as ClipName);

  it("bacino, busto, testa e braccio sinistro sono quelli del Mute", () => {
    expect(frames).toHaveLength(mute.length);
    for (const [i, frame] of frames.entries()) for (const bone of ["pelvis", "neck_01", "head", "upperarm_l", "lowerarm_l", "hand_l"]) {
      expect(distance(frame.bone(bone), mute[i].bone(bone)), `${bone}, fotogramma ${i}`).toBeLessThan(0.01);
    }
  });

  it("le ginocchia sono più vicine al petto che nel Mute, e le gambe meno piegate", () => {
    const bend = (f: Frame, s: string) => degrees(from(f.bone(`calf_${s}`), f.bone(`thigh_${s}`)), from(f.bone(`calf_${s}`), f.bone(`foot_${s}`)));
    const toChest = (f: Frame, s: string) => distance(f.bone(`calf_${s}`), f.bone("spine_03"));
    for (const [i, frame] of frames.entries()) for (const s of ["l", "r"]) {
      expect(toChest(frame, s), `${s}, fotogramma ${i}`).toBeLessThan(toChest(mute[i], s) - 0.03);
      // tra coscia e stinco: il Mute è a circa 48 gradi a sinistra e 39 a destra, il riferimento a circa 70
      expect(bend(frame, s), `${s}, fotogramma ${i}`).toBeGreaterThan(bend(mute[i], s) + 7);
      expect(bend(frame, s), `${s}, fotogramma ${i}`).toBeLessThan(75);
    }
  });

  it("i pattini hanno le punte in basso, ma meno che nel Mute", () => {
    for (const frame of frames) for (const s of ["l", "r"] as const) {
      expect(toesDown(frame, s), s).toBeGreaterThan(30);
      expect(toesDown(frame, s), s).toBeLessThan(40);
    }
  });

  it("la mano destra tiene la soul plate da fuori, con le dita chiuse sotto", () => {
    for (const [i, frame] of frames.entries()) {
      const { across, height, along } = onSkate(frame, "r", "middle_01_r");
      // la soul plate sporge all'esterno attorno alla caviglia, con il fondo circa 6 cm sopra quello delle ruote
      expect(across, `fotogramma ${i}`).toBeGreaterThan(0.05);
      expect(height, `fotogramma ${i}`).toBeGreaterThan(0.04);
      expect(height, `fotogramma ${i}`).toBeLessThan(0.08);
      expect(Math.abs(along), `fotogramma ${i}`).toBeLessThan(0.08);
      expect(onSkate(frame, "r", "hand_r").height, `fotogramma ${i}`).toBeGreaterThan(height + 0.04);
      for (const finger of ["index", "middle", "ring", "pinky"]) {
        const tip = onSkate(frame, "r", `${finger}_03_r`);
        expect(tip.height, `${finger}, fotogramma ${i}`).toBeLessThan(0.056);
        expect(tip.across, `${finger}, fotogramma ${i}`).toBeLessThan(across);
      }
    }
  });
});

describe.each(["method", "method_fakie"])("Angelo pubblicato, %s (Book of Grinds; Angelo, 2026-12-28)", (clip) => {
  const frames = framesOf(published, clip);

  it("la schiena è quasi dritta: né curva all'indietro né piegata per arrivare al pattino", () => {
    for (const [i, frame] of frames.entries()) {
      const [pelvis, middle, neck] = ["pelvis", "spine_03", "neck_01"].map((bone) => frame.bone(bone));
      expect(degrees(from(pelvis, neck), [0, 1, 0]), `fotogramma ${i}`).toBeLessThan(18);
      expect(degrees(from(pelvis, middle), from(middle, neck)), `fotogramma ${i}`).toBeLessThan(16);
    }
  });

  it("le ginocchia puntano in basso e gli stinchi tornano su, con i pattini dietro il corpo ma vicini", () => {
    for (const [i, frame] of frames.entries()) for (const s of ["l", "r"]) {
      const [hip, knee, ankle] = ["thigh", "calf", "foot"].map((bone) => frame.bone(`${bone}_${s}`));
      expect(degrees(from(hip, knee), [0, -1, 0]), `${s}, fotogramma ${i}`).toBeLessThan(25);
      expect(slope(knee, ankle), `${s}, fotogramma ${i}`).toBeGreaterThan(25);
      const behind = frame.bone("pelvis")[2] - ankle[2]; // dal bacino: in fakie le anche girano
      expect(behind, `${s}, fotogramma ${i}`).toBeGreaterThan(0.12);
      expect(behind, `${s}, fotogramma ${i}`).toBeLessThan(0.3); // nel primo foglio, bocciato, circa 0,36
    }
  });

  it("le gambe sono unite e i pattini paralleli", () => {
    for (const frame of frames) {
      expect(distance(frame.bone("foot_l"), frame.bone("foot_r"))).toBeLessThan(0.24);
      const [left, right] = (["l", "r"] as const).map((s) => frame.skateSurface(s, wheelEnds[s])).map(([heel, toe]) => from(heel, toe));
      expect(degrees(left, right)).toBeLessThan(8);
    }
  });

  it("la mano destra tiene il fianco esterno del pattino, dietro il corpo", () => {
    for (const [i, frame] of frames.entries()) {
      const { across, along, height } = onSkate(frame, "r", "middle_01_r");
      expect(across, `fotogramma ${i}`).toBeGreaterThan(0.04);
      expect(height, `fotogramma ${i}`).toBeGreaterThan(0.06);
      expect(height, `fotogramma ${i}`).toBeLessThan(0.16);
      expect(Math.abs(along), `fotogramma ${i}`).toBeLessThan(0.1); // vicino alla caviglia: né sulla punta né sul tallone
      expect(frame.bone("pelvis")[2] - frame.bone("hand_r")[2], `fotogramma ${i}`).toBeGreaterThan(0.2);
    }
  });

  it("il braccio sinistro è in alto, aperto", () => {
    for (const frame of frames) {
      const raised = slope(frame.bone("upperarm_l"), frame.bone("hand_l"));
      expect(raised).toBeGreaterThan(25);
      expect(raised).toBeLessThan(65);
    }
  });
});

describe.each(["japan", "japan_fakie"])("Angelo pubblicato, %s come lo vuole Angelo (2026-12-29)", (clip) => {
  const frames = framesOf(published, clip);

  it("le gambe sono piegate in orizzontale, verso destra", () => {
    for (const frame of frames) for (const s of ["l", "r"]) {
      const [knee, ankle] = [frame.bone(`calf_${s}`), frame.bone(`foot_${s}`)];
      expect((Math.asin(Math.abs(ankle[1] - knee[1]) / distance(knee, ankle)) * 180) / Math.PI, s).toBeLessThan(15);
      expect(ankle[0], s).toBeLessThan(knee[0] - 0.25);
    }
  });

  it("gli stinchi tornano indietro e i pattini stanno sotto il corpo, non davanti", () => {
    for (const [i, frame] of frames.entries()) for (const s of ["l", "r"]) {
      const [hip, knee, ankle] = [frame.bone(`thigh_${s}`), frame.bone(`calf_${s}`), frame.bone(`foot_${s}`)];
      expect(knee[2], `${s}, fotogramma ${i}`).toBeGreaterThan(hip[2] + 0.2);
      expect(ankle[2], `${s}, fotogramma ${i}`).toBeLessThan(knee[2] - 0.1);
      expect(ankle[2] - frame.bone("pelvis")[2], `${s}, fotogramma ${i}`).toBeLessThan(0.2);
    }
  });

  it("il ginocchio destro è appoggiato sul pattino sinistro", () => {
    for (let i = 0; i < frames.length; i += 5) {
      const knee = frames[i].bone("calf_r");
      const nearest = frames[i].skateSurface("l").reduce((best, p) => (distance(p, knee) < distance(best, knee) ? p : best));
      // dall'osso alla stoffa del ginocchio ci sono circa 9 cm, e il pattino tocca sotto il ginocchio, dalla parte del polpaccio
      expect(distance(nearest, knee), `fotogramma ${i}`).toBeGreaterThan(0.09);
      expect(distance(nearest, knee), `fotogramma ${i}`).toBeLessThan(0.16);
      expect(nearest[1], `fotogramma ${i}`).toBeLessThan(knee[1]);
    }
  });

  it("il pattino destro è oltre la spalla destra, ma vicino", () => {
    for (const frame of frames) {
      const beyond = frame.bone("upperarm_r")[0] - frame.bone("foot_r")[0];
      expect(beyond).toBeGreaterThan(0.08);
      expect(beyond).toBeLessThan(0.26);
    }
  });

  it("le ginocchia sono ben piegate, con i pattini vicini al busto", () => {
    for (const frame of frames) {
      for (const [side, maxAngle] of [["l", 55], ["r", 75]] as const) {
        const [hip, knee, ankle] = ["thigh", "calf", "foot"].map((bone) => frame.bone(`${bone}_${side}`));
        expect(degrees(from(knee, hip), from(knee, ankle)), side).toBeLessThan(maxAngle);
      }
    }
  });

  it("le gambe sono basse, e la sinistra non entra nella destra", () => {
    const along = (a: ArrayLike<number>, b: ArrayLike<number>, from = 0) =>
      Array.from({ length: 21 }, (_, i) => [0, 1, 2].map((axis) => a[axis] + (b[axis] - a[axis]) * (from + ((1 - from) * i) / 20)));
    for (const [i, frame] of frames.entries()) {
      for (const bone of ["calf_l", "calf_r", "foot_l", "foot_r"]) expect(frame.bone(bone)[1], `${bone}, fotogramma ${i}`).toBeLessThan(frame.bone("pelvis")[1] - 0.1);
      // le cosce partono vicine dal bacino: si guardano dal primo terzo in poi
      const [left, right] = ["l", "r"].map((s) => [...along(frame.bone(`thigh_${s}`), frame.bone(`calf_${s}`), 0.35), ...along(frame.bone(`calf_${s}`), frame.bone(`foot_${s}`))]);
      const gap = Math.min(...left.flatMap((p) => right.map((q) => distance(p, q))));
      expect(gap, `fotogramma ${i}`).toBeGreaterThan(0.14);
    }
  });

  it("i pattini hanno la stessa inclinazione e la stessa direzione", () => {
    for (const frame of frames) {
      const [left, right] = (["l", "r"] as const).map((s) => {
        const [heel, toe] = frame.skateSurface(s, wheelEnds[s]);
        return { points: toe.map((x, i) => x - heel[i]), shin: frame.bone(`foot_${s}`).map((x, i) => x - (heel[i] + toe[i]) / 2) };
      });
      for (const line of ["points", "shin"] as const) {
        expect(degrees(left[line], right[line]), line).toBeLessThan(6); // i punti misurati sono speculari tra i due pattini: anche paralleli danno circa 4 gradi
      }
    }
  });

  it("la mano destra tiene il pattino sui lacci", () => {
    for (const frame of frames) {
      const [knuckle, ankle, ball] = ["middle_01_r", "foot_r", "ball_r"].map((bone) => frame.bone(bone));
      // davanti alla caviglia, sul collo del piede: né sulla punta né sotto il pattino
      const [toe, hand] = [ball, knuckle].map((p) => p.map((x, i) => x - ankle[i]));
      const along = toe.reduce((sum, x, i) => sum + x * hand[i], 0) / Math.hypot(...toe);
      expect(along).toBeGreaterThan(0.02);
      expect(along).toBeLessThan(0.11);
      const wheels = frame.skateSurface("r", wheelEnds.r);
      expect(Math.min(...wheels.map((p) => distance(p, knuckle)))).toBeGreaterThan(0.16);
    }
  });

  it("la mano destra arriva dall'esterno del pattino", () => {
    for (const frame of frames) expect(onSkate(frame, "r", "hand_r").across).toBeGreaterThan(0.05);
  });

  it("il braccio sinistro è aperto di lato, poco sopra la spalla", () => {
    for (const frame of frames) {
      const [shoulder, hand] = [frame.bone("upperarm_l"), frame.bone("hand_l")];
      // di lato rispetto alle spalle, che in fakie sono girate
      const [arm, shoulders] = [from(shoulder, hand), from(frame.bone("upperarm_r"), shoulder)].map(([x, , z]) => [x, 0, z]);
      expect(degrees(arm, shoulders)).toBeLessThan(45);
      const raised = (Math.asin((hand[1] - shoulder[1]) / distance(shoulder, hand)) * 180) / Math.PI;
      expect(raised).toBeGreaterThan(0);
      expect(raised).toBeLessThan(25);
    }
  });
});

it.each([
  { clip: "japan", limit: 32 },
  { clip: "japan_fakie", limit: 42 }, // le spalle girate portano il busto un po' più avanti
])("Angelo pubblicato, $clip: il busto non si piega in avanti per arrivare al pattino", ({ clip, limit }) => {
  for (const frame of framesOf(published, clip)) {
    const [pelvis, neck] = [frame.bone("pelvis"), frame.bone("neck_01")];
    expect((Math.atan2(neck[2] - pelvis[2], neck[1] - pelvis[1]) * 180) / Math.PI).toBeLessThan(limit);
  }
});

describe("Angelo pubblicato, gambe", () => {
  it.each(["push", "push_fakie"])("%s: la gamba che spinge si distende", (clip) => {
    for (const side of ["l", "r"]) {
      expect(Math.max(...framesOf(published, clip).map((frame) => extension(frame, side)))).toBeGreaterThan(0.89);
    }
  });

  it.each([
    { clip: "brake", toe: "a destra", side: -1 },
    { clip: "brake_fakie", toe: "a sinistra, con l'interno verso il corpo", side: 1 },
  ])("$clip: il pattino destro è trascinato di traverso, con la punta $toe e la gamba quasi distesa", ({ clip, side }) => {
    for (const frame of framesOf(published, clip)) {
      const [ankle, toe] = [frame.bone("foot_r"), frame.bone("ball_r")];
      const turned = side * Math.atan2(toe[0] - ankle[0], toe[2] - ankle[2]) * 180 / Math.PI;
      expect(turned).toBeGreaterThan(70);
      expect(turned).toBeLessThan(110);
      expect(extension(frame, "r")).toBeGreaterThan(0.89);
    }
  });
});

describe("Angelo pubblicato, cadute", () => {
  const FPS = 30;
  const contact = Math.round(ANIMATION_TUNING.fallContact * FPS);

  it.each([
    { clip: "bail_knees", from: 0 },
    { clip: "bail_back", from: 0 },
    { clip: "bail_grind", from: contact },
    { clip: "bail_grind_mirror", from: contact },
  ])("$clip: da quando tocca terra il corpo ci resta appoggiato, senza affondare né galleggiare", ({ clip, from }) => {
    const frames = framesOf(published, clip);
    for (const [i, frame] of frames.entries()) {
      if (i % 3 !== 0 && i !== from) continue;
      expect(frame.lowest(), `fotogramma ${i}`).toBeGreaterThan(-0.01);
      if (i >= from) expect(frame.lowest(), `fotogramma ${i}`).toBeLessThan(0.01);
    }
  });

  it("bail_knees: scivola sulle ginocchia, con i pattini dietro e il viso avanti", () => {
    for (const frame of framesOf(published, "bail_knees").slice(12)) {
      for (const side of ["l", "r"]) {
        expect(frame.bone(`calf_${side}`)[1]).toBeLessThan(0.16);
        expect(frame.bone(`foot_${side}`)[2]).toBeLessThan(frame.bone(`calf_${side}`)[2] - 0.2);
      }
      expect(Math.abs(gazeAngles(frame).turn)).toBeLessThan(30);
    }
  });

  it("bail_back: finisce seduto, con i pattini davanti e le mani dietro", () => {
    const end = framesOf(published, "bail_back").at(-1)!;
    expect(end.bone("pelvis")[1]).toBeLessThan(0.25);
    for (const side of ["l", "r"]) {
      expect(end.bone(`foot_${side}`)[2]).toBeGreaterThan(end.bone("pelvis")[2] + 0.35);
      expect(end.bone(`hand_${side}`)[2]).toBeLessThan(end.bone("pelvis")[2] + 0.05);
    }
  });

  it.each([
    { clip: "bail_grind", side: 1 },
    { clip: "bail_grind_mirror", side: -1 },
  ])("$clip: finisce seduto dal suo lato, con le gambe verso il rail", ({ clip, side }) => {
    const end = framesOf(published, clip).at(-1)!;
    expect(end.bone("pelvis")[1]).toBeLessThan(0.25);
    expect(end.bone("pelvis")[0] * side).toBeGreaterThan(0.2);
    for (const foot of ["foot_l", "foot_r"]) expect(end.bone(foot)[0] * side).toBeLessThan(0);
  });
});

const RAIL_RADIUS = 0.025; // il rail del park di prova: un tubo di 5 cm

const GROOVES = new Set(loadGrindCatalog().grinds.filter((g) => g.family === "groove").map((g) => g.id));

/** Dove toccano i pattini in appoggio, dal catalogo. */
const contactsOf = (grind: string) => loadGrindCatalog().grinds.find((g) => g.id === grind)!.contacts;

/** Un groove visto lungo lo spigolo, come gli altri grind: Z dove si va, X verso la sinistra della marcia. Il corpo è di traverso e va verso la sua sinistra (1) o destra (-1). */
function alongRail(frame: Frame, travel: number): Frame {
  const turn = ([x, y, z]: readonly number[]): [number, number, number] => [-travel * z, y, travel * x];
  return { ...frame, bone: (name) => turn(frame.bone(name)), skateSurface: (side, only) => frame.skateSurface(side, only).map(turn) };
}

/** I fotogrammi di un grind visti lungo lo spigolo. */
const grindFrames = (grind: string, clip: ClipName): Frame[] => {
  const frames = framesOf(published, clip);
  return GROOVES.has(grind) ? frames.map((frame) => alongRail(frame, clip.includes("mirror") ? -1 : 1)) : frames;
};

/**
 * Le quattro pose di un grind. L'origine è sullo spigolo e il corpo è girato in avanti (Z), dove va; in fakie va all'indietro.
 * L'ostacolo è a destra (-1), nelle pose allo specchio a sinistra (1). Nei groove `fakie` è il backside, e lì i lati si scambiano
 * perché contano rispetto alla marcia.
 */
const posesOf = (grind: string) =>
  [false, true].flatMap((fakie) => (["right", "left"] as const).map((side) => {
    const clip = grindClip(grind, side, fakie);
    const [frame] = grindFrames(grind, clip);
    const leftAhead = frame.bone("foot_l")[2] > frame.bone("foot_r")[2]; // davanti e dietro lungo la curva: nel Mizou il pattino sulla soul plate è davanti
    return { grind, clip, obstacle: (side === "right" ? -1 : 1) * (fakie && GROOVES.has(grind) ? -1 : 1), back: leftAhead ? "r" : "l", front: leftAhead ? "l" : "r", fakie } as const;
  }));

/** I grind con il busto aperto verso il vuoto: in fakie si guarda oltre la spalla da quella parte, non da quella dell'ostacolo. */
const OPEN_OUTWARD: readonly string[] = ["mizou"];

/** Dove punta un pattino: 0 lungo lo spigolo, 90 di traverso verso l'ostacolo (gradi). */
function skateDirection(frame: Frame, side: string, obstacle: number): number {
  const [ankle, toe] = [frame.bone(`foot_${side}`), frame.bone(`ball_${side}`)];
  return (Math.atan2((toe[0] - ankle[0]) * obstacle, toe[2] - ankle[2]) * 180) / Math.PI;
}

// i pattini in appoggio e dove toccano vengono dal catalogo: un grind nuovo è controllato da solo (se il busto è aperto verso il vuoto va in OPEN_OUTWARD)
const GRIND_POSES = loadGrindCatalog().grinds.flatMap(({ id, contacts }) =>
  posesOf(id).map((pose) => ({ ...pose, contacts: (Object.entries(contacts) as ["back" | "front", number][]).map(([skate, at]) => ({ side: pose[skate], at })) })));

describe.each(GRIND_POSES)("Angelo pubblicato, $clip", ({ grind, clip, obstacle, contacts, fakie }) => {
  const openSide = OPEN_OUTWARD.includes(grind) ? -obstacle : obstacle;
  const touching: readonly string[] = contacts.map(({ side }) => side);
  const frames = grindFrames(grind, clip);
  const groove = GROOVES.has(grind);
  /** Distanza di un punto dall'ostacolo, negativa se è dentro. */
  const obstacles = {
    ledge: ([x, y]: readonly number[]) => {
      const outside = -x * obstacle;
      return outside < 0 && y < 0 ? Math.max(outside, y) : Math.hypot(Math.max(0, outside), Math.max(0, y));
    },
    rail: ([x, y]: readonly number[]) => Math.hypot(x, y + RAIL_RADIUS) - RAIL_RADIUS,
  };

  it.each(["ledge", "rail"] as const)("su un %s i pattini in appoggio toccano senza attraversarlo, un pattino sollevato resta staccato", (kind) => {
    for (let i = 0; i < frames.length; i += 10) {
      for (const side of ["l", "r"] as const) {
        const gap = frames[i].skateSurface(side).reduce((low, p) => Math.min(low, obstacles[kind](p)), Number.POSITIVE_INFINITY);
        if (touching.includes(side)) {
          expect(gap, `foot_${side}, fotogramma ${i}`).toBeGreaterThan(-0.003);
          expect(gap, `foot_${side}, fotogramma ${i}`).toBeLessThan(0.003);
        } else expect(gap, `foot_${side}, fotogramma ${i}`).toBeGreaterThan(0.05);
      }
    }
  });

  it("i pattini toccano dove dice il catalogo", () => {
    for (const { side, at } of contacts) {
      const along = frames[0].skateSurface(side).filter((p) => obstacles.rail(p) < 0.003).map(([, , z]) => z);
      expect(Math.min(...along), `foot_${side}`).toBeLessThan(at + 0.02);
      expect(Math.max(...along), `foot_${side}`).toBeGreaterThan(at - 0.02);
    }
  });

  it("sul coping del Tombstoned, un tubo più grosso, i pattini toccano e non affondano più di 1 cm", () => {
    const { up, outward } = COPING_REST;
    for (const { side } of contacts) {
      const gap = frames[0].skateSurface(side).reduce((low, [x, y]) => Math.min(low, Math.hypot(x - outward * obstacle, y + up) - up), Number.POSITIVE_INFINITY);
      expect(gap, `foot_${side}`).toBeGreaterThan(-0.01);
      expect(gap, `foot_${side}`).toBeLessThan(0.003);
    }
  });

  it("guarda dove va: avanti, di lato nei groove, o in fakie oltre la spalla dalla parte in cui è aperto il busto", () => {
    for (const { turn, up } of frames.map(gazeAngles)) {
      const wanted = groove ? (clip.includes("mirror") ? -90 : 90) : fakie ? 122 * openSide : 0;
      expect(Math.abs(turn - wanted)).toBeLessThan(10);
      expect(up).toBeGreaterThan(-20);
      expect(up).toBeLessThan(0);
    }
  });

  it.runIf(fakie && !groove)("in fakie le spalle sono girate dalla parte dello sguardo di 50-60 gradi rispetto ai fianchi", () => {
    for (const twist of frames.map(shoulderTwist)) {
      expect(twist * openSide).toBeGreaterThanOrEqual(50);
      expect(twist * openSide).toBeLessThanOrEqual(60);
    }
  });

  it("si ripete senza scatti", () => {
    const last = frames.length - 1;
    for (const bone of ["head", "pelvis", "hand_l", "hand_r", "foot_l", "foot_r"]) {
      expect(distance(frames[0].bone(bone), frames[last].bone(bone))).toBeLessThan(0.001);
      const jump = distance(step(frames[last - 1], frames[last], bone), step(frames[0], frames[1], bone));
      expect(jump, bone).toBeLessThan(0.002);
    }
  });
});

describe.each(posesOf("soul"))("Angelo pubblicato, posizione dei piedi: $clip", ({ clip, obstacle, back, front }) => {
  it("dietro il pattino è lungo lo spigolo, davanti è di traverso con la punta sopra l'ostacolo; il corpo è basso sul piede dietro", () => {
    expect(back).toBe(obstacle < 0 ? "r" : "l");
    for (const frame of framesOf(published, clip)) {
      expect(Math.abs(skateDirection(frame, back, obstacle))).toBeLessThan(10);
      expect(skateDirection(frame, front, obstacle)).toBeGreaterThan(60);
      expect(skateDirection(frame, front, obstacle)).toBeLessThan(110);
      expect(extension(frame, back)).toBeLessThan(0.65);
      expect(extension(frame, front)).toBeGreaterThan(0.82);
    }
  });
});

describe.each(posesOf("makio"))("Angelo pubblicato, posizione dei piedi: $clip", ({ clip, obstacle, back, front }) => {
  const frames = framesOf(published, clip);

  it("il pattino d'appoggio è lungo lo spigolo; l'altro è sollevato accanto, dalla parte opposta all'ostacolo, con le ginocchia vicine", () => {
    expect(back).toBe(obstacle < 0 ? "r" : "l");
    for (const frame of frames) {
      const [support, raised] = [frame.bone(`foot_${back}`), frame.bone(`foot_${front}`)];
      expect(Math.abs(skateDirection(frame, back, obstacle))).toBeLessThan(10);
      expect(raised[1] - support[1]).toBeGreaterThan(0.1);
      expect((support[0] - raised[0]) * obstacle).toBeGreaterThan(0.1);
      expect((support[0] - raised[0]) * obstacle).toBeLessThan(0.25);
      expect(Math.abs(raised[2] - support[2])).toBeLessThan(0.15);
      expect(distance(frame.bone("calf_l"), frame.bone("calf_r"))).toBeLessThan(0.35);
    }
  });
});

describe.each(["makio", "mizou", "acid", "groove", "royale", "unity", "torque"].flatMap(posesOf))("Angelo pubblicato, $clip", ({ clip }) => {
  it("i pattini non si toccano", { timeout: 30_000 }, () => {
    expect(skateGap(framesOf(published, clip))).toBeGreaterThan(0.02);
  });
});

/** La parte del pattino sopra l'ostacolo è più alta di quella verso il vuoto. */
function expectHighOverObstacle(frame: Frame, side: "l" | "r", obstacle: number, margin = 0.02): void {
  const points = frame.skateSurface(side);
  const mean = (part: (readonly number[])[]) => part.reduce((sum, [, y]) => sum + y, 0) / part.length;
  expect(mean(points.filter(([x]) => x * obstacle > 0.05))).toBeGreaterThan(mean(points.filter(([x]) => x * obstacle < -0.05)) + margin);
}

/** Un pattino di traverso con la punta verso il vuoto, più bassa del tallone, che sta sopra l'ostacolo. */
function expectToeOut(frames: readonly Frame[], side: string, obstacle: number): void {
  // il pattino è a 90 gradi, ma è inclinato: la punta, più bassa della caviglia, si sposta di circa 30 lungo la curva
  for (const frame of frames) expect(Math.abs(skateDirection(frame, side, obstacle) + 90)).toBeLessThan(40);
  expectHighOverObstacle(frames[0], side as "l" | "r", obstacle); // basta un fotogramma: nel grind i pattini stanno fermi
}

/** Dove tocca un pattino di traverso: metri dal centro del telaio verso il lato esterno del piede (positivi) o interno. Si legge sullo stesso punto del pattino da fermo, quando è dritto. */
function contactSide(frame: Frame, side: "l" | "r"): number {
  const points = frame.skateSurface(side);
  const distances = points.map(([x, y]) => Math.hypot(x, y + RAIL_RADIUS));
  const touching = distances.indexOf(distances.reduce((low, d) => Math.min(low, d), Number.POSITIVE_INFINITY));
  const [rest] = framesOf(published, "idle");
  const [[x, , z]] = rest.skateSurface(side, [touching]);
  const [ankle, toe] = [rest.bone(`foot_${side}`), rest.bone(`ball_${side}`)];
  const [ax, az] = [toe[0] - ankle[0], toe[2] - ankle[2]];
  return ((x - ankle[0]) * az - (z - ankle[2]) * ax) / Math.hypot(ax, az) * (side === "l" ? 1 : -1);
}

/** Quanto le anche (o le spalle, con "upperarm") sono girate verso l'ostacolo (gradi); negativo verso il vuoto. */
function hipsToObstacle(frame: Frame, obstacle: number, part: "thigh" | "upperarm" = "thigh"): number {
  const [left, right] = [frame.bone(`${part}_l`), frame.bone(`${part}_r`)];
  return ((Math.atan2(-(left[2] - right[2]), left[0] - right[0]) * 180) / Math.PI) * obstacle;
}

describe.each(posesOf("mizou"))("Angelo pubblicato, posizione dei piedi: $clip", ({ clip, obstacle, back, front }) => {
  const frames = framesOf(published, clip);

  it("davanti il pattino è lungo lo spigolo e porta il peso; dietro è di traverso con la punta verso il vuoto", () => {
    expectToeOut(frames, back, obstacle);
    expect(front).toBe(obstacle < 0 ? "r" : "l"); // sulla soul plate va il piede dalla parte dell'ostacolo
    expect(contactSide(frames[0], back)).toBeLessThan(-0.01); // H-block, lato interno del telaio
    for (const frame of frames) {
      expect(Math.abs(skateDirection(frame, front, obstacle))).toBeLessThan(10);
      expect(hipsToObstacle(frame, obstacle)).toBeLessThan(-25); // busto aperto verso il vuoto
      expect(extension(frame, front)).toBeLessThan(0.75);
      expect(extension(frame, back)).toBeGreaterThan(0.78);
      const pelvis = frame.bone("pelvis")[2];
      expect(Math.abs(pelvis - frame.bone(`foot_${front}`)[2])).toBeLessThan(Math.abs(pelvis - frame.bone(`foot_${back}`)[2]));
    }
  });
});

describe.each(posesOf("acid"))("Angelo pubblicato, posizione dei piedi: $clip", ({ clip, obstacle, back, front }) => {
  const frames = framesOf(published, clip);

  it("dietro il pattino è come nel Soul; davanti è di traverso al contrario, con la punta verso il vuoto e la gamba distesa", () => {
    expectToeOut(frames, front, obstacle);
    expect(back).toBe(obstacle < 0 ? "r" : "l");
    expect(contactSide(frames[0], front)).toBeGreaterThan(0.01); // H-block, lato esterno del telaio
    for (const frame of frames) {
      expect(Math.abs(hipsToObstacle(frame, obstacle))).toBeLessThan(15); // nel Soul sono girate di 36 gradi
      const pelvis = frame.bone("pelvis")[2];
      expect(Math.abs(pelvis - frame.bone(`foot_${back}`)[2])).toBeLessThan(Math.abs(pelvis - frame.bone(`foot_${front}`)[2]));
      expect(Math.abs(skateDirection(frame, back, obstacle))).toBeLessThan(10);
      expect(extension(frame, back)).toBeLessThan(0.75);
      expect(extension(frame, front)).toBeGreaterThan(0.82);
    }
  });
});

describe.each([...GROOVES].flatMap(posesOf))("Angelo pubblicato, corpo di traverso: $clip", ({ grind, clip, obstacle, back, front, fakie }) => {
  const frames = grindFrames(grind, clip);

  it("sopra l'ostacolo ci sono le punte in frontside e i talloni in backside", () => {
    for (const side of [back, front]) expect(Math.sin((skateDirection(frames[0], side, obstacle) * Math.PI) / 180) * (fakie ? -1 : 1), `foot_${side}`).toBeGreaterThan(0.4);
  });

  it("nei pattini in appoggio la parte sopra l'ostacolo, punte in frontside e talloni in backside, è più alta di quella fuori", () => {
    const contacts = contactsOf(grind);
    const margin = grind === "unity" ? 0 : undefined; // coricati di 45 gradi, i pattini hanno più alto il lato interno e la differenza è minore
    for (const skate of Object.keys(contacts)) expectHighOverObstacle(frames[0], skate === "back" ? back : front, obstacle, margin);
  });

  it("tutte e due le braccia sono aperte in fuori, una davanti e una dietro lungo la marcia", () => {
    for (const frame of frames) {
      const ahead = clip.includes("mirror") ? -1 : 1; // si va verso la sinistra del corpo, allo specchio a destra; i piedi non lo dicono: nella Unity sono incrociati
      for (const [side, way] of [["l", ahead], ["r", -ahead]] as const) {
        const [shoulder, hand] = [frame.bone(`upperarm_${side}`), frame.bone(`hand_${side}`)];
        expect((hand[2] - shoulder[2]) * way, `hand_${side}`).toBeGreaterThan(0.25);
      }
    }
  });
});

describe.each(posesOf("groove"))("Angelo pubblicato, posizione dei piedi: $clip", ({ grind, clip, obstacle, back, front, fakie }) => {
  const frames = grindFrames(grind, clip);
  const contacts = contactsOf(grind);
  const chest = fakie ? -1 : 1; // 1 se il petto è verso l'ostacolo

  it("i pattini sono di traverso con le punte un po' in fuori, il petto verso l'ostacolo in frontside e la schiena in backside", () => {
    for (const frame of frames) {
      for (const side of [back, front]) {
        const outward = (90 - skateDirection(frame, side, obstacle) * chest) * (side === front ? 1 : -1);
        expect(outward, `foot_${side}`).toBeGreaterThan(5);
        expect(outward, `foot_${side}`).toBeLessThan(35);
      }
      expect(Math.abs(hipsToObstacle(frame, obstacle) * chest - 90)).toBeLessThan(20);
    }
  });

  it("le gambe fanno una campana: larghe, quasi distese, con i pattini inclinati verso l'interno e il peso a metà", () => {
    for (const frame of frames) {
      const [behind, ahead, pelvis] = [frame.bone(`foot_${back}`)[2], frame.bone(`foot_${front}`)[2], frame.bone("pelvis")[2]];
      expect(ahead - behind).toBeGreaterThan(1.5 * distance(frame.bone("upperarm_l"), frame.bone("upperarm_r")));
      expect(Math.abs(pelvis - (behind + ahead) / 2)).toBeLessThan(0.04);
      for (const side of [back, front]) {
        expect(extension(frame, side)).toBeGreaterThan(0.84);
        expect(extension(frame, side)).toBeLessThan(0.95);
        // il ginocchio sta tra l'anca e la caviglia, non più in fuori: altrimenti le gambe farebbero un arco
        const [hip, knee, ankle] = ["thigh", "calf", "foot"].map((bone) => Math.abs(frame.bone(`${bone}_${side}`)[2] - pelvis));
        expect(knee, `ginocchio ${side}`).toBeGreaterThan(hip);
        expect(knee, `ginocchio ${side}`).toBeLessThan(ankle);
      }
    }
    // la caviglia sta più in dentro del punto in cui il pattino tocca lo spigolo
    for (const { side, at } of [{ side: back, at: contacts.back! }, { side: front, at: contacts.front! }]) {
      expect(Math.abs(at) - Math.abs(frames[0].bone(`foot_${side}`)[2]), `foot_${side}`).toBeGreaterThan(0.03);
    }
  });
});

/** Quanto un pattino pende all'indietro lungo la marcia (gradi). Il pattino da fermo dice qual è il suo alto. */
function skateTilt(frame: Frame, side: "l" | "r"): number {
  const [rest] = framesOf(published, "idle");
  const points = rest.skateSurface(side);
  const top = points.reduce((best, p, i) => (p[1] > points[best][1] ? i : best), 0);
  const beside = (p: readonly number[]) => Math.hypot(p[0] - points[top][0], p[2] - points[top][2]);
  const under = points.reduce((best, p, i) => (p[1] < points[top][1] - 0.15 && (best < 0 || beside(p) < beside(points[best])) ? i : best), -1);
  const [high, low] = frame.skateSurface(side, [top, under]);
  return (Math.atan2(low[2] - high[2], high[1] - low[1]) * 180) / Math.PI;
}

it.each(["right", "left"] as const)("Royale e Backside Royale hanno i pattini inclinati allo stesso modo (ostacolo a %s)", (side) => {
  const [frontside, backside] = [false, true].map((fakie) => {
    const pose = posesOf("royale").find(({ clip }) => clip === grindClip("royale", side, fakie))!;
    const [frame] = grindFrames("royale", pose.clip);
    return [pose.front, pose.back].map((skate) => skateTilt(frame, skate));
  });
  for (const [i, skate] of ["davanti", "dietro"].entries()) {
    expect(Math.abs(backside[i] - frontside[i]), `${skate}: ${frontside[i]} e ${backside[i]}`).toBeLessThan(1);
  }
});

describe.each(posesOf("royale"))("Angelo pubblicato, posizione dei piedi: $clip", ({ grind, clip, obstacle, back, front, fakie }) => {
  const frames = grindFrames(grind, clip);
  const chest = fakie ? -1 : 1; // 1 se il petto è verso l'ostacolo

  it("il corpo è di traverso: petto verso l'ostacolo nel Royale, schiena nel Backside Royale, con i pattini quasi paralleli", () => {
    for (const frame of frames) {
      expect(Math.abs(hipsToObstacle(frame, obstacle) * chest - 90)).toBeLessThan(20);
      const [behind, ahead] = [back, front].map((side) => skateDirection(frame, side, obstacle) * chest);
      for (const direction of [behind, ahead]) expect(Math.abs(direction - 90)).toBeLessThan(35);
      expect(Math.abs(ahead - behind)).toBeLessThan(20);
    }
  });

  it("i pattini sono inclinati tutti e due all'indietro: quello davanti tocca con il lato interno, quello dietro con l'esterno", () => {
    expect(contactSide(frames[0], front)).toBeLessThan(-0.01);
    expect(contactSide(frames[0], back)).toBeGreaterThan(0.01);
    const contacts = contactsOf(grind);
    // le ruote vanno avanti e il gambale resta indietro: la caviglia sta dietro il punto in cui il pattino tocca lo spigolo
    for (const [side, at] of [[front, contacts.front!], [back, contacts.back!]] as const) {
      const [, height, along] = frames[0].bone(`foot_${side}`);
      const tilt = (Math.atan2(at - along, height) * 180) / Math.PI;
      expect(tilt, `foot_${side}`).toBeGreaterThan(25);
      expect(tilt, `foot_${side}`).toBeLessThan(55);
    }
  });

  it("le mani sono più alte che nel Frontside, rispetto alle spalle", () => {
    const drop = (frame: Frame, side: string) => frame.bone(`upperarm_${side}`)[1] - frame.bone(`hand_${side}`)[1];
    const [reference] = framesOf(published, clip.replace(grind, "groove") as ClipName);
    for (const side of [back, front]) expect(drop(frames[0], side), `hand_${side}`).toBeLessThan(drop(reference, side) - 0.05);
  });

  it("i piedi sono più vicini che nel Frontside, le ginocchia piegate e le gambe inclinate all'indietro come i pattini", () => {
    for (const frame of frames) {
      const [behind, ahead, pelvis] = [frame.bone(`foot_${back}`)[2], frame.bone(`foot_${front}`)[2], frame.bone("pelvis")[2]];
      expect(ahead - behind).toBeGreaterThan(0.35);
      expect(ahead - behind).toBeLessThan(0.55);
      const setBack = (behind + ahead) / 2 - pelvis;
      expect(setBack).toBeGreaterThan(0.05);
      expect(setBack).toBeLessThan(0.16);
      for (const side of [back, front]) {
        const [knee, ankle] = [frame.bone(`calf_${side}`), frame.bone(`foot_${side}`)];
        expect((Math.atan2(ankle[2] - knee[2], knee[1] - ankle[1]) * 180) / Math.PI, `stinco ${side}`).toBeGreaterThan(10);
        expect(extension(frame, side), `gamba ${side}`).toBeGreaterThan(0.6);
        expect(extension(frame, side), `gamba ${side}`).toBeLessThan(0.84);
      }
    }
  });
});

/** Quanto un pattino è coricato sul bordo esterno (gradi): due suoi punti ai lati opposti, alla stessa altezza da fermo, dicono quanto pende. */
function skateEdge(frame: Frame, side: "l" | "r"): number {
  const [rest] = framesOf(published, "idle");
  const points = rest.skateSurface(side);
  const [ankle, toe] = [rest.bone(`foot_${side}`), rest.bone(`ball_${side}`)];
  const length = Math.hypot(toe[0] - ankle[0], toe[2] - ankle[2]);
  const [ax, az] = [(toe[0] - ankle[0]) / length, (toe[2] - ankle[2]) / length];
  const outward = side === "l" ? 1 : -1;
  const across = (p: readonly number[]) => (p[0] * az - p[2] * ax) * outward;
  const along = (p: readonly number[]) => p[0] * ax + p[2] * az;
  const outer = points.reduce((best, p, i) => (across(p) > across(points[best]) ? i : best), 0);
  // il più lontano di lato, ma alla stessa altezza e allo stesso punto della lunghezza: 1 mm fuori posto costa come 10 mm di distanza
  const apart = (p: readonly number[]) => across(points[outer]) - across(p) - 10 * (Math.abs(p[1] - points[outer][1]) + Math.abs(along(p) - along(points[outer])));
  const inner = points.reduce((best, p, i) => (apart(p) > apart(points[best]) ? i : best), 0);
  const [posedOuter, posedInner] = frame.skateSurface(side, [outer, inner]);
  return slope(posedOuter, posedInner) - slope(points[outer], points[inner]);
}

/** La distanza minima tra gli assi dei due stinchi, dal ginocchio alla caviglia (m). */
function shinGap(frame: Frame): number {
  const shin = (side: string) => {
    const [knee, ankle] = [frame.bone(`calf_${side}`), frame.bone(`foot_${side}`)];
    return Array.from({ length: 21 }, (_, i) => knee.map((k, axis) => k + ((ankle[axis] - k) * i) / 20));
  };
  const right = shin("r");
  return Math.min(...shin("l").flatMap((p) => right.map((q) => distance(p, q))));
}

describe.each(posesOf("unity"))("Angelo pubblicato, posizione dei piedi: $clip", ({ grind, clip, obstacle, back, front, fakie }) => {
  const frames = grindFrames(grind, clip);
  const chest = fakie ? -1 : 1; // 1 se il petto è verso l'ostacolo

  it("il busto è di traverso: petto verso l'ostacolo nella Unity, schiena nella Backside Unity", () => {
    for (const frame of frames) {
      expect(Math.abs(hipsToObstacle(frame, obstacle, "upperarm") * chest - 90)).toBeLessThan(30);
      expect(Math.abs(hipsToObstacle(frame, obstacle) * chest - 90)).toBeLessThan(45); // le anche si girano verso la marcia, per incrociare le gambe
    }
  });

  it("le gambe sono incrociate: il pattino davanti è della gamba dietro, che passa dalla parte del petto senza toccare l'altra", () => {
    for (const frame of frames) {
      const along = (bone: string, side: string) => frame.bone(`${bone}_${side}`)[2];
      expect(along("thigh", front)).toBeLessThan(along("thigh", back));
      expect(along("calf", front)).toBeLessThan(along("calf", back));
      expect(along("foot", front)).toBeGreaterThan(along("foot", back));
      expect((frame.bone(`calf_${front}`)[0] - frame.bone(`calf_${back}`)[0]) * obstacle * chest).toBeGreaterThan(0.1);
      expect(shinGap(frame)).toBeGreaterThan(0.13); // i jeans sono larghi circa così
    }
  });

  it("i pattini toccano tutti e due con il lato esterno e hanno la stessa inclinazione, 45 gradi", () => {
    for (const side of [front, back]) {
      expect(contactSide(frames[0], side), `foot_${side}`).toBeGreaterThan(0.01);
      expect(Math.abs(skateEdge(frames[0], side) - 45), `foot_${side}: ${skateEdge(frames[0], side)}`).toBeLessThan(1.5);
    }
  });
});

describe.each(posesOf("torque"))("Angelo pubblicato, posizione dei piedi: $clip", ({ grind, clip, obstacle, back, front, fakie }) => {
  const frames = grindFrames(grind, clip);
  const chest = fakie ? -1 : 1; // 1 se il petto è verso l'ostacolo

  it("il corpo è di traverso: petto verso l'ostacolo nel Torque, schiena nel Backside Torque", () => {
    for (const frame of frames) expect(Math.abs(hipsToObstacle(frame, obstacle) * chest - 90)).toBeLessThan(20);
  });

  it("il pattino davanti porta il peso, coricato di 40 gradi sul bordo esterno, con il gambale verso la marcia", () => {
    const contacts = contactsOf(grind);
    expect(contacts.back).toBeUndefined();
    expect(contactSide(frames[0], front)).toBeGreaterThan(0.01);
    expect(Math.abs(skateEdge(frames[0], front) - 40)).toBeLessThan(1.5);
    for (const frame of frames) {
      expect(frame.bone(`foot_${front}`)[2]).toBeGreaterThan(contacts.front! + 0.05); // le ruote restano indietro
      const setBack = contacts.front! - frame.bone("pelvis")[2]; // il bacino sta un po' dietro il punto d'appoggio
      expect(setBack).toBeGreaterThan(0.05);
      expect(setBack).toBeLessThan(0.15);
    }
  });

  it("il pattino dietro è sollevato e libero, quasi parallelo all'altro", () => {
    expect(Math.abs(skateEdge(frames[0], back) + 40)).toBeLessThan(5); // stesso verso: per l'altro piede è il bordo interno
    for (const frame of frames) {
      const [support, raised] = [frame.bone(`foot_${front}`), frame.bone(`foot_${back}`)];
      expect(raised[1] - support[1]).toBeGreaterThan(0.12);
      expect(raised[1] - support[1]).toBeLessThan(0.3);
      expect(support[2] - raised[2]).toBeGreaterThan(0.35);
      expect(Math.abs(skateDirection(frame, front, obstacle) - skateDirection(frame, back, obstacle))).toBeLessThan(20);
    }
  });

  it("il corpo è alto e la gamba dietro poco raccolta (Angelo, 2026-12-28)", () => {
    for (const frame of frames) {
      expect(extension(frame, front)).toBeGreaterThan(0.74);
      expect(extension(frame, front)).toBeLessThan(0.9);
      expect(extension(frame, back)).toBeGreaterThan(0.56);
    }
  });
});

/** Distanza tra anca e caviglia rispetto alla gamba tutta distesa. */
function extension(frame: Frame, side: string): number {
  const [hip, knee, ankle] = ["thigh", "calf", "foot"].map((bone) => frame.bone(`${bone}_${side}`));
  return distance(hip, ankle) / (distance(hip, knee) + distance(knee, ankle));
}

/** La distanza minima tra i due pattini in tutta l'animazione (m). */
function skateGap(frames: readonly Frame[]): number {
  // un punto per ogni cubetto di un centimetro e mezzo: basta per la distanza e il confronto resta veloce. Il pattino è rigido: i punti si scelgono una volta
  const chosen = (["l", "r"] as const).map((side) => [...new Map(frames[0].skateSurface(side).map((p, i) => [p.map((x) => Math.round(x / 0.015)).join(), i])).values()]);
  let nearest = Number.POSITIVE_INFINITY;
  for (const frame of frames) {
    // elenchi piatti di coordinate: le coppie sono milioni
    const [left, right] = (["l", "r"] as const).map((side, k) => Float64Array.from(frame.skateSurface(side, chosen[k]).flat()));
    for (let i = 0; i < left.length; i += 3) {
      for (let j = 0; j < right.length; j += 3) {
        const dx = left[i] - right[j];
        const dy = left[i + 1] - right[j + 1];
        const dz = left[i + 2] - right[j + 2];
        nearest = Math.min(nearest, dx * dx + dy * dy + dz * dz);
      }
    }
  }
  return Math.sqrt(nearest);
}

function step(from: Frame, to: Frame, bone: string): number[] {
  const [a, b] = [from.bone(bone), to.bone(bone)];
  return b.map((x, i) => x - a[i]);
}

/** Il vettore da `a` a `b`. */
function from(a: ArrayLike<number>, b: ArrayLike<number>): number[] {
  return [0, 1, 2].map((i) => b[i] - a[i]);
}

/** Quanto sale la linea da `a` a `b` rispetto all'orizzontale (gradi, negativa se scende). */
function slope(a: readonly number[], b: readonly number[]): number {
  return (Math.asin((b[1] - a[1]) / distance(a, b)) * 180) / Math.PI;
}

/** L'angolo tra due vettori, in gradi. */
function degrees(a: number[], b: number[]): number {
  const cos = a.reduce((sum, v, i) => sum + v * b[i], 0) / (Math.hypot(...a) * Math.hypot(...b));
  return (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI;
}

function distance(a: readonly number[], b: readonly number[]): number {
  return Math.hypot(...a.map((x, i) => x - b[i]));
}
