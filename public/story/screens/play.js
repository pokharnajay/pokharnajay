/* Runs a screen. Each page defines at(seconds); it loops on its own clock,
   or holds one moment with ?t=8 (textures) or when motion is reduced. */
const clamp = (v) => Math.min(1, Math.max(0, v));
const span = (t, from, to) => clamp((t - from) / (to - from));
const ease = (v) => 1 - (1 - v) ** 3;
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
function play(length, rest, at) {
  const held = new URLSearchParams(location.search).get("t");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (held !== null || still) return at(held !== null ? +held : rest);
  const start = performance.now();
  (function frame(now) {
    if (!window.parked) at((Math.max(0, now - start) / 1000) % length); // parked: off camera
    requestAnimationFrame(frame);
  })(start);
}
