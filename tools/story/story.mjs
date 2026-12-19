/* His day, room by room, as frames. Writes <out>/<room>.bin for the renderer and plan.json for the page.
   node --import ./tools/story/resolve.mjs tools/story/story.mjs <out> [room] */
import { closeSync, openSync, writeFileSync, writeSync } from "node:fs";
import { createDay, T } from "../../components/site/home/devDay.js";
import { createTurn, createWalk } from "../../components/site/home/devWalk.js";
import { fixed, snapshot, U, waiting } from "./rig.mjs";

const clamp = (x) => Math.max(0, Math.min(1, x)), lerp = (a, b, t) => a + (b - a) * t, part = (x, a, b) => clamp((x - a) / (b - a)), ease = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const hump = (t, a, b) => Math.sin(part(t, a, b) * Math.PI), both = (f) => [f(-1), f(1)], PI = Math.PI, ANKLE = 0.22;
const mix = (a, b, t) => typeof a === "number" ? lerp(a, b, t) : Array.isArray(a) ? a.map((x, i) => mix(x, b[i] ?? x, t)) : Object.fromEntries(Object.keys(a).map((k) => [k, b[k] === undefined || typeof a[k] === "function" ? a[k] : mix(a[k], b[k], t)]));
const track = (keys, t) => { let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; return mix(keys[i][1], keys[i + 1][1], ease(part(t, keys[i][0], keys[i + 1][0]))); };
const at = (X, Y) => [X * U, -Y * U], place = (pose, X, Y, yaw) => ({ ...pose, x: X * U, z: -Y * U, ...(yaw !== undefined && { yaw }) });
const frames = (n, f, from = 0, to = 1) => Array.from({ length: n }, (_, i) => f(lerp(from, to, (i + 1) / n)));

/* ---------- moments of the old day ---------- */
const day = createDay({ loop: 22, desk: 9, lead: 0, shots: [[0, [0]], [1, [0]]] }), during = (name, t) => day(lerp(T[name][0] + 1e-6, T[name][1] - 1e-6, t));
const BED = { x: 0.15, z: during("rise", 0).pose.z }, STAND = { ...during("rise", 1).pose, specs: 1, lids: 0, slides: undefined };

/* ---------- walking, turning, sitting ---------- */
const walk = (points, from, n) => { const w = createWalk({ stand: STAND, points: points.map(([X, Y]) => at(X, Y)), from }); return { list: frames(n, w.walk), end: w.end }; };
const near = (a, b) => b + Math.round((a - b) / (2 * PI)) * 2 * PI;
const turn = ([X, Y], from, to, n) => { const [x, z] = at(X, Y), f = createTurn({ stand: STAND, x, z, from: near(from, to), to }); return frames(n, f); };
const HOLD = { hands: both((s) => [0.27 * s, 1.35, 0.4, -0.2 * s, -0.16, 1, 0, -1, 0, 1, 0.14]), elbows: both((s) => [0.9 * s, -0.5, -0.6]) };
const SEATED = { ...STAND, ...HOLD, y: 0.98, lean: 0, stance: 0.22, feet: both((s) => [0.3 * s, ANKLE, 0.78, 0, 0.14 * s]), knees: both((s) => [0.25 * s, 1, 1]), head: [0.04, 0] };
/* standing with his back to a chair, 0, to sitting on it, 1; the feet stay where they are */
const sitAt = ([X, Y], yaw) => {
  const ahead = 0.4, cos = Math.cos(yaw), sin = Math.sin(yaw), up = place(STAND, X + ahead * sin, Y - ahead * cos, yaw), down = place(SEATED, X, Y, yaw);
  return (t) => { const p = track([[0, up], [1, down]], t); p.lean += 0.5 * hump(t, 0, 1); p.feet = mix(up.feet.map(([x, y, z, a, b]) => [x, y, z + ahead * U * (1 - 1), a, b]), down.feet, ease(t)); const d = ahead * U * ease(t); p.feet = up.feet.map(([x, y, z, a, b], i) => [lerp(x, down.feet[i][0], ease(t)), y, z + d, a, b]); p.hands.forEach((h, i) => { h[0] += (i ? 0.15 : -0.15) * hump(t, 0, 1); h[2] += 0.05 * hump(t, 0, 1); }); return p; };
};

