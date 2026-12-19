import * as THREE from "three";

/* One day, as a function of scroll. day(p) takes 0 → 1 and returns where he
   is, how he holds himself, and what the light does. Nothing here keeps
   state, so scrolling back simply runs the day backwards. */

const clamp = (x) => Math.max(0, Math.min(1, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const part = (p, a, b) => clamp((p - a) / (b - a));
const PI = Math.PI;

/* When each thing happens. */
export const T = {
  rise: [0.05, 0.25],
  run: [0.25, 0.385],
  turn: [0.385, 0.415],
  sit: [0.415, 0.49],
  work: [0.49, 0.73],
  leave: [0.73, 0.79],
  walk: [0.79, 0.895],
  lie: [0.895, 0.975],
};
export const DESK_Z = 0.72; // the desk set, on the platform
export const BED = { x: 0.15, z: -1.175, top: 0.72 };
const PARKED = 0.42; // the chair, rolled back from the desk

/* ----- poses ----- */
const both = (f) => [f(-1), f(1)];
const hands = {
  side: (s) => [0.57 * s, 0.82, 0.06, 0, -1, 0.1, -s, 0, 0, 0, 0.35],
  lap: (s) => [0.27 * s, 1.24, 0.5, -0.25 * s, -0.1, 1, 0, -1, 0, 1, 0.12],
  keys: (s) => [0.298 * s, 1.493, 0.625, -0.2 * s, -0.1, 1, 0.06 * s, -1, 0, 1, 0],
};
const down = (s) => [0.3 * s, 0, -1];
const out = (s) => [1 * s, -0.6, -0.28];

const ASLEEP = {
  x: BED.x, y: 0.98, z: BED.z, yaw: PI / 2, lean: -1.5, stance: 0.2,
  feet: both((s) => [0.2 * s, 0.87, 1.565, -1.25, 0.25 * s]),
  knees: both((s) => [0.2 * s, 1, 0]),
  hands: both((s) => [0.24 * s, 1.3, 0.31, -0.8 * s, 0, 0.1, 0, 0, -1, 0.6, 0.1]),
  elbows: both((s) => [1 * s, -0.3, -0.2]),
  head: [0.16, 0.62], lids: 1,
};
/* sitting up in bed, one hand rubbing his eyes */
const UP = {
  ...ASLEEP, y: 0.94, lean: -0.16,
  feet: both((s) => [0.2 * s, 0.87, 1.565, -1.1, 0.2 * s]),
  hands: [[-0.5, 1.12, 0.3, 0, -0.5, 1, 0, -1, 0, 1, 0.1], [0.17, 2.52, 0.5, -0.5, 0.75, -0.1, 0, 0.1, -1, 0.9, 0.5]],
  elbows: both((s) => [0.8 * s, -1, -0.1]),
  head: [0.2, 0.1], lids: 1,
};
const STRETCH = {
  ...UP, lean: -0.24,
  hands: both((s) => [0.74 * s, 2.98, 0.34, 0.1 * s, 1, 0, 0, 0, 1, 0, 0.7]),
  elbows: both((s) => [1 * s, 0.1, -0.5]),
  head: [-0.22, 0.3], lids: 0.8,
};
const SWING = {
  ...UP, y: 0.93, z: -1.45, yaw: PI * 0.76, lean: -0.1,
  feet: both((s) => [0.2 * s, 0.9, 0.86, -0.5, 0.1 * s]),
  knees: both((s) => [0.15 * s, 1, 0.5]),
  hands: both((s) => [0.5 * s, 1.1, 0.12, 0.1 * s, -0.5, 1, 0, -1, 0, 0.8, 0.1]),
  head: [0.1, 0], lids: 0.15,
};
const EDGE = {
  ...SWING, y: 0.9, z: -1.72, yaw: PI, lean: 0.12, stance: 0.2,
  feet: both((s) => [0.24 * s, 0.2, 0.74, 0, 0.1 * s]),
  knees: both((s) => [0.15 * s, 1, 1]),
  hands: both(hands.lap),
  elbows: both((s) => [0.9 * s, -0.5, -0.6]),
  head: [0.08, 0], lids: 0,
};
const STAND = {
  ...EDGE, y: 1.73, z: -2.5, lean: 0.02, stance: 0.17,
  feet: both((s) => [0.19 * s, 0.2, -0.04, 0, 0.12 * s]),
  knees: both((s) => [0.1 * s, 0.2, 1]),
  hands: both(hands.side),
  elbows: both(down),
  head: [0, 0],
};
const AT_CHAIR = { ...STAND, x: 0.84, z: PARKED - 0.02, yaw: PI / 2 };
const SEATED = {
  ...AT_CHAIR, x: 0, y: 0.98, z: PARKED, lean: 0, stance: 0.22,
  feet: both((s) => [0.32 * s, 0.2, 0.82, 0, 0.14 * s]),
  knees: both((s) => [0.25 * s, 1, 1]),
  hands: both((s) => [0.36 * s, 1.62, 0.44, -0.15 * s, -0.1, 1, 0, -1, 0, 1, 0.15]),
  elbows: both(out),
};
const WORKING = {
  ...SEATED, z: DESK_Z, yaw: 0,
  feet: both((s) => [0.45 * s, 0.2, 0.83, 0, 0.14 * s]),
  hands: both(hands.keys),
};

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

/* out of bed, 0 asleep → 1 standing */
const rise = (t) => {
  const pose = track([[0, ASLEEP], [0.3, UP], [0.36, UP], [0.5, STRETCH], [0.58, STRETCH], [0.74, SWING], [0.85, EDGE], [1, STAND]], t);
  pose.lean += 0.42 * hump(t, 0.85, 1); // lean in to stand up
  return pose;
};
/* from standing with his back to the chair, 0, to typing, 1 */
const sit = (t) => {
  const pose = track([[0, AT_CHAIR], [0.42, SEATED], [0.5, SEATED], [0.9, WORKING], [1, WORKING]], t);
  pose.lean += 0.5 * hump(t, 0, 0.42);
  pose.feet.forEach((f, i) => (f[1] += 0.07 * hump(t, 0.5 + i * 0.06, 0.84 + i * 0.06)));
  return pose;
};
/* The chair waits tucked in, turns to meet him, then swivels him to the desk. */
const chairAt = (t, p) => {
  const tucked = 1 - ease(part(p, 0.3, 0.385)) * (1 - ease(part(p, T.walk[0], T.walk[0] + 0.07)));
  const k = Math.max(tucked, ease(part(t, 0.5, 0.9)));
  return { yaw: lerp(PI / 2, 0, k), z: lerp(PARKED, DESK_Z, k) };
};

/* ----- the way between bed and desk, round the foot of the bed ----- */
const way = new THREE.CatmullRomCurve3(
  [[0.15, -2.5], [1.2, -2.78], [2.3, -2.2], [2.76, -1.1], [2.32, 0], [1.55, 0.38], [0.84, 0.4]].map(([x, z]) => new THREE.Vector3(x, 0, z)),
);
const LENGTH = way.getLength();
const STEPS = 240;
/* heading along it, as one unbroken angle */
const headings = (flip) => {
  const list = [];
  for (let i = 0; i <= STEPS; i++) {
    const d = way.getTangentAt(flip ? 1 - i / STEPS : i / STEPS).multiplyScalar(flip ? -1 : 1);
    let yaw = Math.atan2(d.x, d.z);
    const last = i ? list[i - 1] : PI / 2;
    yaw += Math.round((last - yaw) / (2 * PI)) * 2 * PI;
    list.push(yaw);
  }
  return list;
};
const THERE = headings(false), BACK = headings(true);
const heading = (list, u) => {
  const x = clamp(u) * STEPS, i = Math.min(STEPS - 1, Math.floor(x));
  return lerp(list[i], list[i + 1], x - i);
};

/* Arms and legs of a stride; `turn` is the cycle count, `amount` 0 → 1. */
const gait = (pose, turn, amount, run) => {
  const reach = run ? 0.58 : 0.42;
  pose.y -= amount * (run ? 0.13 : 0.06) - amount * (run ? 0.075 : 0.03) * Math.abs(Math.sin(turn * 2 * PI + 0.6));
  pose.lean += amount * (run ? 0.24 : 0.05);
  [0, 1].forEach((i) => {
    const s = i ? 1 : -1;
    const c = (((turn + i / 2) % 1) + 1) % 1;
    const swing = part(c, 0.5, 1);
    const z = c < 0.5 ? 1 - 4 * c : -Math.cos(PI * swing);
    const lift = Math.sin(PI * swing);
    const f = pose.feet[i];
    f[0] = lerp(f[0], 0.15 * s, amount);
    f[1] += amount * lift * (run ? 0.5 * (1 - 0.45 * swing) : 0.13);
    f[2] += amount * z * reach;
    f[3] += amount * (run ? 1.15 : 0.45) * lift * (1 - swing) - amount * 0.22 * Math.max(0, z) * (swing > 0.5 || c < 0.12 ? 1 : 0);
    const h = pose.hands[i], back = -z; // arms swing against the legs
    const target = run
      ? [(0.5 - 0.14 * Math.max(0, back)) * s, 1.42 + 0.26 * back, 0.26 + 0.34 * back, 0, 0, 1, -s, 0, 0, 0, 0.95]
      : [0.55 * s, 0.88 + 0.05 * Math.abs(back), 0.1 + 0.3 * back, 0, -1, 0.1, -s, 0, 0, 0, 0.4];
    pose.hands[i] = mix(h, target, amount);
    pose.elbows[i] = mix(pose.elbows[i], [0.45 * s, -0.35, -1], amount);
  });
  return pose;
};

const travel = (t, list, flip, from, run) => {
  const u = run ? lerp(t, ease(t), 0.7) : lerp(t, ease(t), 0.5);
  const at = way.getPointAt(clamp(flip ? 1 - u : u));
  const pose = mix(STAND, STAND, 0);
  pose.x = at.x;
  pose.z = at.z;
  pose.yaw = lerp(from, heading(list, u), ease(u / 0.14));
  const amount = ease(u / 0.1) * ease((1 - u) / 0.1);
  return gait(pose, (u * LENGTH) / (run ? 2.32 : 1.68), amount, run);
};
/* stepping round on the spot */
const pivot = (t, from, to, x, z) => {
  const pose = mix(STAND, STAND, 0);
  pose.x = x;
  pose.z = z;
  pose.yaw = lerp(from, to, ease(t));
  pose.feet.forEach((f, i) => (f[1] += 0.12 * Math.max(0, Math.sin(t * 4 * PI + i * PI))));
  return pose;
};

/* ----- light ----- */
const daylight = (p) => ease(part(p, 0.12, 0.36)) * (1 - ease(part(p, 0.74, 0.88)));
const golden = (p) => hump(p, 0.12, 0.44) ** 1.5 + hump(p, 0.62, 0.86) ** 1.5;

/* ----- camera: what must fit, where it looks, how steeply ----- */
const SHOTS = [
  [0, { w: 6.2, h: 3.9, y: 0.95, z: 1, tilt: 0.35 }],
  [0.2, { w: 6.3, h: 4.2, y: 1.15, z: 1, tilt: 0.28 }],
  [0.3, { w: 6.7, h: 4.9, y: 1.4, z: 0.6, tilt: 0.24 }],
  [0.48, { w: 6.9, h: 5, y: 1.1, z: 0, tilt: 0.215 }],
  [0.74, { w: 6.9, h: 5, y: 1.1, z: 0, tilt: 0.215 }],
  [0.86, { w: 6.7, h: 4.9, y: 1.4, z: 0.6, tilt: 0.24 }],
  [1, { w: 6.2, h: 3.9, y: 0.95, z: 1, tilt: 0.35 }],
];

/* ----- what the clock says ----- */
const HOURS = [[0, 3], [0.05, 6.5], [0.25, 7], [0.49, 9], [0.73, 20], [0.895, 23], [0.975, 23.5], [1, 27]];
const clock = (p) => {
  let i = 0;
  while (i < HOURS.length - 2 && p > HOURS[i + 1][0]) i++;
  return lerp(HOURS[i][1], HOURS[i + 1][1], part(p, HOURS[i][0], HOURS[i + 1][0])) % 24;
};

export function day(p) {
  const at = (name) => part(p, ...T[name]);
  let pose, up = 1, seat = 0;
  if (p < T.rise[1]) pose = rise((up = at("rise")));
  else if (p < T.run[1]) pose = travel(at("run"), THERE, false, PI, true);
  else if (p < T.turn[1]) pose = pivot(at("turn"), THERE[STEPS], -1.5 * PI, AT_CHAIR.x, AT_CHAIR.z);
  else if (p < T.leave[0]) pose = sit((seat = at("sit")));
  else if (p < T.leave[1]) pose = sit((seat = 1 - at("leave")));
  else if (p < T.walk[1]) pose = travel(at("walk"), BACK, true, PI / 2, false);
  else {
    const t = at("lie");
    up = 1 - t;
    /* face the room, then down */
    if (t < 0.16) pose = pivot(t / 0.16, BACK[STEPS], PI, STAND.x, STAND.z);
    else pose = rise((up = 1 - (t - 0.16) / 0.84));
  }
  const turn = PI
    + PI * ease(part(p, 0.235, 0.46))
    + 2 * PI * (0.5 - 0.5 * Math.cos(PI * part(p, 0.475, 0.735)))
    - PI * ease(part(p, 0.77, 0.915));
  return {
    pose, turn,
    up, // 0 in bed → 1 on his feet
    chair: chairAt(seat, p),
    typing: ease(part(seat, 0.9, 1)),
    daylight: daylight(p),
    golden: golden(p),
    lamp: (p < 0.3 ? hump(p, 0.06, 0.3) ** 0.5 : 0) + ease(part(p, 0.84, 0.88)) * (1 - ease(part(p, 0.968, 0.985))),
    shot: track(SHOTS, p),
    hour: clock(p),
  };
}
