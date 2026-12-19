/* Where everything hangs along the wall, and the camera that looks at it.
   Plain numbers, no three.js: the page places its text with this before the
   3D has loaded. One unit is about half a metre; x runs along the wall. */

export const WALL = -3.05; // the wall's face
export const FOV = 30;
const TAN = Math.tan((FOV * Math.PI) / 360);

/* loop: from one bed to the next. lead: how far left of him the camera stands
   at the bed. Blocks are the page's own text, x at their left edge (wide) or
   centre (tall), y at their middle; w is their width on the wall. */
export const WIDE = {
  wide: true, loop: 36, boards: 10, lead: -2.75, moon: 3.55, dawn: 2.35, desk: 14.4,
  items: { poster: 4.35, plant: 3.05, gallery: 7.3, calendar: 21.05, shelf: 24.35, lamp: 26.75 },
  blocks: {
    copy: { x: -7.5, y: 2.8, w: 4.7, at: 0 },
    crew: { x: 5.5, y: 4.5, w: 3.62, at: 0.283 },
    stack: { x: 17.35, y: 3.3, w: 2.75, at: 0.58 },
    builds: { x: 22.6, y: 3.2, w: 3.5, at: 0.806 },
  },
  shots: [
    [0, { w: 8.9, h: 5.15, y: 1.95, z: -1.1, tilt: 0.14 }],
    [0.14, { w: 8.9, h: 5.25, y: 2, z: -0.9, tilt: 0.13 }],
    [0.28, { w: 8.9, h: 5.3, y: 2.05, z: -0.6, tilt: 0.11 }],
    [0.41, { w: 8.6, h: 5.1, y: 1.95, z: 0, tilt: 0.13 }],
    [0.665, { w: 8.6, h: 5.1, y: 1.95, z: 0, tilt: 0.13 }],
    [0.76, { w: 8.9, h: 5.3, y: 2.05, z: -0.6, tilt: 0.11 }],
    [1, { w: 8.9, h: 5.15, y: 1.95, z: -1.1, tilt: 0.14 }],
  ],
};
export const TALL = {
  wide: false, loop: 27.2, boards: 8, lead: -0.35, moon: 1.1, dawn: -0.1, desk: 12.9,
  items: { poster: 3.05, plant: 3.0, gallery: 6.2, calendar: 17.1, shelf: 20, lamp: 22.4 },
  blocks: { copy: { x: -0.2, at: 0 }, crew: { x: 6.2, at: 0.283 }, stack: { x: 12.9, at: 0.58 }, builds: { x: 20, at: 0.806 } },
  shots: [
    [0, { w: 5.0, h: 4.8, y: 2.2, z: -1.1, tilt: 0.14 }],
    [0.25, { w: 4.9, h: 4.7, y: 2.1, z: -0.8, tilt: 0.12 }],
    [0.41, { w: 4.9, h: 4.9, y: 2.2, z: 0, tilt: 0.13 }],
    [0.665, { w: 4.9, h: 4.9, y: 2.2, z: 0, tilt: 0.13 }],
    [0.82, { w: 4.9, h: 4.7, y: 2.1, z: -0.8, tilt: 0.12 }],
    [1, { w: 5.0, h: 4.8, y: 2.2, z: -1.1, tilt: 0.14 }],
  ],
};

/* The part of the screen the room has to fit in: all of it, or on tall
   screens what is left under the words, whose height words(layout) gives. */
export function measure(host, words) {
  const W = host.clientWidth, H = host.clientHeight;
  const layout = W >= 600 && W / H >= 1.2 ? WIDE : TALL;
  const under = words(layout), top = layout.wide ? 0 : 20 + under;
  const view = { left: 0, top, w: W, h: Math.max(180, H - top - (layout.wide ? 40 : 66)) };
  return { W, H, layout, view };
}

