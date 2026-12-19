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
  rise: [0.117, 0.205],
  walk: [0.205, 0.355],
  turn: [0.355, 0.375],
  sit: [0.375, 0.42],
  work: [0.42, 0.665],
  leave: [0.665, 0.7],
  home: [0.7, 0.935],
  lie: [0.935, 0.988],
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
const out = (s) => [1 * s, -0.6, -0.28];

const ASLEEP = {
  x: BED.x, y: 0.98, z: BED.z, yaw: PI / 2, lean: -1.5, stance: 0.2,
  hipTurn: 0, list: 0, twist: 0, roll: 0,
  feet: both((s) => [0.2 * s, 0.87, 1.565, -1.25, 0.25 * s]),
  knees: both((s) => [0.2 * s, 1, 0]),
  hands: both((s) => [0.24 * s, 1.3, 0.31, -0.8 * s, 0, 0.1, 0, 0, -1, 0.6, 0.1]),
  elbows: both((s) => [0.5 * s, -0.2, -1]),
  head: [0.16, -0.62], lids: 1,
};
/* still lying down, an arm out to the alarm clock: above it, then on it */
const REACH = {
  ...ASLEEP, twist: -0.3, lids: 0.66,
  hands: [[-0.87, 2.72, 0.74, -0.265, 0.16, -0.03, -0.295, -0.07, -0.953, 0.6, 0.1], ASLEEP.hands[1]],
  elbows: [[-0.4, -0.2, 0.9], ASLEEP.elbows[1]],
  head: [0.1, -0.85],
};
const SLAP = { ...REACH, hands: [[-0.944, 2.7, 0.5, -0.265, 0.16, -0.077, -0.295, -0.07, -0.953, 0.7, 0.1], ASLEEP.hands[1]] };
/* sitting up in bed, one hand rubbing his eyes */
const UP = {
  ...ASLEEP, y: 0.94, lean: -0.16,
  feet: both((s) => [0.2 * s, 0.87, 1.565, -1.1, 0.2 * s]),
  hands: [[-0.5, 1.12, 0.3, 0, -0.5, 1, 0, -1, 0, 1, 0.1], [0.17, 2.52, 0.5, -0.5, 0.75, -0.1, 0, 0.1, -1, 0.9, 0.5]],
  elbows: both((s) => [0.8 * s, -1, -0.1]),
  head: [0.2, -0.3], lids: 1,
};
const STRETCH = {
  ...UP, lean: -0.24,
  hands: both((s) => [0.74 * s, 2.98, 0.34, 0.1 * s, 1, 0, 0, 0, 1, 0, 0.7]),
  elbows: both((s) => [1 * s, 0.1, -0.5]),
  head: [-0.22, -0.5], lids: 0.8,
};
const SWING = {
  ...UP, y: 0.93, z: BED.z + 0.275, yaw: PI * 0.24, lean: -0.1,
  feet: both((s) => [0.2 * s, 0.9, 0.86, -0.5, 0.1 * s]),
  knees: both((s) => [0.15 * s, 1, 0.5]),
  hands: both((s) => [0.5 * s, 1.1, 0.12, 0.1 * s, -0.5, 1, 0, -1, 0, 0.8, 0.1]),
  head: [0.1, 0], lids: 0.15,
};
const EDGE = {
  ...SWING, y: 0.9, z: BED.z + 0.545, yaw: 0, lean: 0.12, stance: 0.2,
  feet: both((s) => [0.24 * s, RIG.ankle, 0.74, 0, 0.1 * s]),
  knees: both((s) => [0.15 * s, 1, 1]),
  hands: both(hands.lap),
  elbows: both((s) => [0.9 * s, -0.5, -0.6]),
  head: [0.08, 0], lids: 0,
};
const STAND = {
  ...EDGE, y: 1.73, z: BED.z + 1.325, lean: 0.02, stance: 0.17,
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

/* the alarm: he feels for it, stops it, and takes the arm back */
const snooze = (t) => track([[0, ASLEEP], [0.46, REACH], [0.6, SLAP], [0.7, SLAP], [1, ASLEEP]], t);
/* out of bed, 0 asleep → 1 standing */
const rise = (t) => {
  const pose = track([[0, ASLEEP], [0.3, UP], [0.36, UP], [0.5, STRETCH], [0.58, STRETCH], [0.74, SWING], [0.85, EDGE], [1, STAND]], t);
  pose.lean += 0.42 * hump(t, 0.85, 1); // lean in to stand up
  return pose;
};
/* from standing with his back to the chair, 0, to typing, 1 */
const sit = (t) => {
  const pose = track([[0, BY_CHAIR], [0.42, SEATED], [0.5, SEATED], [0.9, WORKING], [1, WORKING]], t);
  pose.lean += 0.5 * hump(t, 0, 0.42);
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
const HOURS = [[0, 3], [0.015, 5.5], [0.068, 7], [0.104, 7.02], [0.205, 7.5], [0.42, 9], [0.665, 18.5], [0.7, 19], [0.935, 22.5], [0.988, 23], [1, 27]];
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
    stand: STAND, from: 0,
    points: [[BED.x, STAND.z], [1.3, -0.36], [3.6, -0.2], [desk - 3.4, -0.34], [desk - 1.8, -0.74], [desk - aside, behind]],
  });
  const toBed = createWalk({
    stand: STAND, from: PI / 2,
    points: [[desk + aside, -behind], [desk + 1.9, -behind - 0.04], [desk + 4, 0.5], [loop - 3.4, 0.36], [loop - 1.5, 0.3], [loop + BED.x, STAND.z]],
    look: (t) => -0.5 * hump(t, 0.5, 0.72) ** 0.7, // a glance out of the picture, at you
  });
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
      }
    }
    return {
      pose,
      up, // 0 in bed → 1 on his feet
      ring: p > T.ring[0] && p < T.ring[1] ? 1 : 0,
      turn, // the platform under the desk: half a turn while he works
      /* the camera walks with him, but stands back at the bed */
      cam: pose.x + lead * (1 - ease(part(p, 0.14, 0.3)) * (1 - ease(part(p, 0.805, 0.935)))),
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
