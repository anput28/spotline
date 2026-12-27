import type { Engine } from "@babylonjs/core/Engines/engine";
import { BUTTON_ACTIONS, type Vec2 } from "../core/actions";
import type { GameModule } from "../core/module";
import type { InputManager } from "../platform/input/InputManager";
import type { ServiceKeys } from "../platform/input/serviceKeys";

/** Righe di testo fornite da un altro modulo, ricalcolate a ogni aggiornamento dell'HUD. */
export type HudLines = () => string[];

/** Ogni quanto si aggiorna il testo (s). */
const REFRESH = 0.1;

const axes = (v: Vec2) => `x ${v.x.toFixed(2)}  y ${v.y.toFixed(2)}`;

/**
 * HUD testuale di sviluppo: FPS, righe dei moduli (stato dello skater, ultimo evento…),
 * stato dell'input e aiuto dei tasti di servizio. I moduli aggiungono righe con `addLines`.
 */
export class DebugHud implements GameModule {
  readonly name = "hud";
  private readonly sections: HudLines[] = [];
  private elapsed = 0;

  constructor(
    private readonly element: HTMLElement,
    private readonly engine: Engine,
    private readonly input: InputManager,
    private readonly serviceKeys: ServiceKeys,
  ) {}

  addLines(lines: HudLines): void {
    this.sections.push(lines);
  }

  render(dt: number): void {
    this.elapsed += dt;
    if (this.elapsed < REFRESH) return;
    this.elapsed = 0;

    const frame = this.input.current;
    const held = BUTTON_ACTIONS.filter((a) => frame.buttons[a].down);
    this.element.textContent = [
      `FPS ${this.engine.getFps().toFixed(0)}`,
      ...this.sections.flatMap((lines) => lines()),
      `Gamepad: ${this.input.gamepad.activeId ?? "nessuno"}`,
      `Movimento: ${axes(frame.move)}`,
      `Direzione del trick: ${axes(frame.trick)}`,
      `Pulsanti: ${held.length ? held.join(", ") : "-"}`,
      this.serviceKeys.help.join("   "),
    ].join("\n");
  }
}