/* The camera for a shot: its distance, and where a point on the wall lands. */
export function lens({ W, H, view }, shot, cam) {
  const tall = Math.max((shot.w * H) / view.w, (shot.h * H) / view.h); // world units, top to bottom
  const dist = tall / (2 * TAN);
  const sin = Math.sin(shot.tilt), cos = Math.cos(shot.tilt);
  const eye = { x: cam, y: shot.y + dist * sin, z: shot.z + dist * cos };
  const cx = view.left + view.w / 2, cy = view.top + view.h / 2;
  const wall = (x, y) => {
    const dy = y - eye.y, dz = WALL - eye.z;
    const scale = H / 2 / TAN / (-dy * sin - dz * cos);
    return { x: cx + (x - cam) * scale, y: cy - (dy * cos - dz * sin) * scale, scale };
  };
  return { eye, cx, cy, wall };
}

/* The copy of something at `home` that is nearest the camera. */
export const nearest = (home, cam, loop) => home + loop * Math.round((cam - home) / loop);

/* The same for the first frame, as a script the page runs while it is being
   read: the words are in their place before anything is painted. The sums are
   measure() and lens() with the camera's numbers already worked out. */
export function opening() {
  const plan = (layout) => {
    const shot = layout.shots[0][1], cam = 0.15 + layout.lead, sin = Math.sin(shot.tilt), cos = Math.cos(shot.tilt);
    const away = (y) => 2 * TAN * ((shot.y - y) * sin + (shot.z - WALL) * cos);
    const blocks = {};
    for (const [name, { x, y = 2.5, w = 0 }] of Object.entries(layout.blocks)) {
      blocks[name] = { w, x: nearest(x + w / 2, cam, layout.loop) - cam, up: (y - shot.y) * cos - (WALL - shot.z) * sin, away: away(y) };
    }
    return { w: shot.w, h: shot.h, away: away(2.5), blocks };
  };
  return `(function (plans) {
  var pin = document.currentScript.parentNode, root = pin.closest(".studio"), wall = pin.querySelector(".s-wall");
  var all = [].slice.call(wall.querySelectorAll("[data-block]")), W = pin.clientWidth, H = pin.clientHeight;
  var wide = W >= 600 && W / H >= 1.2, plan = plans[wide ? 0 : 1];
  root.classList.add("is-live");
  root.dataset.layout = wide ? "wide" : "tall";
  var top = wide ? 0 : 20 + all[0].offsetHeight, h = Math.max(180, H - top - (wide ? 40 : 66));
  var tall = Math.max((plan.w * H) / W, (plan.h * H) / h), unit = H / (tall + plan.away);
  wall.style.setProperty("--u", unit.toFixed(2) + "px");
  root.dataset.small = wide && unit < 88;
  all.forEach(function (el) { if (wide) el.style.setProperty("--w", plan.blocks[el.dataset.block].w); });
  var apart = (all[0].offsetWidth + 28) / 6.2;
  all.forEach(function (el) {
    var b = plan.blocks[el.dataset.block], scale = H / (tall + b.away);
    el.style.transform = wide
      ? "translate(" + (W / 2 + b.x * scale).toFixed(1) + "px, " + Math.max(h / 2 - b.up * scale, el.offsetHeight / 2 + 8).toFixed(1) + "px) translate(-50%, -50%) scale(" + (scale / unit).toFixed(4) + ")"
      : "translate(" + (W / 2 + b.x * Math.max(scale, apart)).toFixed(1) + "px, " + (top - 12).toFixed(1) + "px) translate(-50%, -100%)";
  });
})(${JSON.stringify([plan(WIDE), plan(TALL)])})`;
}

/* The wall's colour as the light changes: the page's own background. */
const NIGHT = [13, 27, 20], DAWN = [252, 238, 227], DAY = [243, 247, 244];
export function wallTint({ daylight, golden }) {
  if (daylight < 0.4) return NIGHT;
  const t = Math.max(0, Math.min(1, (golden - 0.1) / 0.8));
  return DAY.map((v, i) => Math.round(v + (DAWN[i] - v) * t));
}
