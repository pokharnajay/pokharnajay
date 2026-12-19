import * as THREE from "three";
import { RIG } from "./devRig";

/* Walking, built from footprints. Each print is fixed on the floor and the
   body travels over it, so a foot that is down never slides. One unit of
   `beat` is one step: a foot lands on every whole beat, stays down for
   DOWN beats (62% of its stride, as in a real walk) and swings the rest.

   A foot lands on its heel with the toes up, rolls flat, peels off from the
   heel while the toes stay put, then swings through just clear of the floor.
   Over it the hips rise and fall, shift to the standing leg, turn and dip
   with the swinging one; the shoulders turn the other way and the arms hang
   from them and follow. */

const clamp = (x) => Math.max(0, Math.min(1, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const part = (x, a, b) => clamp((x - a) / (b - a));
const PI = Math.PI;

const STEP = 1.12; // about two thirds of his leg
const DOWN = 1.24, SWING = 2 - DOWN;
const STRIKE = -0.32, PEEL = 0.92; // the foot's pitch as it lands and as it leaves
/* the hips' height through a step, fitted to measured walking: the knee is all
   but straight as the heel lands, gives 18 degrees as it takes the weight, is
   straight again as the body passes over it, and folds to 62 in the swing */
const HIPS = { y: 1.757, bob: 0.0336, top: 0.72, bob2: 0.006, top2: -0.05 };
const hipsAt = (beat) => HIPS.y + HIPS.bob * Math.cos(2 * PI * (beat - HIPS.top)) + HIPS.bob2 * Math.cos(4 * PI * (beat - HIPS.top2));
const LEG = (RIG.thigh + RIG.shin) * 0.9985; // all but straight
const ANKLE = RIG.ankle, HEEL = -0.14, BALL = 0.24, TOES = 0.16; // the foot, measured from under the ankle

/* where the ankle is, ahead of and above its place when the foot is flat,
   with the foot rolled on its heel (pitch < 0) or on the ball (pitch > 0) */
const roll = (pitch) => {
  const pivot = pitch < 0 ? HEEL : BALL, sin = Math.sin(pitch), cos = Math.cos(pitch);
  return { ahead: pivot - pivot * cos + ANKLE * sin, up: pivot * sin + ANKLE * cos };
};
/* how high the ankle must be for the lowest part of the sole to touch */
const touching = (pitch, bend) => {
  const sin = Math.sin(pitch), cos = Math.cos(pitch), ball = BALL * sin + ANKLE * cos;
  return Math.max(HEEL * sin + ANKLE * cos, ball, ball + TOES * Math.sin(pitch - bend));
};
/* the foot's pitch through the swing, as parts of PEEL and of STRIKE */
const PITCH = [[0, 1], [0.1, 1.04], [0.3, 0.66], [0.5, 0.24], [0.68, -0.04], [0.86, -0.29], [1, -0.32]];
const pitchAt = (q, peel, strike) => {
  let i = 0;
  while (i < PITCH.length - 2 && q > PITCH[i + 1][0]) i++;
  const at = (k) => PITCH[Math.max(0, Math.min(PITCH.length - 1, k))];
  const [a, b] = [at(i), at(i + 1)], t = part(q, a[0], b[0]), h = b[0] - a[0];
  const slope = (k) => (k <= 0 || k >= PITCH.length - 1 ? 0 : (at(k + 1)[1] - at(k - 1)[1]) / (at(k + 1)[0] - at(k - 1)[0]));
  const t2 = t * t, t3 = t2 * t;
  const v = (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * h * slope(i) + (-2 * t3 + 3 * t2) * b[1] + (t3 - t2) * h * slope(i + 1);
  return v > 0 ? v * peel : (v / 0.32) * -strike;
};

/* Puts world footprints into the pose's own frame. */
const settle = (pose, feet) => {
  const cos = Math.cos(pose.yaw), sin = Math.sin(pose.yaw);
  pose.feet = feet.map(([x, y, z, pitch, yaw, bend]) => {
    const dx = x - pose.x, dz = z - pose.z;
    return [dx * cos - dz * sin, y, dx * sin + dz * cos, pitch, yaw - pose.yaw, bend];
  });
  return pose;
};
/* a standing foot's print when he stands at x, z facing yaw; i 0 right, 1 left */
const print = (stand, i, x, z, yaw, wide = 1, back = 0) => {
  const [fx, , fz, , toe] = stand.feet[i], cos = Math.cos(yaw), sin = Math.sin(yaw);
  const a = fx * wide, b = fz - back;
  return { x: x + a * cos + b * sin, z: z - a * sin + b * cos, yaw: yaw + toe };
};

const SAMPLES = 160;
/* `from` is the way he faces before it, if that is not the way he is going. */
export function createWalk({ stand, points, from: facingFirst, look = () => 0 }) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const length = curve.getLength(), steps = Math.max(2, Math.round(length / STEP)), step = length / steps;
  const headings = Array.from({ length: SAMPLES + 1 }, (_, i) => {
    const d = curve.getTangentAt(i / SAMPLES);
    return Math.atan2(d.x, d.z);
  });
  const heading = (s) => {
    const x = clamp(s / length) * SAMPLES, i = Math.min(SAMPLES - 1, Math.floor(x));
    return lerp(headings[i], headings[i + 1], x - i);
  };
  const from = facingFirst ?? headings[0];
  const beats = steps + 1; // the last one brings the feet together
  /* how far along the body is: it gathers speed over the first step, and
     sheds it over the last */
  const along = (beat) => {
    const b = Math.min(beat, beats - beat), gone = b < 1 ? (b * b) / 2 : b - 0.5;
    return step * (beat < beats / 2 ? gone : steps - gone);
  };
  const facing = (beat) => lerp(from, heading(along(beat)), ease(beat / 1.9));

  /* every print, for each foot; he starts with the left, which is the side
     he turns to */
  const start = curve.getPointAt(0), prints = [0, 1].map((i) => [{ at: -1, ...print(stand, i, start.x, start.z, from), strike: 0 }]);
  for (let n = 1; n <= beats; n++) {
    const i = n % 2, s = Math.min(n, steps) * step, p = curve.getPointAt(clamp(s / length));
    const steady = n < steps;
    prints[i].push({
      at: n,
      ...print(stand, i, p.x, p.z, lerp(from, heading(s), ease((n + 0.35) / 1.9)), steady ? 0.78 : 1, steady ? -0.042 : 0),
      strike: n === beats ? 0 : STRIKE,
    });
  }
  const footAt = (i, beat) => {
    const list = prints[i];
    let k = 0;
    while (k < list.length - 1 && beat >= list[k + 1].at) k++;
    const here = list[k], next = list[k + 1], off = next ? next.at - SWING : Infinity;
    const peel = k ? PEEL : 0.6 * PEEL; // less of a push from a standstill
    if (beat < off) {
      const landing = here.strike * (1 - ease(part(beat, here.at, here.at + 0.21)));
      const leaving = next ? peel * part(beat, Math.max(0, off - 0.56), off) ** 2.6 : 0;
      const pitch = landing + leaving, { ahead, up } = roll(pitch);
      return [here.x + ahead * Math.sin(here.yaw), up, here.z + ahead * Math.cos(here.yaw), pitch, here.yaw, Math.max(0, pitch)];
    }
    const q = (beat - off) / SWING, a = roll(peel).ahead, b = roll(next.strike).ahead;
    const x0 = here.x + a * Math.sin(here.yaw), z0 = here.z + a * Math.cos(here.yaw);
    const x1 = next.x + b * Math.sin(next.yaw), z1 = next.z + b * Math.cos(next.yaw);
    /* leaves at the speed the push gave it, lands almost still */
    const q2 = q * q, q3 = q2 * q, h0 = 2 * q3 - 3 * q2 + 1, h1 = 1 - h0, v0 = (q3 - 2 * q2 + q) * 0.7 * peel, v1 = (q3 - q2) * 0.16;
    const pitch = pitchAt(q, peel, next.strike), bend = peel * (1 - ease(q / 0.28));
    return [
      x0 * h0 + x1 * h1 + v0 * Math.sin(here.yaw) + v1 * (x1 - x0),
      touching(pitch, bend) + 0.045 * Math.sin(PI * q) ** 1.5,
      z0 * h0 + z1 * h1 + v0 * Math.cos(here.yaw) + v1 * (z1 - z0),
      pitch,
      lerp(here.yaw, next.yaw, ease(q)),
      bend,
    ];
  };

  const walk = (t) => {
    const beat = beats * lerp(t, ease(t), 0.22);
    const s = along(beat), at = curve.getPointAt(clamp(s / length));
    const full = ease(beat / 1.3) * ease((beats - beat) / 1.3); // how much of a walk it is yet
    /* +1 as the left foot lands, -1 as the right one does */
    const left = (shift) => Math.cos(PI * (beat - 1 - shift));
    const yaw = facing(beat), sway = 0.028 * left(0.62) * full;
    const pose = {
      ...stand,
      x: at.x + sway * Math.cos(yaw),
      z: at.z - sway * Math.sin(yaw),
      yaw,
      y: lerp(stand.y, hipsAt(beat), full),
      stance: lerp(stand.stance, 0.15, full),
      hipTurn: -0.12 * left(0) * full,
      list: 0.016 * left(0.42) * full,
      twist: 0.13 * left(0.08) * full,
      roll: -0.022 * left(0.45) * full,
      lean: stand.lean + full * (0.008 + 0.01 * Math.cos(2 * PI * (beat - 0.2))),
    };
    const glance = look(t);
    pose.head = [0.015 - (pose.lean - stand.lean) * 0.7, glance - pose.twist * 0.9];
    pose.hands = stand.hands.map((rest, i) => {
      const side = i ? 1 : -1;
      const swing = 0.06 - 0.25 * side * left(0.06); // back as the foot on its side lands, further forward than back
      const bend = 0.27 - 0.12 * side * left(0.2); // and all but straight there
      const out = 0.09, upper = swing, fore = swing + bend;
      const hand = [
        (RIG.shoulder[0] + out * 1.1) * side,
        RIG.shoulder[1] - (RIG.upper * Math.cos(upper) + RIG.fore * Math.cos(fore)) * 0.985,
        RIG.shoulder[2] + RIG.upper * Math.sin(upper) + RIG.fore * Math.sin(fore),
        0, -Math.cos(fore + 0.12), Math.sin(fore + 0.12), -side, 0, -0.45, 0.6, 0.5,
      ];
      return rest.map((v, k) => lerp(v, hand[k], full));
    });
    settle(pose, [footAt(0, beat), footAt(1, beat)]);
    pose.feet.forEach(([x, y, z], i) => { // never so high that a foot comes off its print
      const side = i ? 1 : -1, across = x - side * RIG.hip[0] * Math.cos(pose.hipTurn), ahead = z - RIG.hip[2] + side * RIG.hip[0] * Math.sin(pose.hipTurn);
      pose.y = Math.min(pose.y, y - side * pose.list + Math.sqrt(LEG * LEG - across * across - ahead * ahead));
    });
    return pose;
  };
  return { walk, start: from, end: heading(length) };
}

/* Turning on the spot: four short steps, each foot set down part of the way
   round, the body following. */
export function createTurn({ stand, x, z, from, to }) {
  const body = (t) => lerp(from, to, ease(t));
  const stops = [0, 1].map((i) => [0, 1, 2].map((k) => {
    const t = k === 0 ? 0 : k === 1 ? 0.36 + i * 0.2 : 1;
    return print(stand, i, x, z, body(Math.min(1, k === 1 ? t + 0.06 : t)));
  }));
  return (t) => {
    const pose = { ...stand, x, z, yaw: body(t), y: stand.y - 0.012 * Math.sin(PI * part(t, 0, 1)) };
    return settle(pose, [0, 1].map((i) => {
      const first = i * 0.22, k = t < first + 0.5 ? 0 : 1;
      const q = part(t, first + k * 0.48 + 0.02, first + k * 0.48 + 0.28), a = stops[i][k], b = stops[i][k + 1], e = ease(q);
      const lift = Math.sin(PI * q);
      return [lerp(a.x, b.x, e), ANKLE + 0.09 * lift, lerp(a.z, b.z, e), 0.16 * lift * (1 - q), lerp(a.yaw, b.yaw, e), 0];
    }));
  };
}
