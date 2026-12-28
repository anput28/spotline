"""La presa di un grab: braccio e mano destri risolti perché il palmo arrivi su un punto di un pattino.

Le pose (nico_pose.py) dicono dove stanno busto, gambe e pattini, e da dove parte il braccio; qui si cercano, fotogramma per
fotogramma, le rotazioni più vicine a quelle che portano la base delle dita sul punto voluto, con le dita e il palmo nelle
direzioni date. Così la mano resta sul pattino anche mentre il corpo si muove.
"""

import math

import numpy as np
from mathutils import Matrix, Vector

V = Vector
HAND = "R"  # nei grab della demo prende sempre la destra
# ossa cercate, con il limite (gradi) di quanto si allontanano dalla posa di partenza prima di costare molto
FREE = {"shoulder": (14, 14, 14), "upper_arm": (75, 75, 75), "forearm": (70, 0, 0, 60), "hand": (35, 35, 35)}
ELBOW = (-140.0, -14.0)  # flessione minima e massima
TWIST = 80.0  # quanto l'avambraccio può girare su sé stesso, per parte: oltre, la manica si strizza (gradi)
POSITION = 3.0  # quanto conta arrivare sul punto rispetto a tutto il resto
DIRECTION = 0.05  # quanto contano le direzioni di dita e palmo
STEP = 12.0  # di quanto può girare al massimo un osso a ogni passo del calcolo: di più, il braccio finisce avvolto su sé stesso (gradi)
PALM_OFF = 0.024  # dal centro della mano alla superficie che preme sul pattino, polsiera compresa (m)
# ingombri da evitare: (estremi, distanza minima dal centro del braccio), vestiti compresi ma un po' schiacciati (m)
BODY = (("thigh", 0.150), ("calf", 0.125), ("torso", 0.215))
ALONG_ARM = ((0, 0.55), (0, 0.8), (1, 0.0), (1, 0.3), (1, 0.6), (1, 0.85))  # punti controllati: (0 braccio, 1 avambraccio) e dove
FINGERS = {"01": 38, "02": 52, "03": 34}  # dita chiuse sotto il bordo (gradi)


def chain(arm, bone):
    out = []
    while bone:
        out.append(bone)
        bone = arm.data.bones[bone].parent.name if arm.data.bones[bone].parent else None
    return out[::-1]


def world(arm, rotations, bone):
    """Matrice di un osso nella posa: `rotations` è {osso: (rotazione, spostamento)} (bone_rotations in nico_pose.py)."""
    m = Matrix.Identity(4)
    for name in chain(arm, bone):
        rest = arm.data.bones[name].matrix_local
        parent = arm.data.bones[name].parent
        q, move = rotations.get(name, (None, None))
        local = Matrix.Identity(4) if q is None else q.to_matrix().to_4x4()
        # rotazione attorno alla testa dell'osso, con gli assi del personaggio
        head = rest.to_translation()
        turn = Matrix.Translation(head + (move or V((0, 0, 0)))) @ local @ Matrix.Translation(-head)
        m = m @ turn
    return m


def knee_at(arm, rotations, side):
    """Anca, ginocchio e caviglia di una gamba nella posa, come li mette l'IK verso il pattino."""
    bones = arm.data.bones
    hip = world(arm, rotations, "pelvis") @ bones[f"thigh_{side}"].head_local
    ankle = world(arm, rotations, f"foot_ik_{side}") @ bones[f"foot_ik_{side}"].head_local
    pole = world(arm, rotations, f"knee_pole_{side}") @ bones[f"knee_pole_{side}"].head_local
    upper = (bones[f"calf_{side}"].head_local - bones[f"thigh_{side}"].head_local).length
    lower = (bones[f"foot_{side}"].head_local - bones[f"calf_{side}"].head_local).length
    line = ankle - hip
    reach = min(line.length, upper + lower - 1e-4)
    line.normalize()
    along = (upper ** 2 - lower ** 2 + reach ** 2) / (2 * reach)
    out = pole - hip
    out = (out - line * out.dot(line)).normalized()
    return hip, hip + line * along + out * math.sqrt(max(0.0, upper ** 2 - along ** 2)), ankle


def distance(p, a, b):
    k = min(1.0, max(0.0, (p - a).dot(b - a) / (b - a).length_squared))
    return (p - a.lerp(b, k)).length


