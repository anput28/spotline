import type { EventBus } from "../core/events";
import type { GameModule } from "../core/module";
import type { SkaterEvents } from "../sim/skater/events";
import type { Skater } from "../sim/skater/Skater";

/** Per quanto resta a schermo il nome del trick dopo la fine del grind o l'atterraggio (s). */
const LINGER = 1.5;

/**
 * HUD di gioco del trick (ADR 0007, ADR 0016): al centro in basso il nome del grind in corso, della presa o dei trick
 * in aria appena atterrati, in rosso se si cade, e la barra dell'equilibrio con l'indicatore che si sposta verso
 * il lato in cui si pende.
 */
export class TrickHud implements GameModule {
  readonly name = "trick-hud";
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly marker: HTMLElement;
  private remaining = 0;

  constructor(
    parent: HTMLElement,
    private readonly skater: Skater,
    events: EventBus<SkaterEvents>,
  ) {
    this.root = element("div", "trick-hud", parent);
    this.title = element("div", "trick-hud__name", this.root);
    this.bar = element("div", "trick-hud__balance", this.root);
    this.marker = element("div", "trick-hud__marker", this.bar);
    this.root.hidden = true;

    events.on("skater:grind-start", (e) => {
      this.show(e.trick, false, Number.POSITIVE_INFINITY);
    });
    events.on("skater:grind-end", (e) => {
      if (e.cause === "balance") this.title.classList.add("trick-hud__name--failed");
      this.remaining = LINGER;
    });
    events.on("skater:grab", (e) => this.show(e.trick, false, Number.POSITIVE_INFINITY)); // fino all'atterraggio o al grind
    events.on("skater:respawn", () => (this.remaining = 0));
    events.on("skater:air-trick", (e) => this.show(e.trick, !e.landed, LINGER));
  }

  private show(trick: string, failed: boolean, seconds: number): void {
    this.title.textContent = trick;
    this.title.classList.toggle("trick-hud__name--failed", failed);
    this.remaining = seconds;
  }

  render(dt: number): void {
    const grind = this.skater.grind;
    if (!grind) this.remaining -= dt;
    this.root.hidden = this.remaining <= 0;
    this.bar.hidden = !grind;
    if (grind) {
      const value = Math.max(-1, Math.min(1, grind.balance.value));
      this.marker.style.left = `${50 + value * 50}%`;
      this.marker.classList.toggle("trick-hud__marker--danger", Math.abs(value) > 0.7);
    }
  }
}

function element(tag: string, className: string, parent: HTMLElement): HTMLElement {
  const el = document.createElement(tag);
  el.className = className;
  parent.appendChild(el);
  return el;
}
