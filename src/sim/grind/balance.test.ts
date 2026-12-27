import { describe, expect, it } from "vitest";
import { createDefaultTuning } from "../skater/tuning";
import { loadGrindCatalog } from "../tricks/catalog";
import { Balance, instabilityAt } from "./balance";
import { seededRandom } from "./random";

const DT = 1 / 60;
const tuning = createDefaultTuning().balance;

const levelOf = (id: string) => loadGrindCatalog().grinds.find((g) => g.id === id)!.level;
const SOUL = levelOf("soul");

/** Secondi prima di cadere (o `limit` se non cade), con un comando calcolato a ogni passo. */
function timeToFall(control: (b: Balance) => number, seed = 7, limit = 20, level = SOUL): number {
  const balance = new Balance(seededRandom(seed), level, tuning.entryKick);
  for (let t = 0; t < limit; t += DT) {
    balance.step(DT, control(balance), 6, tuning);
    if (balance.fallen) return t;
  }
  return limit;
}

describe("equilibrio sul grind", () => {
  it("senza correzioni si cade in fretta", () => {
    expect(timeToFall(() => 0)).toBeLessThan(2.5);
  });

  it("correggendo dal lato opposto a quello in cui si pende si resta su a lungo", () => {
    const corrected = timeToFall((b) => -Math.sign(b.value));
    expect(corrected).toBeGreaterThan(8);
  });

  it("premendo dal lato sbagliato si cade prima che senza fare nulla", () => {
    expect(timeToFall((b) => Math.sign(b.value))).toBeLessThan(timeToFall(() => 0));
  });

  it("con lo sbilanciamento all'aggancio si pende subito da un lato", () => {
    const balance = new Balance(seededRandom(5), SOUL, tuning.entryKick);
    for (let i = 0; i < 12; i++) balance.step(DT, 0, 6, tuning);
    expect(Math.abs(balance.value)).toBeGreaterThan(0.1);
  });

  it("il Soul ha esattamente l'instabilità di prima, qualunque sia il peso del livello", () => {
    for (const levelStep of [0, 0.15, 0.5]) expect(instabilityAt(SOUL, { ...tuning, levelStep })).toBe(tuning.instability);
  });

  it("l'instabilità cresce con il livello, e a zero nel pannello i livelli non contano", () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8].map((level) => instabilityAt(level, tuning));
    for (let i = 1; i < values.length; i++) expect(values[i]).toBeGreaterThan(values[i - 1]);
    expect(instabilityAt(8, { ...tuning, levelStep: 0 })).toBe(tuning.instability);
    expect(instabilityAt(1, { ...tuning, levelStep: 1.5 })).toBe(0); // mai negativa: si raddrizzerebbe da solo
  });

  it("il backside è un po' più instabile del frontside, meno del livello dopo; a zero nel pannello sono uguali", () => {
    const frontside = levelOf("groove");
    expect(instabilityAt(frontside, tuning, true)).toBeGreaterThan(instabilityAt(frontside, tuning));
    expect(instabilityAt(frontside, tuning, true)).toBeLessThan(instabilityAt(frontside + 1, tuning));
    expect(instabilityAt(frontside, { ...tuning, backsideStep: 0 }, true)).toBe(instabilityAt(frontside, tuning));
    /** Quanto si resta su in media senza correggere (s): con pochi semi vince il caso. */
    const lasting = (backside: boolean) => {
      let total = 0;
      for (let seed = 0; seed < 300; seed++) {
        const balance = new Balance(seededRandom(seed * 7919 + 13), frontside, tuning.entryKick, backside);
        for (; !balance.fallen; total += DT) balance.step(DT, 0, 6, tuning);
      }
      return total / 300;
    };
    expect(lasting(true)).toBeLessThan(lasting(false));
  });

  it("senza correzioni il Makio regge un po' più del Soul, e un grind difficile meno", () => {
    const average = (level: number) => Array.from({ length: 1000 }, (_, i) => timeToFall(() => 0, i * 7919 + 13, 20, level)).reduce((a, b) => a + b) / 1000; // con pochi semi vince il caso
    const [makio, soul, hard] = [average(levelOf("makio")), average(SOUL), average(8)];
    expect(makio).toBeGreaterThan(soul);
    expect(makio).toBeLessThan(soul * 1.5);
    expect(hard).toBeLessThan(soul);
  });

  it("anche al livello più alto, correggendo, si resta su", () => {
    expect(timeToFall((b) => -Math.sign(b.value), 7, 20, 8)).toBeGreaterThan(4);
  });

  it("con lo stesso seme si ripete identico", () => {
    expect(timeToFall(() => 0, 3)).toBe(timeToFall(() => 0, 3));
  });
});
