import { BUTTON_ACTIONS, type RawInput, type Vec2, emptyRawInput } from "../../core/actions";
import { KEYBOARD_BUTTONS, KEYBOARD_MOVE, KEYBOARD_TRICK } from "./bindings";

/** Sorgente di input da tastiera: tiene traccia dei tasti premuti tramite gli eventi del browser. */
export class KeyboardSource {
  private readonly pressed = new Set<string>();
  private readonly gameCodes = new Set<string>([
    ...Object.values(KEYBOARD_BUTTONS).flat(),
    ...Object.values(KEYBOARD_MOVE),
    ...Object.values(KEYBOARD_TRICK),
  ]);

  constructor(target: Window = window) {
    target.addEventListener("keydown", (e) => {
      if (this.gameCodes.has(e.code)) e.preventDefault(); // evita lo scroll della pagina con spazio/frecce
      this.pressed.add(e.code);
    });
    target.addEventListener("keyup", (e) => this.pressed.delete(e.code));
    // Se la finestra perde il focus i keyup non arrivano: si azzera tutto.
    target.addEventListener("blur", () => this.pressed.clear());
  }

  private direction(keys: typeof KEYBOARD_MOVE | typeof KEYBOARD_TRICK): Vec2 {
    const held = (code: string) => Number(this.pressed.has(code));
    return { x: held(keys.right) - held(keys.left), y: held(keys.up) - held(keys.down) };
  }

  sample(): RawInput {
    const input = emptyRawInput();
    input.move = this.direction(KEYBOARD_MOVE);
    input.trick = this.direction(KEYBOARD_TRICK);
    for (const action of BUTTON_ACTIONS) {
      input.buttons[action] = KEYBOARD_BUTTONS[action].some((code) => this.pressed.has(code));
    }
    return input;
  }
}
