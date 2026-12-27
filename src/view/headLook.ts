import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Watched } from "../sim/skater/watching";
import { refreshWorldMatrix } from "./legIk";

const DEG = Math.PI / 180;
/** Oltre questa rotazione dai fianchi non si guarda: è quella dello sguardo in fakie (nico_pose.py). */
const MAX_TURN = 122 * DEG;
/** Le spalle seguono lo sguardo per questa parte, fino a questo angolo. */
const SHOULDER_SHARE = 0.45;
const MAX_SHOULDERS = 55 * DEG;
/** Quanto la testa gira rispetto alle spalle, e di questo quanta parte fa il collo. */
const MAX_NECK = 70 * DEG;
const NECK_SHARE = 0.45;
const UP_RANGE = [-35 * DEG, 10 * DEG] as const;
/** In quanto tempo la testa si volta verso l'ostacolo, o lo lascia (s). */
const TURN_TIME = 0.07;
const EYES = 1.5; // altezza degli occhi, circa (m)

/** Dove si guarda rispetto al corpo (rad): quanto a sinistra e quanto in su. */
export interface Gaze {
  turn: number;
  up: number;
}

/** Lo sguardo sull'ostacolo mentre si ruota: quanto conta sopra l'animazione, e dove punta. Quando finisce, la testa torna piano all'animazione. */
export class HeadLook {
  weight = 0;
  gaze: Gaze = { turn: 0, up: 0 };

  update(dt: number, watched: Watched | null, body: TransformNode): void {
    this.weight += ((watched ? 1 : 0) - this.weight) * (1 - Math.exp(-dt / TURN_TIME));
    if (watched) this.gaze = gazeAt(watched, body);
  }
}

function gazeAt({ point, obstacle }: Watched, body: TransformNode): Gaze {
  const axes = body.rotationQuaternion!;
  const [right, up, ahead] = [Vector3.Right(), Vector3.Up(), Vector3.Forward()].map((axis) => axis.applyRotationQuaternion(axes));
  const line = point.subtract(body.position).subtractInPlace(up.scale(EYES));
  const [x, y, z] = [right, up, ahead].map((axis) => Vector3.Dot(line, axis));
  let turn = Math.atan2(-x, z);
  // un punto alle spalle si guarda oltre la spalla dell'ostacolo; andando all'indietro la destra della marcia è la sinistra del corpo
  const shoulder = obstacle === "right" ? 1 : -1;
  if (Math.abs(turn) > Math.PI / 2 && Math.sign(turn) !== shoulder) turn += shoulder * 2 * Math.PI;
  return { turn: clamp(turn, -MAX_TURN, MAX_TURN), up: clamp(Math.atan2(y, Math.hypot(x, z)), ...UP_RANGE) };
}

/**
 * Le ossa che girano lo sguardo, dalla schiena alla testa. Si crea con il personaggio a riposo, quando guarda avanti. I conti si
 * fanno nello spazio di `root`, quello del glTF: X a sinistra, Y in alto, Z avanti.
 */
export class HeadBones {
  private readonly chestRest: Quaternion;
  private readonly headRest: Quaternion;

  constructor(
    private readonly root: TransformNode,
    private readonly spine: readonly TransformNode[],
    private readonly neck: TransformNode,
    private readonly head: TransformNode,
  ) {
    this.chestRest = this.rotationOf(spine[spine.length - 1]);
    this.headRest = this.rotationOf(head);
  }

  /** Gira spalle, collo e testa verso `gaze` partendo dalla posa attuale: con peso 1 il viso punta lì, per quanto il collo ci arriva. */
  aim({ turn, up }: Gaze, weight: number): void {
    const chest = this.rotationOf(this.spine[this.spine.length - 1]);
    const [neck, head] = [this.neck, this.head].map((bone) => this.rotationOf(bone));
    const facing = Vector3.Forward().applyRotationQuaternion(chest.multiply(Quaternion.Inverse(this.chestRest)));
    const shoulders = Math.atan2(facing.x, facing.z);
    const twist = (clamp(turn * SHOULDER_SHARE, -MAX_SHOULDERS, MAX_SHOULDERS) - shoulders) * weight;

    let parent = this.rotationOf(this.spine[0].parent as TransformNode);
    const place = (bone: TransformNode, rotation: Quaternion) => {
      bone.rotationQuaternion = Quaternion.Inverse(parent).multiply(rotation).normalize();
      parent = rotation;
    };
    const turned = this.spine.map((bone, i) => aboutUp((twist * (i + 1)) / this.spine.length).multiply(this.rotationOf(bone)));
    this.spine.forEach((bone, i) => place(bone, turned[i]));

    const reach = shoulders + twist;
    const wanted = aboutUp(clamp(turn, reach - MAX_NECK, reach + MAX_NECK)).multiply(Quaternion.RotationAxis(Vector3.Right(), -up)).multiply(this.headRest);
    const carried = aboutUp(twist);
    const from = carried.multiply(head);
    const to = Quaternion.Slerp(from, wanted, weight);
    const rest = Quaternion.Slerp(Quaternion.Identity(), to.multiply(Quaternion.Inverse(from)), NECK_SHARE);
    place(this.neck, rest.multiply(carried).multiply(neck));
    place(this.head, to);
  }

  private rotationOf(bone: TransformNode): Quaternion {
    const rotation = new Quaternion();
    refreshWorldMatrix(bone).multiply(this.root.getWorldMatrix().clone().invert()).decompose(undefined, rotation);
    return rotation;
  }
}

function aboutUp(angle: number): Quaternion {
  return Quaternion.RotationAxis(Vector3.Up(), angle);
}

function clamp(x: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, x));
}
