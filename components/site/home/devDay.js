import { WALL } from "./devView";
import { RIG } from "./devRig";
import { createTurn, createWalk } from "./devWalk";

/* One day, as a function of scroll. day(p) takes 0 → 1 and returns where he
   is, how he holds himself, and what the light does. Nothing here keeps
   state, so scrolling back simply runs the day backwards.

   The day runs left to right along one wall: bed at x 0, then the desk, then
   a bed again. That last bed is the first one, which is why it can repeat. */

const clamp = (x) => Math.max(0, Math.min(1, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const part = (p, a, b) => clamp((p - a) / (b - a));
const PI = Math.PI;

/* When each thing happens. */
export const T = {
  ring: [0.07, 0.104],
  stop: [0.084, 0.117],
  rise: [0.117, 0.218],
  face: [0.218, 0.234],
  walk: [0.234, 0.355],
  turn: [0.355, 0.375],
  sit: [0.375, 0.42],
  work: [0.42, 0.665],
  leave: [0.665, 0.7],
  home: [0.7, 0.927],
  lie: [0.927, 0.988],
};
/* The platform turns him to the window, and that is where he stays. */
const FACING = [0.425, 0.53];
export const DESK_Z = -0.5; // his seat at the desk
export const BED = { x: 0.15, z: WALL + 1.15, top: 0.72 };
export const CLOCK = { x: -1.72, y: 0.72, z: BED.z + 1.28 }; // on the bedside table
const PARKED = DESK_Z - 0.3; // the chair, rolled back from the desk

/* ----- poses ----- */
const both = (f) => [f(-1), f(1)];
const hands = {
  side: (s) => [0.46 * s, 0.82, 0.12, 0, -1, 0.14, -s, 0, -0.3, 0.4, 0.45],
  lap: (s) => [0.27 * s, 1.35, 0.4, -0.2 * s, -0.16, 1, 0, -1, 0, 1, 0.14],
  keys: (s) => [0.29 * s, 1.505, 0.535, -0.2 * s, -0.1, 1, 0.06 * s, -1, 0, 1, 0],
};
const down = (s) => [0.3 * s, 0, -1];

/* Hands are given from his chest, so one that rests on the bed or the duvet
   has to be worked out from how far he leans. `at` is measured from the floor
   under his hips, as feet are; then the way it points, the palm, and the rest
   as in `hands`. */
const fromChest = ({ lean, twist = 0, y: hips }, [x, y, z, dx, dy, dz, px, py, pz, k, curl]) => {
  const cos = Math.cos(lean), sin = Math.sin(lean), c = Math.cos(twist), n = Math.sin(twist);
  const turn = (a, u, v) => { const w = v * cos - u * sin; return [a * c - w * n, u * cos + v * sin, a * n + w * c]; };
  const [hx, hy, hz] = turn(x, y - hips, z);
  return [hx, hy + 0.98, hz, ...turn(dx, dy, dz), ...turn(px, py, pz), k, curl];
};
const poleFrom = ({ lean }, [x, y, z]) => [x, y * Math.cos(lean) + z * Math.sin(lean), z * Math.cos(lean) - y * Math.sin(lean)];
/* pressed into the mattress beside his hips, elbows out and back */
const PROP = (s) => [0.54 * s, BED.top + 0.1, -0.3, 0.55 * s, -0.1, 0.8, 0, -1, 0, 1, 0];
const PROP_ELBOW = (s) => [0.9 * s, 0.22, -0.65];

/* On his back, arms over the duvet and one hand on the other on his belly.
   `edge` is where the duvet's turned-down edge lies along the bed. */
const ON_BACK = { y: 0.955, lean: -1.53, twist: 0 };
const FOLDED = [[-0.32, 1.385, -0.2, 0.9, 0.36, 0.26, 0.38, -1, 0, 1, 0.03], [0.33, 1.33, -0.15, -0.9, 0.4, 0.22, -0.42, -1, 0, 1, 0]];
const ASLEEP = {
  x: BED.x, z: BED.z, yaw: PI / 2, ...ON_BACK, stance: 0.2,
  hipTurn: 0, list: 0, roll: 0,
  feet: both((s) => [0.2 * s, 0.87, 1.565, -1.25, 0.25 * s]),
  knees: both((s) => [0.2 * s, 1, 0]),
  hands: FOLDED.map((h) => fromChest(ON_BACK, h)),
  elbows: both((s) => [0.9 * s, -0.1, -0.8]),
  head: [0.16, -0.62], lids: 1, edge: -0.6, specs: 0,
};
const AWAKE = { ...ASLEEP, lids: 0.3 };
/* still lying down, an arm out to the alarm clock: above it, then on it */
const REACH = {
  ...ASLEEP, twist: -0.3, lids: 0.6,
  hands: [[-0.842, 2.598, 0.6, -0.731, 0.679, 0.066, -0.295, -0.041, -0.955, 0.8, 0.12], fromChest({ ...ON_BACK, twist: -0.3 }, FOLDED[1])],
  elbows: [[-0.4, -0.2, 0.9], ASLEEP.elbows[1]],
  head: [0.1, -0.85],
};
const SLAP = { ...REACH, hands: [[-0.909, 2.589, 0.384, -0.73, 0.68, 0.07, -0.295, -0.041, -0.955, 0.9, 0.1], REACH.hands[1]] };
/* sitting up in bed, the duvet in his lap */
const UP = {
  ...ASLEEP, y: 0.95, lean: -0.2,
  feet: both((s) => [0.2 * s, 0.87, 1.565, -1.1, 0.2 * s]),
  hands: both((s) => [0.2 * s, 1.36, 0.46, -0.3 * s, 0.1, 1, 0, -1, 0.1, 1, 0.3]),
  elbows: both((s) => [0.8 * s, -1, -0.2]),
  head: [0.12, -0.12], lids: 0, edge: 0.54,
};
/* both hands at his temples: the glasses are on */
const SPECS = {
  ...UP, lean: -0.1,
  hands: both((s) => [0.27 * s, 2.13, 0.3, -0.2 * s, 1, -0.1, -s, 0, -0.1, 1, 0.3]),
  elbows: both((s) => [0.8 * s, -1, 0.1]),
  head: [0.08, 0], specs: 1,
};
/* takes hold of the duvet, and throws it down the bed */
const onDuvet = (lean, y, z) => both((s) => fromChest({ lean, y: 0.95 }, [0.24 * s, y, z, -0.1 * s, -0.25, 1, 0, -1, -0.2, 1, 0.75]));
const GRAB = { ...SPECS, lean: 0.02, hands: onDuvet(0.02, 1.42, 0.4), elbows: UP.elbows, head: [0.28, 0] };
const THROW = { ...GRAB, lean: 0.3, hands: onDuvet(0.3, 1.36, 0.98), head: [0.02, 0], edge: 1.36 };
/* knees up and feet flat, out from under it */
const DRAWN = {
  ...SPECS, y: 0.94, lean: -0.16, edge: 1.36,
  feet: both((s) => [0.19 * s, 0.85, 0.8, -0.12, 0.1 * s]),
  knees: both((s) => [0.12 * s, 1, 0.1]),
  hands: UP.hands, elbows: UP.elbows, head: [0.06, -0.2],
};
const SWING = {
  ...DRAWN, y: 0.93, z: BED.z + 0.275, yaw: PI * 0.24, lean: -0.12,
  feet: both((s) => [0.19 * s, 0.92, 0.88, -0.3, 0.1 * s]),
  knees: both((s) => [0.15 * s, 1, 0.5]),
  head: [0.1, 0],
};
const EDGE = {
  ...SWING, y: 0.9, z: BED.z + 0.545, yaw: 0, lean: 0.12, stance: 0.2,
  feet: both((s) => [0.19 * s, RIG.ankle, 0.74, 0, 0.12 * s]),
  knees: both((s) => [0.15 * s, 1, 1]),
  hands: both(hands.lap),
  elbows: both((s) => [0.9 * s, -0.5, -0.6]),
  head: [0.08, 0],
};
const STAND = {
  ...EDGE, y: 1.768, z: BED.z + 1.325, lean: 0.02, stance: 0.17,
  feet: both((s) => [0.19 * s, RIG.ankle, -0.04, 0, 0.12 * s]),
  knees: both((s) => [0.1 * s, 0.2, 1]),
  hands: both(hands.side),
  elbows: both(down),
  head: [0, 0],
};
/* At the desk, x from his seat, as it stands in the morning. He comes and goes
   by one side: the platform has turned by evening, so that side is his left
   on the way in and his right on the way out. */
const SIDE = -1;
const atChair = (s) => ({ ...STAND, x: 0.84 * s, z: PARKED - 0.02, yaw: (PI / 2) * s });
const seated = (side) => ({
  ...atChair(side), x: 0, y: 0.98, z: PARKED, lean: 0, stance: 0.22,
  feet: both((s) => [0.32 * s, RIG.ankle, 0.82, 0, 0.14 * s]),
  knees: both((s) => [0.25 * s, 1, 1]),
  hands: both(hands.lap),
  elbows: both((s) => [0.9 * s, -0.5, -0.6]),
});
const WORKING = {
  ...seated(1), z: DESK_Z, yaw: 0,
  feet: both((s) => [0.45 * s, RIG.ankle, 0.83, 0, 0.14 * s]),
  hands: both(hands.keys),
};
const BY_CHAIR = atChair(SIDE), SEATED = seated(SIDE);
/* His hands find the keys only once the chair is in, and leave them first:
   off the keyboard, back over the desk's edge, down to his thighs. */
const OVER = { hands: both((s) => [0.31 * s, 1.6, 0.33, -0.18 * s, -0.12, 1, 0, -1, 0, 1, 0.16]), elbows: both((s) => [0.95 * s, -0.55, -0.45]) };
const arms = ({ hands, elbows }) => ({ hands, elbows });
const REST = arms(SEATED), KEYS = arms(WORKING);

const mix = (a, b, t) => {
  if (typeof a === "number") return lerp(a, b, t);
  if (Array.isArray(a)) return a.map((v, i) => mix(v, b[i], t));
  const o = {};
  for (const k in a) o[k] = mix(a[k], b[k], t);
  return o;
};
const track = (keys, t) => {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  return mix(keys[i][1], keys[i + 1][1], ease(part(t, keys[i][0], keys[i + 1][0])));
};
const hump = (t, a, b) => Math.sin(part(t, a, b) * PI);

/* hands go round his thighs on the way up or down, not through them */
const clearLegs = (pose, k) => pose.hands.forEach((h, i) => {
  h[0] += (i ? 0.15 : -0.15) * k;
  h[2] += 0.05 * k;
});
/* the alarm: he feels for it, stops it, and takes the arm back */
const snooze = (t) => track([[0, ASLEEP], [0.46, REACH], [0.6, SLAP], [0.7, SLAP], [1, AWAKE]], t);
/* his weight on his hands, however far up he is */
const prop = (pose, k) => {
  if (k <= 0) return;
  pose.hands = mix(pose.hands, both((s) => fromChest(pose, PROP(s))), k);
  pose.elbows = mix(pose.elbows, both((s) => poleFrom(pose, PROP_ELBOW(s))), k);
};
/* out of bed, 0 awake → 1 standing */
export const SLIDES_ON = 0.9;
const rise = (t) => {
  const pose = track([[0, AWAKE], [0.28, UP], [0.4, SPECS], [0.46, SPECS], [0.53, GRAB], [0.61, THROW], [0.72, DRAWN], [0.81, SWING], [0.89, EDGE], [1, STAND]], t);
  pose.head[0] += 0.3 * hump(t, 0, 0.26); // the head comes up first
  if (t < 0.28) pose.edge = lerp(AWAKE.edge, UP.edge, ease(part(t, 0, 0.15))); // and the duvet is off his chest before he puts his hands down
  prop(pose, ease(part(t, 0.03, 0.12)) * (1 - ease(part(t, 0.25, 0.33))) + ease(part(t, 0.62, 0.7)) * (1 - ease(part(t, 0.81, 0.88))));
  pose.hands.forEach((h, i) => (h[0] += (i ? 0.3 : -0.3) * hump(t, 0, 0.16))); // off his belly, round his sides
  pose.lean += 0.42 * hump(t, 0.89, 1); // lean in to stand up
  clearLegs(pose, hump(t, 0.89, 1));
  return pose;
};
/* from standing with his back to the chair, 0, to typing, 1 */
const sit = (t) => {
  const pose = track([[0, BY_CHAIR], [0.42, SEATED], [0.5, SEATED], [0.9, WORKING], [1, WORKING]], t);
  pose.lean += 0.5 * hump(t, 0, 0.42);
  clearLegs(pose, hump(t, 0, 0.42));
  if (t > 0.42) Object.assign(pose, track([[0.42, REST], [0.62, REST], [0.8, OVER], [0.94, KEYS], [1, KEYS]], t));
  pose.feet.forEach((f, i) => (f[1] += 0.07 * hump(t, 0.5 + i * 0.06, 0.84 + i * 0.06)));
  return pose;
};
/* The chair waits tucked in, turns to meet him, then swivels him to the desk;
   in the evening it lets him out again. */
const chairAt = (t, p) => {
  const tucked = 1 - ease(part(p, T.walk[1] - 0.04, T.walk[1])) * (1 - ease(part(p, T.home[0], T.home[0] + 0.035)));
  const k = Math.max(tucked, ease(part(t, 0.5, 0.9)));
  return { yaw: lerp((PI / 2) * SIDE, 0, k), z: lerp(PARKED, DESK_Z, k) };
};

/* ----- light ----- */
const daylight = (p) => ease(part(p, 0.025, 0.08)) * (1 - ease(part(p, 0.73, 0.79)));
const golden = (p) => ease(part(p, 0.02, 0.06)) * (1 - ease(part(p, 0.09, 0.29))) + hump(p, 0.57, 0.8) ** 1.5;
const bedLamp = (p) => ease(part(p, 0.82, 0.875)) * (1 - ease(part(p, 0.977, 0.991)));
const floorLamp = (p) => ease(part(p, 0.72, 0.775)) * (1 - ease(part(p, 0.94, 0.97)));

/* ----- what the clocks say ----- */
const HOURS = [[0, 3], [0.015, 5.5], [0.068, 7], [0.104, 7.02], [0.218, 7.5], [0.42, 9], [0.665, 18.5], [0.7, 19], [0.927, 22.5], [0.988, 23], [1, 27]];
const clock = (p) => {
  let i = 0;
  while (i < HOURS.length - 2 && p > HOURS[i + 1][0]) i++;
  return lerp(HOURS[i][1], HOURS[i + 1][1], part(p, HOURS[i][0], HOURS[i + 1][0])) % 24;
};

export function createDay({ loop, desk, lead, shots }) {
  const aside = 0.84, behind = PARKED - 0.02; // where he stands to sit down, from the desk's middle
  /* both walks go to the right; the second passes in front of the desk and
     then of the bedside table */
  const toDesk = createWalk({
    stand: STAND,
    points: [[BED.x, STAND.z], [1.3, -0.36], [3.6, -0.2], [desk - 3.4, -0.34], [desk - 1.8, -0.74], [desk - aside, behind]],
  });
  const toBed = createWalk({
    stand: STAND, from: PI / 2,
    points: [[desk + aside, -behind], [desk + 1.9, -behind - 0.04], [desk + 4, 0.5], [loop - 3.4, 0.36], [loop - 1.5, 0.3], [loop + BED.x, STAND.z]],
    look: (t) => -0.5 * hump(t, 0.5, 0.72) ** 0.7, // a glance out of the picture, at you
  });
  const toWall = createTurn({ stand: STAND, x: BED.x, z: STAND.z, from: 0, to: toDesk.start });
  const toChair = createTurn({ stand: STAND, x: desk - aside, z: behind, from: toDesk.end, to: -PI / 2 });
  const toRoom = createTurn({ stand: STAND, x: loop + BED.x, z: STAND.z, from: toBed.end, to: 0 });
  const atDesk = (pose, turn) => { // from the desk's own directions to the room's
    const { x, z } = pose, cos = Math.cos(turn), sin = Math.sin(turn);
    pose.x = desk + x * cos + z * sin;
    pose.z = z * cos - x * sin;
    pose.yaw += turn;
    return pose;
  };

  return function day(p) {
    const at = (name) => part(p, ...T[name]);
    const turn = PI * ease(part(p, ...FACING));
    let pose, up = 1, seat = 0;
    if (p < T.stop[1]) pose = snooze((up = 0) || at("stop"));
    else if (p < T.rise[1]) pose = rise((up = at("rise")));
    else if (p < T.face[1]) pose = toWall(at("face"));
    else if (p < T.walk[1]) pose = toDesk.walk(at("walk"));
    else if (p < T.turn[1]) pose = toChair(at("turn"));
    else if (p < T.leave[1]) pose = atDesk(sit((seat = p < T.leave[0] ? at("sit") : 1 - at("leave"))), turn);
    else if (p < T.home[1]) pose = toBed.walk(at("home"));
    else {
      const t = at("lie");
      /* face the room, then down */
      if (t < 0.2) pose = toRoom(t / 0.2);
      else {
        pose = rise((up = 1 - (t - 0.2) / 0.8));
        pose.x += loop;
        pose.lids = Math.max(pose.lids, ease(part(t, 0.93, 1)));
      }
    }
    return {
      pose,
      up, // 0 in bed → 1 on his feet
      ring: p > T.ring[0] && p < T.ring[1] ? 1 : 0,
      turn, // the platform under the desk: half a turn while he works
      /* the camera walks with him, but stands back at the bed */
      cam: pose.x + lead * (1 - ease(part(p, 0.14, 0.3)) * (1 - ease(part(p, 0.805, T.home[1])))),
      chair: chairAt(seat, p),
      typing: ease(part(seat, 0.94, 1)),
      daylight: daylight(p),
      golden: golden(p),
      lamp: bedLamp(p),
      evening: floorLamp(p),
      shot: track(shots, p),
      hour: clock(p),
    };
  };
}
