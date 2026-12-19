import { createPings } from "./agentPings";
import { createCarry } from "./carry";
import { createPlan, PER_FRAME, ROOMS } from "./storyPlan";
import { createTurns } from "./turns";
import { getGlide } from "@/lib/motion";

/* Plays the day by scrolling. Each room is one path-traced picture, and every
   frame is the piece of it he is in, laid over the top (tools/story). The
   house is drawn on one canvas, so he never slips against the room; the
   screens on his desk are holes with live pages behind them. */

export const STORY = "/story/v1";
const SCREENS = { agent: [2560, 1440], scenario: [2560, 1440], laptop: [1728, 1117] };
/* the sky behind the house, top and bottom, at each stop */
const SKY = [[[203, 219, 232], [251, 231, 211]], [[205, 227, 242], [240, 246, 245]], [[243, 214, 172], [249, 235, 216]], [[38, 33, 63], [112, 66, 74]], [[7, 12, 24], [17, 29, 48]]];
const DAWN = [[46, 54, 92], [186, 118, 112]];
const clamp = (x) => Math.max(0, Math.min(1, x)), lerp = (a, b, t) => a + (b - a) * t, ease = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };

/* The CSS matrix that lays a w by h box onto four corners. */
function onto(w, h, [x0, y0, x1, y1, x2, y2, x3, y3]) {
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / det, k = (dx1 * dy3 - dx3 * dy1) / det;
  const m = [(x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w, (x3 - x0 + k * x3) / h, (y3 - y0 + k * y3) / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1];
  return `matrix3d(${m.map((v) => +v.toFixed(8)).join(",")})`;
}

/* The plan as the packer wrote it (tools/story/pack.py), with each frame's place in its file. */
function unpack(plan, small) {
  const info = { ...plan };
  for (const [name, reel] of Object.entries(plan)) {
    if (!reel.frames) continue;
    let size = 0;
    const frames = {};
    reel.frames.forEach((f, i) => { if (f) { const n = f[small ? 5 : 4]; frames[reel.from + i] = [f[0], f[1], f[2], f[3], size, n, f[6] ?? (f[0] + f[2]) / 2]; size += n; } });
    info[name] = { runs: reel.runs, frames, size };
  }
  return info;
}

export function playStory({ root, track, pin, canvas, screens, words, clock, pings: layer, again, veil, plan: packed, onDesk }) {
  const upright = matchMedia("(max-aspect-ratio: 23/20), (max-width: 620px)"); // as in home.css
  const thrifty = navigator.connection?.saveData || /2g|3g/.test(navigator.connection?.effectiveType ?? "") || navigator.connection?.downlink < 4; // Mbit a second
  const small = thrifty || Math.min(window.innerWidth, window.innerHeight) < 600 ? "-s" : "", info = unpack(packed, !!small);
  const screen = canvas.getContext("2d"), plan = createPlan(info), turns = createTurns(words), started = performance.now();
  const pointed = matchMedia("(hover: hover)").matches ? "a:hover, a:focus-visible" : "a:focus-visible";
  const pings = createPings(layer, info.phones ?? {}, { onTurn: (name, n) => turns.show(ROOMS.indexOf(name), n), wait: () => words.some((el) => el.querySelector(pointed)) });
  const follow = matchMedia("(hover: hover) and (pointer: fine)").matches ? 22 : 9; // with a mouse the page itself glides (components/site/Glide.jsx); under a finger it does not
  let ctx = screen, spare = null, seen = false, gone = false, raf = 0, lit = 0, W = 0, H = 0, ratio = 1, at = -1, last = 0, act = 0, actor = -1, sun = 0, lampOut = 0, said = 0, pan = null, rung = 0, desk = false;

  /* ---------- pictures ---------- */
  const plates = {}, reels = {}, begun = performance.now();
  let got = 0; // bytes of him so far, to know how fast they come
  function plate(name) {
    if (plates[name]) return plates[name].picture;
    const p = (plates[name] = { picture: null });
    fetch(`${STORY}/${name}${small}.webp`, { priority: "high" }).then((r) => r.blob()).then(createImageBitmap).then((b) => { p.picture = b; wake(); }).catch(() => { p.lost = true; wake(); });
    return null;
  }
  /* a room's frames travel as one file, and are usable as they arrive */
  function reel(name) {
    if (reels[name]) return reels[name];
    const { frames, size } = info[name], r = (reels[name] = { frames, bytes: new Uint8Array(size), have: 0, ready: new Map(), busy: new Set() });
    r.done = fetch(`${STORY}/${name}${small}.bin`, { priority: "low" }).then(async (file) => {
      if (!file.ok) throw new Error(file.status);
      for (const body = file.body.getReader(); !gone;) { const { done, value } = await body.read(); if (done) break; r.bytes.set(value, r.have); r.have += value.length; got += value.length; wake(); }
    }).catch(() => {}).then(() => { r.over = true; });
    return r;
  }
  function frame(name, i) {
    const r = reel(name), f = r.frames[i];
    if (!f) return null;
    if (r.ready.has(i)) { const b = r.ready.get(i); r.ready.delete(i); r.ready.set(i, b); return b; } // the newest used is last
    if (r.busy.has(i) || r.busy.size > 7 || f[4] + f[5] > r.have) return null;
    r.busy.add(i);
    createImageBitmap(new Blob([r.bytes.subarray(f[4], f[4] + f[5])], { type: "image/webp" })).then((b) => {
      r.busy.delete(i);
      if (gone) return b.close();
      r.ready.set(i, b);
      const keep = small ? 40 : 54;
      for (const [k, old] of r.ready) { if (r.ready.size <= keep) break; old.close(); r.ready.delete(k); }
      wake();
    }, () => r.busy.delete(i));
    return null;
  }
  async function queue() { // in the order he lives them
    for (const name of ["wake", "ring", "dawn", "work", "cafe", "dinner", "sleep", "dark"]) { if (gone) return; await reel(name).done; }
  }

  /* ---------- drawing ---------- */
  const box = { x: 0, y: 0, w: 0, h: 0 };
  const top = (floor) => Math.round((box.y + floor * box.h) * ratio); // whole pixels, so floors meet without a line between them
  function lay(name, floor, alpha = 1) {
    const picture = plate(name);
    if (!picture || alpha <= 0) return;
    const y = top(floor), end = top(floor + 1);
    if (y > canvas.height || end < 0) return;
    ctx.globalAlpha = alpha; ctx.drawImage(picture, box.x * ratio, y, box.w * ratio, end - y); ctx.globalAlpha = 1;
  }
  const held = {};
  function put(name, i, floor, alpha = 1) {
    if (!info[name].frames[i]) return false; // he is out of this room by then
    if (!plates[name]?.picture && !(name === "ring" && plates.wake?.picture)) return false; // never him without his room
    let k = i, picture = frame(name, i);
    if (!picture && held[name] !== undefined) { k = held[name]; picture = reels[name].ready.get(k); } // keep the last one until it comes
    if (!picture) return false;
    if (alpha === 1) held[name] = k;
    seen = true;
    const [x0, y0, x1, y1] = info[name].frames[k], y = top(floor), sx = (box.w * ratio) / info.width, sy = (top(floor + 1) - y) / info.height;
    ctx.globalAlpha = alpha; ctx.drawImage(picture, box.x * ratio + x0 * sx, y + y0 * sy, (x1 - x0) * sx, (y1 - y0) * sy); ctx.globalAlpha = 1;
    return k === i;
  }
  /* The same room in another light, him included. It is drawn apart and then faded in as one picture: room and cut-out fading one by one would let the empty bed through. */
  const ready = (name, i) => !!plate(name) && (held[name] !== undefined || !!frame(name, i));
  function melt(floor, alpha, draw) {
    if (alpha <= 0) return;
    if (alpha >= 1) return draw();
    spare ||= document.createElement("canvas").getContext("2d");
    if (spare.canvas.width !== canvas.width || spare.canvas.height !== canvas.height) { spare.canvas.width = canvas.width; spare.canvas.height = canvas.height; }
    const x = Math.max(0, Math.floor(box.x * ratio)), y = Math.max(0, top(floor)), w = Math.min(canvas.width, Math.ceil((box.x + box.w) * ratio)) - x, h = Math.min(canvas.height, top(floor + 1)) - y;
    if (w <= 0 || h <= 0) return;
    spare.clearRect(x, y, w, h); ctx = spare; draw(); ctx = screen;
    ctx.globalAlpha = alpha; ctx.drawImage(spare.canvas, x, y, w, h, x, y, w, h); ctx.globalAlpha = 1;
  }
  const dawn = () => { const i = info.wake.runs.sleep[0]; if (sun < 1 && ready("dawn", i)) melt(0, 1 - ease(sun), () => { lay("dawn", 0); put("dawn", i, 0); }); };
  /* a slow loop, one frame melting into the next */
  function drift(name, room, run, seconds, now, floor, alpha = 1) {
    const [first, n] = info[room].runs[run], t = ((now / 1000 / seconds) % 1) * n, i = Math.floor(t);
    put(name, first + i, floor, alpha);
    put(name, first + ((i + 1) % n), floor, (t - i) * alpha);
  }
  /* Once in a while he lifts the cup, or takes a bite: a run played there and back. */
  const DOES = { cafe: ["idle", 5, "sip", 1.1, 1.1, 3.4], dinner: ["chew", 3.4, "bite", 0.75, 0.35, 2.2] };
  let since = 0;
  function live(room, now, dt) {
    const name = ROOMS[room];
    if (name === "wake") {
      const loop = info.wake.runs.sleep;
      if (sun < 1) { put("wake", loop[0], room); dawn(); }
      else drift("wake", "wake", "sleep", 4.6, now, room);
      const beat = now - rung - 500; // the alarm: rings, rests, rings
      if (sun >= 1 && rung && beat > 0 && beat % 2600 < 1300) put("ring", Math.floor(beat / 45) % 2, room);
    } else if (name === "work") {
      const [first, n] = info.work.runs.typing; put("work", first + (Math.floor(now / 85) % n), room);
    } else if (name === "sleep") {
      const [first, n] = info.sleep.runs.lie; if (ready("dark", info.sleep.runs.sleep[0])) lampOut = Math.min(1, lampOut + dt / 1.1);
      if (lampOut < 1) put("sleep", info.sleep.runs.sleep[0], room) || put("sleep", first + n - 1, room);
      melt(room, ease(lampOut), () => { lay("dark", room); drift("dark", "sleep", "sleep", 5.4, now, room); });
    } else {
      const [idle, slow, run, up, hold, wait] = DOES[name], [first, n] = info[name].runs[run];
      if (actor !== room) { actor = room; act = 0; since = now; }
      const t = ((now - since) / 1000) % (wait + up * 2 + hold), k = t < wait ? 0 : t < wait + up ? (t - wait) / up : t < wait + up + hold ? 1 : 1 - (t - wait - up - hold) / up;
      act = k;
      if (k <= 0) drift(name, name, idle, slow, now, room); else put(name, first + Math.round(ease(k) * (n - 1)), room);
    }
  }
  function glass(floor, faded) { // the live pages behind his screens
    const ys = Object.keys(screens).flatMap((key) => info.screens[key].filter((_, k) => k % 2)).map((v) => box.y + (1 + v) * box.h), near = Math.min(...ys) < H + 40 && Math.max(...ys) > -40;
    if (floor > 0.02 && !desk) { desk = true; onDesk(); }
    for (const [key, el] of Object.entries(screens)) {
      const bare = upright.matches && Math.round(floor) > 1 ? 1 - faded : 1; // gone with the room around them, see clear()
      el.style.visibility = near && bare > 0 ? "visible" : "hidden"; el.style.opacity = bare;
      if (el.contentWindow) el.contentWindow.parked = !near;
      if (near) el.style.transform = onto(...SCREENS[key], info.screens[key].map((v, k) => (k % 2 ? box.y + box.h + v * box.h : box.x + v * box.w)));
    }
  }

  /* ---------- where the house stands ---------- */
  const foot = () => Math.min(34, H * 0.035); // on a phone, how much of the next floor shows below
  function stand(now_, dt) {
    const tall = upright.matches, aspect = info.width / info.height;
    box.h = tall ? Math.min(H * 0.54, (W * 2.15) / aspect, (H - said - foot()) / 1.07) : Math.min(H * 0.8, (W * (W < 900 ? 0.6 : 0.68)) / aspect);
    box.w = box.h * aspect;
    const middle = tall ? H - box.h / 2 - foot() : H / 2 + 26;
    box.y = middle - box.h / 2 - now_.floor * box.h;
    if (tall && box.w > W) { // keep him in view
      const [room, i] = [...now_.shown].reverse().find(([r, k]) => info[ROOMS[r]].frames[k]) ?? now_.shown[0] ?? [now_.rest, info[ROOMS[now_.rest]].runs[{ wake: "sleep", work: "typing", cafe: "idle", dinner: "chew", sleep: "sleep" }[ROOMS[now_.rest]]][0]];
      const f = info[ROOMS[room]].frames[i] ?? info.dark.frames[i] ?? { 6: info.width / 2 }, goal = Math.min(0, Math.max(W - box.w, W / 2 - (f[6] / info.width) * box.w));
      pan = pan === null ? goal : pan + (goal - pan) * (1 - Math.exp(-dt * 5));
      box.x = pan;
    } else box.x = tall ? (W - box.w) / 2 : (W - box.w) * 0.94;
  }
  let painted = "";
  function heavens(floor) {
    const i = Math.min(SKY.length - 2, Math.floor(floor)), t = floor - i;
    const c = [0, 1].map((k) => [0, 1, 2].map((q) => { const day = lerp(SKY[i][k][q], SKY[i + 1][k][q], t); return Math.round(floor < 0.5 ? lerp(DAWN[k][q], day, ease(sun)) : day); }));
    const look = `linear-gradient(rgb(${c[0]}), rgb(${c[1]}))`;
    if (look !== painted) pin.style.background = painted = look;
    const tone = floor > 2.5 || (floor < 0.4 && sun < 0.45) ? "night" : "day";
    if (root.dataset.tone !== tone) root.dataset.tone = tone;
  }
  function roof() { // and the ground the house stands on
    const t = box.h * 0.0609, y = box.y - t, g = box.y + ROOMS.length * box.h;
    if (y + t > 0) { const s = ctx.createLinearGradient(box.x * ratio, 0, (box.x + box.w) * ratio, 0); s.addColorStop(0, info.roof[0]); s.addColorStop(1, info.roof[1]); ctx.fillStyle = s; ctx.globalAlpha = 0.35 + 0.65 * ease(sun); ctx.fillRect(box.x * ratio, y * ratio, box.w * ratio, top(0) - y * ratio); ctx.globalAlpha = 1; }
    if (g < H) { ctx.fillStyle = "#060b14"; ctx.fillRect(0, (g - 1) * ratio, W * ratio, (H - g + 2) * ratio); }
  }

  /* On a phone the words stand where the floor above is, so it fades while there is something to read. */
  function clear(floor, amount) {
    if (!upright.matches || amount <= 0) return;
    const edge = box.y + (Math.round(floor) - 0.0609) * box.h - 1, // up to the slab over his head
      g = ctx.createLinearGradient(0, Math.max(0, edge - 46) * ratio, 0, edge * ratio);
    g.addColorStop(0, `rgba(0,0,0,${amount})`); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalCompositeOperation = "destination-out"; ctx.fillStyle = g; ctx.fillRect(0, 0, canvas.width, edge * ratio); ctx.globalCompositeOperation = "source-over";
  }

  /* ---------- every tick ---------- */
  const PACE = 60, TOP = 100; // pictures a second: when he goes by himself (one for every picture the display shows), and at most, however hard the push
  /* Every place the page comes to rest: his rooms, then the screens below the house. */
  const screensBelow = [...document.querySelectorAll("[data-screen]")];
  let known = null, when = 0;
  function places() {
    if (known && performance.now() - when < 250) return known;
    const high = window.innerHeight, y = track.getBoundingClientRect().top + window.scrollY, end = document.documentElement.scrollHeight - high, all = ROOMS.map((_, i) => Math.round(y + (plan.restAt(i) * high) / 100)), tall = [];
    screensBelow.forEach((el, i) => {
      const r = el.getBoundingClientRect(), from = Math.round(r.top + window.scrollY), to = i === screensBelow.length - 1 ? end : Math.round(from + r.height - high);
      const last = i === screensBelow.length - 1;
      if (to - from > (last ? 40 : 12)) { all.push(from, to); tall.push([from, to]); } else all.push(last ? end : Math.min(from, end));
    });
    when = performance.now();
    return (known = { all, tall });
  }
  const carry = createCarry({
    stops: () => places().all,
    loose: (y) => places().tall.some(([from, to]) => y > from && y < to),
    pace: (from, to) => (Math.max(from, to) > places().all[ROOMS.length - 1] + 2 ? Math.abs(to - from) / 0.95 : (PACE * PER_FRAME * window.innerHeight) / 100), // below the house it is only a page turning
    may: () => sun === 1,
    busy: () => Math.abs(scrolled() - at) > 3 && scrolled() < plan.length,
  });
  /* Are the pictures for this moment here? Asking also sends for them. */
  const drawn = (v) => plan.locate(v).shown.every(([room, i]) => !info[ROOMS[room]].frames[i] || !!frame(ROOMS[room], i));
  const coming = () => { const r = plan.locate(at).shown.map(([room]) => reels[ROOMS[room]]).find(Boolean); return !!r && !r.over && r.have < r.bytes.length; };
  const ahead = (from, way, n) => { for (let k = 1; k < n; k++) for (const [room, i] of plan.locate(from + way * k * PER_FRAME).shown) frame(ROOMS[room], i); };
  let waited = 0, stalled = 0;
  /* He sets off for the next room once the rest of the way there will arrive
     before he needs it, so he does not freeze halfway on a slow line. The way is
     all that is left of this room and about half of the next. */
  const room = (name) => !!plates[name]?.picture || !!plates[name]?.lost, missing = (name, part) => { const r = reels[name]; return r?.over ? 0 : Math.max(0, info[name].size * part - (r?.have ?? 0)); };
  function supplied(a, b) {
    const here = missing(a, 1), there = missing(b, 0.55), rate = got / (performance.now() - begun); // bytes a millisecond
    return room(a) && room(b) && (here + there === 0 || (here < rate * 1300 && here + there < rate * 2800));
  }
  function leaves(now_, then, dt) {
    const r = now_.rest, from = r < 0 ? 0 : plan.enters(r), to = r < 0 ? 0 : plan.leaves(r), next = then > to ? r + 1 : then < from ? r - 1 : r;
    if (r < 0 || next === r || next < 0 || next >= ROOMS.length) { stalled = 0; return then; }
    const a = ROOMS[Math.min(r, next)], b = ROOMS[Math.max(r, next)];
    if (supplied(a, b) || stalled > 7) return then;
    reel(a); reel(b); stalled += dt;
    return next > r ? to : from;
  }
  const scrolled = () => Math.max(0, pin.getBoundingClientRect().top - track.getBoundingClientRect().top) / (window.innerHeight / 100);
  function tick(now) {
    raf = 0;
    if (gone) return;
    const goal = Math.min(plan.length, scrolled()), dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    if (at < 0) { at = goal; if (goal > 12) sun = 1; } // come back to the middle of the day
    const to = sun < 1 ? Math.min(goal, 1) : goal, own = !!getGlide()?.userData?.own, most = own ? 1e9 : TOP * PER_FRAME * dt, step = (to - at) * (1 - Math.exp(-dt * follow)); // he sleeps until it is light
    const far = Math.abs(to - at) > 300, would = far || Math.abs(to - at - step) < 0.03 ? to : at + Math.max(-most, Math.min(most, step)), then = far || own ? would : leaves(plan.locate(at), would, dt);
    if (far || own || drawn(then)) { at = then; waited = 0; } // he waits for his pictures rather than run ahead of them
    else if ((waited += dt) > 0.4 && !coming()) at = then;
    if (sun < 1 && plates.wake?.picture) { // it is still dark outside, then the sun comes up and the alarm goes
      if (held.dawn !== undefined) { lit ||= now; if (now - lit > 600) sun = Math.min(1, sun + dt / (goal > 2 ? 0.5 : 2.4)); } else if (plates.dawn.lost || now - started > 4000) sun = 1;
      if (sun === 1) rung = now;
    }
    const here = plan.locate(at, upright.matches ? 0.04 : undefined); // on a phone the words stand close above him
    stand(here, dt); heavens(here.floor);
    words.forEach((el, i) => {
      const v = Math.round(here.words[i] * 100) / 100;
      if (el.dataset.v === String(v)) return;
      el.dataset.v = v; el.style.opacity = v; el.style.transform = `translateY(${((1 - v) * (here.floor > i ? -22 : 22)).toFixed(1)}px)`; el.style.visibility = v ? "visible" : "hidden";
      if (!v) turns.reset(i);
    });
    const late = String(+(here.words[ROOMS.length - 1] > 0.6)); // the day is over: he can have it again
    if (again.dataset.on !== late) again.dataset.on = late;
    const h = here.hour % 24, minutes = Math.round(h * 60) % 1440, time = `${((Math.floor(minutes / 60) + 11) % 12) + 1}:${String(minutes % 60).padStart(2, "0")} ${minutes < 720 ? "am" : "pm"}`;
    if (clock.textContent !== time) clock.textContent = time;
    const plain = upright.matches ? Math.min(1, Math.max(1 - here.floor * 6, 1.8 * Math.max(...here.words))).toFixed(2) : "1"; // on a phone the rooms pass behind it
    if (clock.style.opacity !== plain) clock.style.opacity = plain;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    roof();
    ROOMS.forEach((name, i) => { if (Math.abs(i - here.floor) < 1.7) lay(name, i); });
    if (here.rest < 0 && act > 0 && here.shown[0][0] === actor) { // he puts down what he was holding first
      const name = ROOMS[actor], [first, n] = info[name].runs[DOES[name][2]];
      act = Math.max(0, act - dt * 4); put(name, first + Math.round(ease(act) * (n - 1)), actor);
    } else if (here.rest < 0) {
      act = 0; actor = -1;
      const still = here.shown.length > 1 ? null : here.floor < 0.1 && sun < 1 ? "wake" : here.floor > 3.9 && lampOut > 0 ? "sleep" : null; // he stays in bed until the light has changed
      if (still) put(still, info[still].runs.sleep[0], here.shown[0][0]); else for (const [room, i] of here.shown) put(ROOMS[room], i, room);
      if (here.shown[0][0] === 0) dawn();
      if (lampOut > 0) { // and the lamp comes back on
        lampOut = Math.max(0, lampOut - dt * 4);
        if (here.shown[here.shown.length - 1][0] === 4) melt(4, ease(lampOut), () => { lay("dark", 4); put("dark", info.sleep.runs.sleep[0], 4); });
      }
      ahead(at, goal >= at ? 1 : -1, 18);
    } else {
      live(here.rest, now, dt);
      ahead(plan.leaves(here.rest), 1, 14); // so that he can set off at once
    }
    const faded = Math.min(1, 1.8 * Math.max(...here.words));
    if (here.floor > 0.5) clear(here.floor, faded);
    glass(here.floor, faded);
    pings.tick(canvas.dataset.on === "1" && here.rest >= 0 && plates[ROOMS[here.rest]]?.picture && (here.rest > 0 || sun > 0.4) ? ROOMS[here.rest] : null, now, { x: box.x, y: box.y + Math.max(0, here.rest) * box.h, w: box.w, h: box.h }, W);
    if (canvas.dataset.on !== "1" && plates.wake?.picture && ((seen && (sun > 0 || held.dawn !== undefined)) || now - started > 7000)) canvas.dataset.on = "1"; // never the bed without him
    if (near()) wake();
  }
  const near = () => { const r = pin.getBoundingClientRect(); return !document.hidden && r.bottom > 0 && r.top < window.innerHeight; };
  function wake() { if (!raf && !gone) raf = requestAnimationFrame(tick); }

  function measure() {
    W = pin.clientWidth; H = pin.clientHeight; pan = null;
    said = Math.max(...words.map((el) => el.firstElementChild.offsetTop + el.firstElementChild.offsetHeight)) + 14;
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * ratio); canvas.height = Math.round(H * ratio);
    ctx.imageSmoothingQuality = "high";
    wake();
  }
  /* From his bed at night to the same bed before sunrise, behind a dark screen. */
  let dark = 0;
  function restart() {
    if (dark) return;
    veil.dataset.on = "1";
    dark = setTimeout(() => {
      const y = track.getBoundingClientRect().top + window.scrollY, glide = getGlide();
      if (glide) glide.scrollTo(y, { immediate: true, force: true }); else window.scrollTo({ top: y, behavior: "instant" });
      at = 0; sun = lit = rung = lampOut = act = 0; actor = -1; pan = null;
      pin.focus({ preventScroll: true });
      wake();
      dark = setTimeout(() => { veil.dataset.on = "0"; dark = 0; }, 160);
    }, 620);
  }
  again.addEventListener("click", restart);
  const sized = new ResizeObserver(measure);
  sized.observe(pin);
  document.fonts?.ready.then(() => { if (!gone) measure(); });
  for (const name of ["wake", "dawn", "work", "cafe", "dinner", "sleep", "dark"]) plate(name); // all the rooms first: together they weigh less than a second of him moving
  queue();
  window.addEventListener("scroll", wake, { passive: true });
  document.addEventListener("visibilitychange", wake);
  return {
    restAt: plan.restAt,
    stop() {
      gone = true;
      cancelAnimationFrame(raf);
      clearTimeout(dark); veil.dataset.on = "0"; again.removeEventListener("click", restart);
      sized.disconnect(); pings.stop(); turns.stop(); carry.stop();
      window.removeEventListener("scroll", wake);
      document.removeEventListener("visibilitychange", wake);
      for (const r of Object.values(reels)) r.ready.forEach((b) => b.close());
      for (const p of Object.values(plates)) p.picture?.close();
    },
  };
}