/* ---------- the jump: out over the edge of one floor, and down on to the next ---------- */
export const PITCH = 2.79; // metres from one floor to the next
const EDGE = 0.16, OUT = -0.75, AIR = 40, SEEN = 24; // SEEN: for so many of them the room below has him too.   // he leaps this far out toward the viewer
const CROUCH = { ...STAND, y: 1.36, lean: 0.5, head: [-0.22, 0], feet: [[-0.2, ANKLE, 0.04, 0, -0.1, 0], [0.2, ANKLE, -0.06, 0, 0.1, 0]], hands: both((s) => [0.46 * s, 1.12, -0.3, 0.05 * s, -0.85, -0.5, -s, 0, 0, 0.8, 0.4]), elbows: both((s) => [0.25 * s, -0.2, -1]), knees: both((s) => [0.2 * s, 0.5, 1]) };
const SPRING = { ...STAND, y: 1.84, lean: 0.18, head: [-0.04, 0], feet: [[-0.18, 0.44, 0.12, 0.45, -0.1, 0.2], [0.19, 0.3, -0.2, 0.85, 0.1, 0.6]], hands: [[-0.46, 1.5, 0.3, -0.05, -0.35, 0.95, 1, 0, 0, 0.8, 0.4], [0.36, 1.82, 0.66, -0.1, 0.45, 0.9, -1, 0, 0, 0.8, 0.4]], elbows: both((s) => [0.35 * s, -1, -0.6]), knees: both((s) => [0.15 * s, 0.4, 1]) };
const LEAP = { ...STAND, y: 1.768, lean: 0.27, twist: 0.16, head: [0.1, 0], feet: [[-0.2, 0.9, 0.5, 0.05, -0.08, 0], [0.2, 0.62, -0.55, 1.05, 0.1, 0.1]], knees: both((s) => [0.15 * s, 0.4, 1]), hands: [[-0.66, 1.4, -0.42, -0.2, -0.85, -0.4, 0.8, -0.2, -0.5, 0.8, 0.4], [0.36, 1.92, 0.7, -0.15, 0.5, 0.85, -0.95, -0.2, 0, 0.8, 0.45]], elbows: [[-0.4, -0.1, -1], [0.45, -1, -0.4]] };
const FLOAT = { ...LEAP, lean: 0.22, twist: 0.06, head: [0.24, 0], feet: [[-0.2, 0.68, 0.46, 0.1, -0.08, 0], [0.2, 0.56, -0.24, 0.75, 0.1, 0]], hands: [[-0.78, 1.5, -0.12, -0.5, -0.8, 0.05, 0.5, -0.5, -0.6, 0.8, 0.35], [0.6, 1.66, 0.52, 0.2, -0.05, 0.95, -0.7, -0.6, 0, 0.8, 0.4]], elbows: [[-0.4, -0.5, -1], [0.45, -1, -0.5]] };
const DROP = { ...STAND, y: 1.74, lean: 0.2, head: [0.28, 0], feet: [[-0.21, 0.5, 0.26, 0.2, -0.1, 0], [0.22, 0.36, 0.06, 0.4, 0.12, 0]], knees: both((s) => [0.2 * s, 0.4, 1]), hands: [[-0.74, 1.46, 0.14, -0.4, -0.75, 0.35, 0.5, -0.5, -0.5, 0.8, 0.35], [0.7, 1.54, 0.34, 0.35, -0.55, 0.7, -0.5, -0.7, -0.3, 0.8, 0.35]], elbows: both((s) => [0.4 * s, -0.7, -0.9]) };
const LAND = { ...STAND, y: 1.12, lean: 0.62, head: [-0.24, 0], feet: [[-0.23, ANKLE, 0.06, 0, -0.18, 0], [0.23, ANKLE, -0.04, 0, 0.2, 0]], knees: both((s) => [0.34 * s, 0.4, 1]), hands: [[-0.5, 0.96, 0.4, -0.1, -0.75, 0.6, 0.7, -0.4, -0.3, 0.8, 0.4], [0.48, 1.08, 0.5, 0.05, -0.5, 0.85, -0.7, -0.5, -0.2, 0.8, 0.4]], elbows: both((s) => [0.4 * s, -0.5, -1]) };
const flight = Array.from({ length: AIR }, (_, i) => { const t = (1.06 * (i + 1)) / AIR; return { t: t / 1.06, up: 2.57 * t - 5.03 * t * t }; });
const TURN = 0.3; // and a little to the side, as one does
const inAir = (t) => track([[0, SPRING], [0.34, LEAP], [0.64, FLOAT], [0.88, DROP], [1, { ...DROP, y: 1.64, feet: LAND.feet }]], t);
/* one leap, seen from the room he leaves and from the one he lands in */
const leap = (from, to) => ({ t, up }) => ({ ...place(inAir(t), lerp(from, to, t), t < 0.7 ? lerp(EDGE, OUT, ease(t / 0.45)) : lerp(OUT, EDGE, ease(part(t, 0.7, 1))), TURN * hump(t, 0, 0.9)), up });
const off = (X, TO = X) => [
  ...frames(5, (t) => place(track([[0, STAND], [0.8, CROUCH], [1, CROUCH]], t), X, EDGE, 0)), place(mix(CROUCH, SPRING, 0.6), X, EDGE, 0),
  ...flight.map(leap(X, TO)).map((p) => ({ ...p, up: Math.max(-PITCH, p.up) * U })),
];
const down = (X, FROM = X) => [
  ...flight.slice(-SEEN).map(leap(FROM, X)).map((p) => ({ ...p, up: Math.max(0, p.up + PITCH) * U })),
  ...frames(9, (t) => place(track([[0, { ...DROP, y: 1.64, feet: LAND.feet }], [0.3, LAND], [0.42, LAND], [1, STAND]], t), X, EDGE, 0)),
];