def grip(arm, pose, skate, point, bone_rotations, guess=None, *, fingers, palm_to):
    """La posa con il braccio destro sul pattino `skate` ("L" o "R").

    point: dove preme la base delle dita, dalla caviglia: x verso l'esterno del piede, y all'indietro, z dal fondo delle ruote (m).
    fingers, palm_to: dove puntano le dita e dove guarda il palmo, con gli stessi assi.
    guess: la soluzione del fotogramma prima, da cui partire; senza, si provano più partenze e vale la migliore.
    Restituisce la posa, lo scarto in metri e la soluzione.
    """
    side = 1 if skate == "L" else -1
    foot = f"foot_ik_{skate.lower()}"
    rotations = bone_rotations(arm, pose)
    ankle = arm.data.bones[foot].head_local
    skate_world = world(arm, rotations, foot)
    turn = skate_world.to_3x3()
    target = skate_world @ V((ankle.x + side * point[0], ankle.y + point[1], point[2]))
    along = (turn @ V((side * fingers[0], fingers[1], fingers[2]))).normalized()
    inward = (turn @ V((side * palm_to[0], palm_to[1], palm_to[2]))).normalized()

    h = HAND.lower()
    solids = []
    for s in ("l", "r"):
        hip, knee, below = knee_at(arm, rotations, s)
        solids += [(hip, knee, BODY[0][1]), (knee, below, BODY[1][1])]
    solids.append((world(arm, rotations, "pelvis") @ arm.data.bones["pelvis"].head_local,
                   world(arm, rotations, "spine_03") @ arm.data.bones["spine_03"].tail_local, BODY[2][1]))
    wrist, knuckle = arm.data.bones[f"hand_{h}"].head_local, arm.data.bones[f"middle_01_{h}"].head_local
    finger_axis = (knuckle - wrist).normalized()
    across = (V((0, 1, 0)) - finger_axis * finger_axis.y).normalized()
    back = across.cross(finger_axis)
    palm = -back if back.z > 0 else back  # a riposo il dorso guarda in alto
    contact = knuckle + palm * PALM_OFF

    names = [(name, i) for name, limits in FREE.items() for i, limit in enumerate(limits) if limit]
    limits = np.array([FREE[name][i] for name, i in names], float)

    def values(name):
        rot = pose.get(f"{name}.{HAND}", (0, 0, 0))
        rot = rot["rot"] if isinstance(rot, dict) else rot
        return list(rot) + [0.0] * (len(FREE[name]) - len(rot))
    start = np.array([values(name)[i] for name, i in names], float)

    def posed(x):
        out = dict(pose)
        for name in FREE:
            rot = values(name)
            for (n, i), v in zip(names, x):
                if n == name:
                    rot[i] = float(v)
            out[f"{name}.{HAND}"] = tuple(rot)
        return out

    def errors(x, position=POSITION):
        turned = bone_rotations(arm, posed(x))
        m = world(arm, turned, f"hand_{h}")
        joints = [world(arm, turned, f"{bone}_{h}") @ arm.data.bones[f"{bone}_{h}"].head_local for bone in ("upperarm", "lowerarm", "hand")]
        hits = [max(0.0, radius - distance(joints[i].lerp(joints[i + 1], k), a, b)) for i, k in ALONG_ARM for a, b, radius in solids]
        r = m.to_3x3()
        bend = x[names.index(("forearm", 0))]
        beyond = max(0.0, bend - ELBOW[1], ELBOW[0] - bend)
        wrung = max(0.0, abs(x[names.index(("forearm", 3))]) - TWIST)
        return np.concatenate([position * np.array(m @ contact - target), DIRECTION * np.array(r @ finger_axis - along), DIRECTION * np.array(r @ palm - inward),
                               0.006 * (x - start) / limits, [0.01 * beyond, 0.01 * wrung], np.array(hits)])

    if guess is None:
        elbow = names.index(("forearm", 0))
        tries = [start + np.eye(len(start))[elbow] * bend for bend in (0, -30, -60)]
        # prima senza fretta di arrivare sul punto: così il braccio gira attorno al corpo invece di tagliarci attraverso
        solutions = [solve(errors, solve(lambda x: errors(x, 1.0), x)[0]) for x in tries]
    else:
        solutions = [solve(errors, guess)]
    x, e = min(solutions, key=lambda s: s[1] @ s[1])
    out = posed(x)
    out["fingers"] = HAND
    return out, float(np.linalg.norm(e[:3])) / POSITION, x


def solve(errors, x):
    """Minimi quadrati smorzati (Levenberg-Marquardt), con le derivate per differenze."""
    x, damping = x.copy(), 1e-3
    e = errors(x)
    for _ in range(60):
        jacobian = np.stack([(errors(x + step) - e) / 0.5 for step in np.eye(len(x)) * 0.5], axis=1)
        normal = jacobian.T @ jacobian
        move = np.linalg.solve(normal + damping * np.diag(np.diag(normal) + 1e-9), jacobian.T @ e)
        new = x - move * min(1.0, STEP / np.abs(move).max())
        tried = errors(new)
        if tried @ tried < e @ e:
            done = e @ e - tried @ tried < 1e-10
            x, e, damping = new, tried, damping * 0.3
            if done:
                break
        else:
            damping *= 5
            if damping > 1e6:
                break
    return x, e
