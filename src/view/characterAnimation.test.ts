import { describe, expect, it } from "vitest";
import { createDefaultTuning } from "../sim/skater/tuning";
import { loadGrindCatalog } from "../sim/tricks/catalog";
import { loadGrabCatalog } from "../sim/tricks/grabs";
import { ANIMATION_TUNING, chooseClips, CLIPS, ClipMixer, CrossoverSteps, type SkaterSnapshot } from "./characterAnimation";

const base: SkaterSnapshot = {
  state: "rolling",
  fakie: false,
  speed: 0,
  maxPushSpeed: 8,
  drive: { kind: "none", amount: 0 },
  turning: 0,
  crossover: 0,
  jumpCharge: 0,
  spinCharge: 0,
  spinRate: 0,
  spinLanded: 0,
  sinceJump: Number.POSITIVE_INFINITY,
  sinceLanding: Number.POSITIVE_INFINITY,
  obstacle: "right",
  grind: "soul",
  grab: null,
  fall: null,
};

describe("animazioni del personaggio", () => {
  it("fermo sta in idle, in movimento scorre", () => {
    expect(chooseClips(base).weights).toEqual({ idle: 1 });
    expect(chooseClips({ ...base, speed: 2 }).weights).toEqual({ glide_slow: 0.75, glide_fast: 0.25 });
    expect(chooseClips({ ...base, speed: 8 }).weights).toEqual({ glide_fast: 1 });
    expect(chooseClips({ ...base, speed: 3, fakie: true }).weights).toEqual({ glide_fakie: 1 });
  });

  describe("girarsi da fermo", () => {
    const FULL = 3; // rad/s, circa la velocità di rotazione da fermo

    it("fa dei passi dalla parte in cui gira", () => {
      expect(chooseClips({ ...base, turning: -FULL }).weights).toEqual({ turn_left: 1 });
      expect(chooseClips({ ...base, turning: FULL }).weights).toEqual({ turn_right: 1 });
    });

    it("i passi seguono la velocità di rotazione, e girando piano sono appena accennati", () => {
      const rate = ANIMATION_TUNING.turnStepRate;
      expect(chooseClips({ ...base, turning: rate }).speeds.turn_right).toBeCloseTo(1);
      expect(chooseClips({ ...base, turning: -rate / 2 }).speeds.turn_left).toBeCloseTo(0.5);
      const slow = chooseClips({ ...base, turning: 0.2 }).weights;
      expect(slow.turn_right).toBeLessThan(0.5);
      expect(slow.turn_right! + slow.idle!).toBeCloseTo(1);
    });

    it("smettendo di girare i pattini si posano, senza finire il passo a vuoto", () => {
      const { weights, speeds } = chooseClips(base);
      expect(weights).toEqual({ idle: 1 });
      expect(speeds).toMatchObject({ turn_left: 0, turn_right: 0 });
    });

    it("chi si muove, spinge o carica il salto curva con le animazioni di sempre", () => {
      expect(chooseClips({ ...base, turning: FULL, speed: 2 }).weights).not.toHaveProperty("turn_right");
      expect(chooseClips({ ...base, turning: FULL, drive: { kind: "push", amount: 1 } }).weights).toEqual({ push: 1 });
      expect(chooseClips({ ...base, turning: FULL, jumpCharge: 1 }).weights).toMatchObject({ turn_right: 0, jump_charge: 1 });
    });
  });

  describe("grab", () => {
    const air = { ...base, state: "airborne", sinceJump: 0.4, grab: "mute" } as const;

    it.each(loadGrabCatalog().grabs)("$id: in volo la sua posa, anche ruotando, in avanti e in fakie", ({ id, samePoseInFakie }) => {
      const inFakie = samePoseInFakie ? id : `${id}_fakie`;
      expect(chooseClips({ ...air, grab: id }).weights).toEqual({ [id]: 1 });
      expect(chooseClips({ ...air, grab: id, spinRate: 9 }).weights).toEqual({ [id]: 1 });
      expect(chooseClips({ ...air, grab: id, fakie: true }).weights).toEqual({ [inFakie]: 1 });
      expect(CLIPS).toEqual(expect.arrayContaining([id, inFakie]));
    });

    it.each(["safety", "method"])("%s: una posa sola, la stessa in avanti e in fakie (Angelo, 2026-12-29)", (grab) => {
      expect(chooseClips({ ...air, grab, fakie: true }).weights).toEqual({ [grab]: 1 });
      expect(CLIPS.filter((clip) => clip.startsWith(grab))).toEqual([grab]);
    });

    it("quando la presa conta, la mano è quasi arrivata: la posa si vede per intero", () => {
      const mixer = new ClipMixer("air");
      const targets = chooseClips(air);
      for (let t = 0; t < createDefaultTuning().grab.reachTime; t += 1 / 60) mixer.update(1 / 60, targets, targets.fade);
      expect(mixer.weights["mute" as keyof typeof mixer.weights]).toBeGreaterThan(0.9);
    });
  });

  describe("crossover", () => {
    const tight = { rolling: true, busy: false, speed: 5, turning: 2, groundNormalY: 1 };
    /** Tiene la situazione per un po', con il passo a un certo punto del ciclo (0-1). */
    const hold = (steps: CrossoverSteps, seconds: number, now: Partial<typeof tight> = {}, phase = 0.5) => {
      for (let t = 0; t < seconds; t += 1 / 60) steps.update(1 / 60, { ...tight, ...now }, phase);
      return steps.side;
    };

    it("parte in una curva stretta tenuta per un attimo, dalla parte della curva", () => {
      expect(hold(new CrossoverSteps(), 0.1)).toBe(0);
      expect(hold(new CrossoverSteps(), 0.5)).toBe(1);
      expect(hold(new CrossoverSteps(), 0.5, { turning: -2 })).toBe(-1);
    });

    it.each([
      ["su una rampa", { groundNormalY: 0.95 }],
      ["da fermo", { speed: 0.3 }],
      ["in una curva larga", { turning: 0.5 }],
      ["mentre frena, atterra o carica il salto", { busy: true }],
    ])("non parte %s", (_, now) => {
      expect(hold(new CrossoverSteps(), 1, now)).toBe(0);
    });

    it("lasciando la curva a gambe incrociate finisce il passo, poi torna a scorrere", () => {
      const steps = new CrossoverSteps();
      hold(steps, 0.5);
      expect(hold(steps, 0.3, { turning: 0 }, 0.5)).toBe(1);
      expect(hold(steps, 0.02, { turning: 0 }, 0.97)).toBe(0);
    });

    it("cambiando curva finisce il passo prima di incrociare dall'altra parte", () => {
      const steps = new CrossoverSteps();
      hold(steps, 0.5);
      expect(hold(steps, 0.4, { turning: -2 }, 0.5)).toBe(1);
      expect(hold(steps, 0.3, { turning: -2 }, 0.02)).toBe(-1);
    });

    it("se lascia terra smette subito", () => {
      const steps = new CrossoverSteps();
      hold(steps, 0.5);
      expect(hold(steps, 0.02, { rolling: false }, 0.5)).toBe(0);
    });

    it("prende il posto della spinta; in fakie la curva a destra sta alla sinistra del corpo", () => {
      const moving = { ...base, speed: 5, crossover: 1 } as const;
      expect(chooseClips(moving).weights).toEqual({ crossover_right: 1 });
      expect(chooseClips({ ...moving, drive: { kind: "push", amount: 1 } }).weights).toEqual({ crossover_right: 1 });
      expect(chooseClips({ ...moving, crossover: -1 }).weights).toEqual({ crossover_left: 1 });
      expect(chooseClips({ ...moving, fakie: true }).weights).toEqual({ crossover_left_fakie: 1 });
      expect(chooseClips({ ...moving, fakie: true, crossover: -1 }).weights).toEqual({ crossover_right_fakie: 1 });
      expect(chooseClips({ ...moving, drive: { kind: "brake", amount: 1 } }).weights).toEqual({ brake: 1 });
    });

    it("più va veloce, più i passi sono rapidi", () => {
      const speed = (v: number) => chooseClips({ ...base, speed: v, crossover: 1 }).speeds.crossover_right!;
      expect(speed(7)).toBeGreaterThan(speed(2));
    });
  });

  it("la spinta accelera con la velocità", () => {
    const slow = chooseClips({ ...base, speed: 0, drive: { kind: "push", amount: 1 } });
    const fast = chooseClips({ ...base, speed: 8, drive: { kind: "push", amount: 1 } });
    expect(slow.weights).toEqual({ push: 1 });
    expect(fast.speeds.push!).toBeGreaterThan(slow.speeds.push!);
    const fakie = [0, 4, 8].map((speed) => chooseClips({ ...base, speed, fakie: true, drive: { kind: "push", amount: 1 } }).speeds.push_fakie!);
    expect(fakie[1]).toBeGreaterThan(fakie[0]);
    expect(fakie[2]).toBeGreaterThan(fakie[1]);
  });

  it("la frenata si fonde secondo il comando, la carica accovaccia", () => {
    const brake = chooseClips({ ...base, speed: 4, drive: { kind: "brake", amount: 0.25 } });
    expect(brake.weights).toEqual({ brake: 0.25, glide_slow: 0.375, glide_fast: 0.375 });
    const crouch = chooseClips({ ...base, speed: 4, jumpCharge: 0.5 });
    expect(crouch.weights).toEqual({ glide_slow: 0.25, glide_fast: 0.25, jump_charge: 0.5 });
    const crouchFakie = chooseClips({ ...base, speed: 4, fakie: true, jumpCharge: 1 });
    expect(crouchFakie.weights).toEqual({ glide_fakie: 0, jump_charge_fakie: 1 });
  });

  it("gli altri stati hanno la loro animazione; l'atterraggio ammortizza", () => {
    expect(chooseClips({ ...base, state: "airborne" }).weights).toEqual({ air: 1 });
    expect(chooseClips({ ...base, state: "airborne", fakie: true }).weights).toEqual({ air_fakie: 1 });
    expect(chooseClips({ ...base, speed: 4, sinceLanding: 0.1 }).weights).toEqual({ land_impact: 1 });
    expect(chooseClips({ ...base, speed: 4, sinceLanding: 0.3 }).weights).toEqual({ land_recover: 1 });
  });

  it.each(loadGrindCatalog().grinds.map((g) => g.id))("%s: ogni grind del catalogo ha la sua posa, allo specchio e in fakie", (grind) => {
    const grinding = { ...base, state: "grinding", grind } as const;
    expect(chooseClips(grinding).weights).toEqual({ [grind]: 1 });
    expect(chooseClips({ ...grinding, obstacle: "left" }).weights).toEqual({ [`${grind}_mirror`]: 1 });
    expect(chooseClips({ ...grinding, fakie: true }).weights).toEqual({ [`${grind}_fakie`]: 1 });
    expect(chooseClips({ ...grinding, fakie: true, obstacle: "left" }).weights).toEqual({ [`${grind}_mirror_fakie`]: 1 });
    for (const variant of ["", "_mirror", "_fakie", "_mirror_fakie"]) expect(CLIPS).toContain(`${grind}${variant}`);
  });

  it.each([
    { fakie: false, takeoff: "jump_takeoff", air: "air" },
    { fakie: true, takeoff: "jump_takeoff_fakie", air: "air_fakie" },
  ])("subito dopo un salto stacca, poi vola (fakie: $fakie)", ({ fakie, takeoff, air }) => {
    const airborne = { ...base, state: "airborne", fakie } as const;
    expect(chooseClips({ ...airborne, sinceJump: 0 }).weights).toEqual({ [takeoff]: 1 });
    expect(chooseClips({ ...airborne, sinceJump: 0.1 }).weights).toEqual({ [takeoff]: 1 });
    expect(chooseClips({ ...airborne, sinceJump: 0.5 }).weights).toEqual({ [air]: 1 });
  });

  it("chi lascia un bordo senza saltare va subito in volo", () => {
    expect(chooseClips({ ...base, state: "airborne", sinceJump: Number.POSITIVE_INFINITY }).weights).toEqual({ air: 1 });
    expect(chooseClips({ ...base, state: "airborne", fakie: true, sinceJump: Number.POSITIVE_INFINITY }).weights).toEqual({ air_fakie: 1 });
  });

  describe("spin", () => {
    const FAST = 3 * Math.PI; // 540 gradi al secondo

    it("la carica torce il busto dalla parte dello spin, tanto quanto è carico", () => {
      const charging = { ...base, speed: 4, jumpCharge: 1 };
      expect(chooseClips({ ...charging, spinCharge: -1 }).weights).toMatchObject({ spin_windup: 1, jump_charge: 0 });
      expect(chooseClips({ ...charging, spinCharge: 1 }).weights).toMatchObject({ spin_windup_mirror: 1, jump_charge: 0 });
      expect(chooseClips({ ...charging, spinCharge: 0.25 }).weights).toMatchObject({ spin_windup_mirror: 0.25, jump_charge: 0.75 });
      expect(chooseClips({ ...charging, fakie: true, spinCharge: -1 }).weights).toMatchObject({ spin_windup_fakie: 1 });
      expect(chooseClips({ ...charging, fakie: true, spinCharge: 1 }).weights).toMatchObject({ spin_windup_mirror_fakie: 1 });
    });

    it.each([
      { spinRate: -FAST, fakie: false, clip: "spin_rotate" },
      { spinRate: FAST, fakie: false, clip: "spin_rotate_mirror" },
      { spinRate: -FAST, fakie: true, clip: "spin_rotate_fakie" },
      { spinRate: FAST, fakie: true, clip: "spin_rotate_mirror_fakie" },
    ])("ruotando in volo si raccoglie: $clip", ({ spinRate, fakie, clip }) => {
      const spinning = { ...base, state: "airborne", spinRate, fakie } as const;
      expect(chooseClips(spinning).weights).toEqual({ [clip]: 1 });
      expect(chooseClips({ ...spinning, sinceJump: 0.5 }).weights).toEqual({ [clip]: 1 });
    });

    it("prima di raccogliersi stacca con le gambe distese; finita la rotazione torna al volo", () => {
      const jumping = { ...base, state: "airborne", spinRate: FAST } as const;
      expect(chooseClips({ ...jumping, sinceJump: 0.05 }).weights).toEqual({ jump_takeoff: 1 });
      expect(chooseClips({ ...jumping, sinceJump: 0.5, spinRate: 0 }).weights).toEqual({ air: 1 });
    });

    it.each([
      { spinLanded: -2, fakie: false, clip: "spin_land" },
      { spinLanded: 2, fakie: false, clip: "spin_land_mirror" },
      { spinLanded: -1, fakie: true, clip: "spin_land_fakie" },
      { spinLanded: 3, fakie: true, clip: "spin_land_fakie" },
    ])("dopo $spinLanded mezzi giri le braccia fermano la rotazione: $clip", ({ spinLanded, fakie, clip }) => {
      const landed = { ...base, speed: 4, spinLanded, fakie };
      expect(chooseClips({ ...landed, sinceLanding: 0.05 }).weights).toEqual({ [clip]: 1 });
      expect(chooseClips({ ...landed, sinceLanding: 0.4 }).weights).toEqual({ [clip]: 1 });
      expect(chooseClips({ ...landed, sinceLanding: 2 }).weights).not.toHaveProperty(clip);
    });

    it("i pesi hanno sempre somma 1", () => {
      for (const fakie of [false, true]) {
        for (const spin of [-1, -0.4, 0, 0.4, 1]) {
          for (const state of ["rolling", "airborne"] as const) {
            for (const since of [0, 0.12, 0.2, 0.3, 1]) {
              const { weights } = chooseClips({ ...base, speed: 4, state, fakie, jumpCharge: Math.abs(spin), spinCharge: spin, spinRate: spin * FAST, spinLanded: Math.sign(spin), sinceJump: since, sinceLanding: since });
              expect((Object.values(weights) as number[]).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
            }
          }
        }
      }
    });
  });

  it("in fakie l'atterraggio ha le sue animazioni", () => {
    const landed = { ...base, speed: 4, fakie: true };
    expect(chooseClips({ ...landed, sinceLanding: 0.1 }).weights).toEqual({ land_impact_fakie: 1 });
    expect(chooseClips({ ...landed, sinceLanding: 0.3 }).weights).toEqual({ land_recover_fakie: 1 });
  });

  it("il corpo diventa inerte solo dopo un urto contro un ostacolo", () => {
    for (const fakie of [false, true]) {
      const falling = { ...base, state: "bailing", fakie } as const;
      expect(chooseClips({ ...falling, fall: { cause: "wall" } })).toMatchObject({ inert: true, weights: {} });
      for (const fall of [{ cause: "landing" }, { cause: "balance", side: "left" }, { cause: "balance", side: "right" }] as const) {
        const { inert, weights } = chooseClips({ ...falling, fall });
        expect(inert).toBe(false);
        expect(Object.values(weights)).toEqual([1]);
      }
      for (const state of ["rolling", "airborne", "grinding"] as const) {
        expect(chooseClips({ ...base, state, fakie, fall: { cause: "wall" } }).inert).toBe(false); // l'urto di prima è passato
      }
    }
  });

  it("dopo un atterraggio sbagliato scivola sulle ginocchia, o in fakie cade sul sedere", () => {
    const missed = { ...base, state: "bailing", fall: { cause: "landing" } } as const;
    expect(chooseClips(missed).weights).toEqual({ bail_knees: 1 });
    expect(chooseClips({ ...missed, fakie: true }).weights).toEqual({ bail_back: 1 });
  });

  // il lato è rispetto alla marcia: in fakie la destra della marcia è la sinistra del corpo
  it.each([
    { side: "left", fakie: false, clip: "bail_grind" },
    { side: "right", fakie: false, clip: "bail_grind_mirror" },
    { side: "right", fakie: true, clip: "bail_grind" },
    { side: "left", fakie: true, clip: "bail_grind_mirror" },
  ] as const)("perso l'equilibrio a $side (fakie: $fakie) scivola giù dal rail da quel lato", ({ side, fakie, clip }) => {
    expect(chooseClips({ ...base, state: "bailing", fakie, fall: { cause: "balance", side } }).weights).toEqual({ [clip]: 1 });
  });

  it.each([false, true])("perso l'equilibrio in un groove il corpo è di traverso: cade sulle ginocchia o sul sedere (fakie: %s)", (fakie) => {
    for (const side of ["left", "right"] as const) {
      const falling = { ...base, state: "bailing", fakie } as const;
      expect(chooseClips({ ...falling, fall: { cause: "balance", side, onto: "chest" } }).weights).toEqual({ bail_knees: 1 });
      expect(chooseClips({ ...falling, fall: { cause: "balance", side, onto: "back" } }).weights).toEqual({ bail_back: 1 });
    }
  });

  it("caricando un altro salto appena atterrato, i pesi hanno sempre somma 1", () => {
    for (const fakie of [false, true]) {
      for (const sinceLanding of [0, 0.1, 0.3, 1]) {
        for (const jumpCharge of [0, 0.3, 1]) {
          const { weights } = chooseClips({ ...base, speed: 4, fakie, sinceLanding, jumpCharge });
          expect((Object.values(weights) as number[]).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
        }
      }
    }
  });

  it("il mixer sfuma e tiene la somma a 1", () => {
    const mixer = new ClipMixer("idle");
    mixer.update(0.05, { weights: { push: 1 } }, 0.2);
    const sum = Object.values(mixer.weights).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1);
    expect(mixer.weights.push).toBeGreaterThan(0);
    expect(mixer.dominant).toBe("idle");
    for (let i = 0; i < 40; i++) mixer.update(0.05, { weights: { push: 1 } }, 0.2);
    expect(mixer.dominant).toBe("push");
  });

  it("un'animazione che riparte mentre si vede ancora lascia sfumare la posa in cui era", () => {
    const mixer = new ClipMixer("jump_takeoff");
    mixer.restart("jump_takeoff", 0.2);
    expect(mixer.weights.jump_takeoff).toBe(0);
    expect(mixer.leaving).toMatchObject([{ clip: "jump_takeoff", time: 0.2, weight: 1 }]);
    const sum = () => [...Object.values(mixer.weights), ...mixer.leaving.map((l) => l.weight)].reduce((a, b) => a + b, 0);
    mixer.update(1 / 60, { weights: { jump_takeoff: 1 } }, 0.2);
    expect(mixer.leaving[0].weight).toBeGreaterThan(0.95);
    expect(sum()).toBeCloseTo(1);
    for (let i = 0; i < 60; i++) mixer.update(1 / 60, { weights: { jump_takeoff: 1 } }, 0.2);
    expect(mixer.leaving).toEqual([]);
    expect(sum()).toBeCloseTo(1);
  });

  it("stacco e atterraggio sfumano più in fretta degli altri passaggi", () => {
    const usual = chooseClips(base).fade;
    expect(chooseClips({ ...base, state: "airborne", sinceJump: 0.1 }).fade).toBeLessThan(usual);
    expect(chooseClips({ ...base, sinceLanding: 0.1 }).fade).toBeLessThan(usual);
    expect(chooseClips({ ...base, state: "airborne" }).fade).toBe(usual);
  });

  it("un passaggio parte piano invece che di colpo, e dura uguale a 30 e a 120 fps", () => {
    const after = (seconds: number, fps: number) => {
      const mixer = new ClipMixer("idle");
      for (let i = 0; i < Math.round(seconds * fps); i++) mixer.update(1 / fps, { weights: { push: 1 } }, 0.2);
      return mixer.weights.push;
    };
    expect(after(1 / 60, 60)).toBeLessThan(after(2 / 60, 60) - after(1 / 60, 60));
    expect(after(0.2, 30)).toBeCloseTo(after(0.2, 120), 1);
    expect(after(1, 60)).toBeGreaterThan(0.99);
  });
});