/* ---------- the rooms ---------- */
const rooms = {};
const room = (name, ...segments) => { const list = [], plan = {}; for (const [key, poses, extra] of segments) { plan[key] = [list.length, poses.length]; poses.forEach((pose, i) => list.push({ pose, seg: key, ...(extra?.((i + 1) / poses.length, i) ?? {}) })); } rooms[name] = { list, plan }; };
const loop = (n, f) => Array.from({ length: n }, (_, i) => f(i / n));

{ /* bedroom, sunrise: the alarm, up, a stretch, and out */
  const HIP = [-0.95, 1.66], shift = ({ pose }) => ({ ...pose, x: pose.x - BED.x + HIP[0] * U, z: pose.z - BED.z - HIP[1] * U }), STOP = [HIP[0], HIP[1] - 1.325 / U];
  const slides = waiting(place(STAND, ...STOP, 0)), bed = (p) => ({ ...shift(p), slides }), duvet = (p) => ({ edge: p.edge / U });
  const breathe = loop(10, (t) => ({ ...bed(during("stop", 0)), breath: 0.016 * (0.5 - 0.5 * Math.cos(2 * PI * t)) }));
  const edge = bed(during("rise", 0.89)), STRETCH = { ...edge, lean: -0.1, roll: 0.05, head: [-0.22, 0.1], lids: 0.85, hands: [[-0.36, 2.86, -0.06, 0.32, 1, -0.1, 0, 0, 1, 1, 0.9], [0.47, 2.78, -0.04, -0.1, 1, -0.12, 0, 0, 1, 1, 0.95]], elbows: both((s) => [1.1 * s, 0.15, -0.1]) };
  const WIDE = { ...edge, hands: both((s) => [1.02 * s, 1.9, 0.3, 1 * s, 0.2, 0.2, 0, 0, 1, 0.7, 0.6]), elbows: both((s) => [0.7 * s, -0.5, -0.5]) };
  const snooze = frames(14, (t) => bed(during("stop", t))), rise = frames(46, (t) => bed(during("rise", t)), 0, 0.89), reach = frames(14, (t) => track([[0, edge], [0.3, WIDE], [0.62, STRETCH], [0.8, STRETCH], [1, STRETCH]], t)), lower = frames(8, (t) => track([[0, STRETCH], [0.5, WIDE], [1, edge]], t));
  const stand = frames(8, (t) => ({ ...shift(during("rise", t)), ...(t < 0.93 && { slides }) }), 0.89, 1), forth = walk([STOP, [-0.93, 0.6], [-0.9, EDGE]], 0, 12);
  const dv = (p) => () => duvet(p);
  room("wake", ["sleep", breathe, (t, i) => ({ edge: breathe[i].edge / U, breath: breathe[i].breath })], ["snooze", snooze, (t, i) => duvet(snooze[i])], ["rise", rise, (t, i) => duvet(rise[i])], ["stretch", reach], ["lower", lower], ["stand", stand], ["walk", forth.list], ["off", off(-0.9, -0.8)]);
  /* and at night the same steps the other way */
  const home = walk([[-0.8, EDGE], [-0.84, 0.5], STOP], 0, 14), lie = [...stand].reverse(), back = [...rise].reverse().map((p, i, a) => ({ ...p, lids: Math.max(p.lids, ease(part(i / a.length, 0.9, 1))) }));
  room("sleep", ["down", down(-0.8)], ["walk", home.list], ["turn", turn(STOP, home.end, 0, 8)], ["sit", lie], ["lie", back, (t, i) => duvet(back[i])], ["sleep", breathe, (t, i) => ({ edge: breathe[i].edge / U, breath: breathe[i].breath })]);
}
{ /* the desk: the chair swivels to meet him, and lets him out on the same side */
  const SEAT = 1.8, spin = ({ pose }) => ({ ...pose, x: -(pose.x - 9 * 1), z: -SEAT * U - (pose.z + 0.5), yaw: pose.yaw + PI }), BY = [0.84 / U, SEAT - 0.32 / U];
  const chair = (k) => ({ chair: [lerp(-PI / 2, 0, k), lerp(-0.3, 0, k) / U] }), sits = (t) => spin(during("sit", t)), k = (t) => ease(part(t, 0.5, 0.9));
  const come = walk([[-0.8, EDGE], [-0.45, 0.42], [0.2, 0.72], [0.52, 1.2], BY], 0, 28), WORK = sits(1);
  const taps = (t) => (n) => 0.2 * Math.max(0, Math.sin(2 * PI * (t * (2 + (n % 3)) + n * 0.37))) ** 3;
  const typing = loop(18, (t) => ({ ...WORK, taps: taps(t), head: [WORK.head[0] + 0.02 * Math.sin(2 * PI * t), WORK.head[1] + 0.16 * Math.sin(2 * PI * t)], hands: WORK.hands.map((h, i) => h.map((x, j) => j === 0 ? x + 0.012 * Math.sin(2 * PI * (t + i * 0.4)) : j === 1 ? x + 0.006 * Math.sin(2 * PI * (2 * t + i * 0.5)) : x)) }));
  const go = walk([BY, [0.78, 1.3], [0.74, 0.7], [0.6, EDGE]], PI / 2, 22);
  room("work", ["down", down(-0.8, -0.9), () => chair(1)], ["walk", come.list, (t) => chair(1 - ease(part(t, 0.6, 0.95)))], ["turn", turn(BY, come.end, PI / 2, 5), () => chair(0)], ["sit", frames(16, sits), (t) => chair(k(t))],
    ["typing", typing, () => chair(1)], ["rise", frames(14, (t) => sits(1 - t)), (t) => chair(k(1 - t))], ["go", go.list, (t) => chair(ease(part(t, 0.3, 0.7)))], ["off", off(0.6), () => chair(1)]);
}
{ /* the cafe: a coffee, and nothing to do */
  const SEAT = [-0.78, 1.05], yaw = 0.35, sit = sitAt(SEAT, yaw), SPOT = [SEAT[0] + 0.4 * Math.sin(yaw), SEAT[1] - 0.4 * Math.cos(yaw)], come = walk([[0.6, EDGE], [0.2, 0.27], [-0.25, 0.42], SPOT], 0, 18);
  const ease_ = { ...sit(1), lean: -0.12, head: [0.06, 0.1], feet: [[-0.2, ANKLE, 0.94, 0, -0.1, 0], [0.34, ANKLE, 0.74, 0, 0.3, 0]], knees: [[-0.2, 1, 1], [0.5, 1, 1]] }, rest = [-0.27, 1.33, 0.44, 0.2, -0.16, 1, 0, -1, 0, 1, 0.2], el = [-0.9, -0.5, -0.6];
  const pose = (hand, elbow, more) => ({ ...ease_, hands: [rest, hand], elbows: [el, elbow], ...more });
  const TAKE = pose([0.98, 1.64, 0.62, 0.72, -0.12, 0.7, -0.6, 0, 0.7, 1, 0.42], [1, -0.6, -0.3], { lean: 0.1, twist: 0.22, head: [0.2, 0.28] }), KEEP = pose([0.3, 1.66, 0.6, -0.62, 0.22, 0.75, -0.6, -0.1, -0.75, 1, 0.46], [1, -0.7, -0.2], { gaze: [0, 0] }), SIP = pose([0.2, 2.08, 0.46, -0.72, 0.42, 0.45, -0.5, -0.1, -0.8, 1, 0.46], [1, -0.35, 0.1], { head: [-0.1, 0.02], lids: 0.45, lean: -0.15 });
  const settle = frames(8, (t) => mix({ ...sit(1), hands: [rest, sit(1).hands[1]] }, pose(sit(1).hands[1], sit(1).elbows[1]), ease(t))), reach = frames(9, (t) => mix(settle[7], TAKE, ease(t))), lift = frames(9, (t) => mix(TAKE, KEEP, ease(t)));
  const sip = frames(12, (t) => mix(KEEP, SIP, ease(t))), idle = loop(12, (t) => ({ ...KEEP, breath: 0.008 * Math.sin(2 * PI * t), head: [KEEP.head[0] + 0.02 * Math.sin(2 * PI * t), KEEP.head[1] + 0.12 * Math.sin(2 * PI * t)] }));
  const cup = (n) => () => ({ cup: n }), go = walk([SPOT, [-0.56, 0.42], [-0.5, EDGE]], yaw, 9), turnIn = turn(SPOT, come.end, yaw, 7);
  room("cafe", ["down", down(0.6), cup(0)], ["walk", come.list, cup(0)], ["turn", turnIn, cup(0)], ["sit", frames(11, sit), cup(0)], ["settle", settle, cup(0)], ["reach", reach, cup(0)], ["lift", lift, cup(1)], ["idle", idle, cup(1)], ["sip", sip, cup(1)],
    ["go", go.list, cup(0)], ["off", off(-0.5), cup(0)]);
}
{ /* dinner: round the table, in with the chair, and eat */
  const IN = 1.58, BACK = 1.87, X = 0.1, SPOT = [X, BACK - 0.4], sit = sitAt([X, BACK], 0), round = [[-0.45, 1.5], [-0.74, 1.12], [-0.76, 0.55]], come = walk([[-0.5, EDGE], ...[...round].reverse(), SPOT], 0, 28);
  const chair = (y) => ({ chair: y }), scoot = (t) => { const p = { ...sit(1) }; p.z += (BACK - IN) * U * ease(t); p.feet = p.feet.map(([x, y, z, a, b], i) => [x, y + 0.06 * hump(t, i * 0.2, 0.8 + i * 0.2), z, a, b]); return p; };
  const at_ = (hands, elbows, more) => ({ ...scoot(1), lean: 0.1, hands, elbows, gaze: [0, 0.18], ...more }), el = both((s) => [0.95 * s, -0.6, -0.4]), left = [0.34, 1.6, 0.56, -0.5, -0.05, 0.85, -0.6, -0.5, 0, 1, 0.35];
  const PLATE = at_([[-0.17, 1.68, 0.6, 0.35, -0.45, 0.8, 0.15, -0.9, -0.4, 1, 0.5], left], el, { head: [0.2, 0.06], lids: 0.15 }), BITE = at_([[-0.13, 2.0, 0.54, 0.34, 0.62, -0.42, 0, 0.2, -1, 1, 0.55], left], [[-1, -0.5, 0.1], el[1]], { head: [0.06, 0], lids: 0.1, gaze: [0, 0] });
  const settle = frames(7, (t) => mix(scoot(1), PLATE, ease(t))), bite = frames(12, (t) => mix(PLATE, BITE, ease(t))), chew = loop(12, (t) => ({ ...PLATE, breath: 0.006 * Math.sin(2 * PI * t), head: [PLATE.head[0] + 0.02 * Math.sin(4 * PI * t), PLATE.head[1] - 0.05 * Math.sin(2 * PI * t)], hands: [PLATE.hands[0].map((x, j) => j === 0 ? x + 0.03 * Math.sin(2 * PI * t) : j === 2 ? x + 0.02 * Math.cos(2 * PI * t) - 0.02 : x), left] }));
  const go = walk([SPOT, ...round, [-0.8, EDGE]], 0, 28), y = (t) => lerp(BACK, IN, ease(t));
  room("dinner", ["down", down(-0.5), () => chair(BACK)], ["walk", come.list, () => chair(BACK)], ["turn", turn(SPOT, come.end, 0, 5), () => chair(BACK)], ["sit", frames(11, sit), () => chair(BACK)], ["scoot", frames(8, scoot), (t) => chair(y(t))], ["settle", settle, () => chair(IN)],
    ["chew", chew, () => chair(IN)], ["bite", bite, () => chair(IN)], ["go", go.list, () => chair(BACK)], ["off", off(-0.8), () => chair(BACK)]);
}

/* ---------- out ---------- */
const [dir, only] = process.argv.slice(2);
for (const [name, { list }] of Object.entries(rooms)) {
  if (only && only !== name) continue;
  const file = openSync(`${dir}/${name}.bin`, "w"); let size = 0;
  const put = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); writeSync(file, b); size += b.length; return [size - b.length, a.length]; };
  const out = list.map(({ pose, ...more }) => { const { parts, joints } = snapshot(pose); return { ...more, joints, parts: Object.fromEntries(Object.entries(parts).map(([k, p]) => [k, put(p)])) }; });
  const still = Object.fromEntries(Object.entries(fixed).map(([k, f]) => [k, Object.fromEntries(Object.entries(f).map(([q, a]) => [q, typeof a === "number" ? a : put(a)]))]));
  closeSync(file); writeFileSync(`${dir}/${name}.json`, JSON.stringify({ fixed: still, frames: out })); console.log(name, list.length, "frames", Math.round(size / 1e6), "MB");
}
writeFileSync(`${dir}/plan.json`, JSON.stringify({ flight: [AIR, SEEN], ...Object.fromEntries(Object.entries(rooms).map(([k, r]) => [k, { frames: r.list.length, ...r.plan }])) }));
