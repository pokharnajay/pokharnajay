import { getGlide, setHold } from "@/lib/motion";

/* One push, one scene. A push of the wheel or a swipe sets him off; once it
   runs out the page carries on by itself to the next stop, at his own pace, so
   he never freezes halfway. What is left of that push ends at the stop, and the
   next push takes him on. Pushing again hurries him, or, when he has all but arrived, sends him
   on to the next one after that; pushing back turns him round. The arrow keys and the space bar count as pushes too. The screens
   below the house are stops like his rooms. One that is taller than the window
   has two, its top and its end, and between those the page scrolls as any page.
   The scrollbar and links are left alone.

   stops(): where the stops are, in page px. loose(y): y is inside such a tall
   screen. pace(from, to): px a second. busy(): he is still on his way to where
   the page already is. may(): whether he can set off yet. */
export function createCarry({ stops, loose, pace, busy, may }) {
  const START = 18; // px off a stop before it counts as leaving
  let way = 0, mine = false, touching = false, lifted = 0, y = -1, last = 0, speed = 0;
  let seen = 0, dir = 0, felt = [], size = 0, peak = 0, rose = 0, spent = false, arrived = 0; // the push under way
  let target = 0, whole = 1, queued = 0, asked = 0; // where he is being carried, how far that was, and a push that came before he was there

  const ahead = (from, to) => { const all = stops(); return to > 0 ? all.find((s) => s > from + 1) : all.filter((s) => s < from - 1).pop(); };

  /* Sees each wheel event before the glide does. */
  function hold(data) {
    const { event } = data, d = data.deltaY, glide = getGlide();
    if (event.type !== "wheel" || event.ctrlKey || !d || !glide || Math.abs(data.deltaX) > Math.abs(d)) return;
    const now = event.timeStamp, big = Math.abs(d), to = Math.sign(d), stop = () => { event.preventDefault(); return false; };
    if (mine && to !== way && big < 4) return stop(); // a finger lifting, not a change of mind
    /* How hard it is being pushed: what came in over the last moment,
       since a browser hands over two events at once as often as one. A push
       running out only ever gets weaker, so a stronger one is a new push; so is
       a wheel that is simply still being turned. */
    if (to !== dir) felt = [];
    felt = [...felt.filter(([t]) => now - t < 160), [now, big]];
    const force = felt.reduce((sum, [, v]) => sum + v, 0);
    size *= Math.exp((seen - now) / 260);
    const again = now - seen > 180 || force > size * 1.5 + 30 || (spent && now - arrived > 900 && force > peak * 0.6);
    const early = again && to === dir && ((mine && to === way && Math.abs(target - glide.animatedScroll) < whole * 0.2) || (spent && busy()));
    const fresh = to !== dir || (again && !early); // one scene at a time
    if (early) { queued = to; asked = now; peak = force; rose = now; } else if (fresh) queued = 0;
    if (early) size = force;
    size = fresh ? force : Math.max(force, size);
    if (fresh || force > peak * 1.08) { peak = force; rose = now; }
    if (fresh) spent = false;
    seen = now; dir = to;
    if (spent || (mine && !fresh)) return stop();
    const from = mine ? glide.animatedScroll : glide.targetScroll, next = ahead(from, to);
    mine = false;
    if (next === undefined) { way = 0; return; }
    way = to;
    if (big >= Math.abs(next - from)) { data.deltaY = next - from; spent = true; arrived = now; }
  }

  /* Sets off at the speed it has, finds his pace, and slows into the stop. */
  function go(glide, to) {
    const far = Math.abs(to - y), v = pace(y, to) * (way < 0 ? 1.6 : 1), start = Math.min(2, Math.max(0.35, Math.abs(speed) / v)), IN = 0.14, OUT = 0.2;
    const c = 1 / ((IN * (start + 1)) / 2 + (1 - IN - OUT) + OUT / 2), a = (IN * (start + 1)) / 2;
    const easing = (t) => c * (t < IN ? start * t + ((1 - start) * t * t) / (2 * IN) : t < 1 - OUT ? a + t - IN : a + 1 - OUT - IN + OUT / 2 - (1 - t) ** 2 / (2 * OUT));
    mine = true; target = to; whole = Math.max(1, far, Math.abs(to - (ahead(to, -way) ?? to)));
    glide.scrollTo(to, { duration: Math.max(0.45, (c * far) / v), easing, onComplete: () => { if (!mine) return; mine = false; way = 0; spent = true; arrived = performance.now(); } });
  }

  const touch = (e) => { touching = e.touches.length > 0; if (touching) mine = false; else lifted = performance.now(); };
  const keys = { ArrowDown: 1, PageDown: 1, " ": 1, ArrowUp: -1, PageUp: -1 };
  const key = (e) => {
    const to = keys[e.key];
    if (!to || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.("input, textarea, select, button, [contenteditable]")) return;
    way = e.key === " " && e.shiftKey ? -1 : to; mine = false; spent = false; rose = performance.now();
  };
  const sized = () => { mine = false; };

  function tick(now) {
    const glide = getGlide(), at = window.scrollY, dt = (now - last) / 1000;
    if (!glide) return;
    if (y >= 0 && dt > 0 && dt < 0.2) speed += ((at - y) / dt - speed) * 0.35; else speed = 0;
    const moved = y >= 0 ? at - y : 0;
    y = at; last = now;
    if (moved) stirred = now;
    if (glide.userData?.own) { way = 0; mine = false; return; }
    if (mine) { if (!glide.animate.isRunning) mine = false; return; }
    if (touching || (lifted && now - lifted < 4000 && moved)) { if (Math.abs(moved) > 0.5) way = Math.sign(moved); } // a finger, and the run after it
    if (spent && stops().some((s) => Math.abs(s - at) < 3)) way = 0; // there
    if (queued && now - asked > 2500) queued = 0;
    if (queued && !touching && may() && !busy()) {
      const to = ahead(at + queued * 3, queued);
      way = queued; queued = 0;
      if (to !== undefined && !loose((at + to) / 2)) return go(glide, to);
      way = 0;
    }
    if (!way || touching || !may()) return;
    const to = ahead(at, way), from = ahead(at, -way);
    if (to === undefined) { way = 0; return; }
    if (from !== undefined && (Math.abs(at - from) < START || loose((from + to) / 2))) return;
    if (Math.abs(glide.targetScroll - to) < 2 && glide.animate.isRunning) return; // the push itself gets there
    if (Math.abs(to - at) < 2) { way = 0; return; }
    if (Math.abs(speed) > pace(at, to) * 1.1 || now - rose < 90 || (lifted && now - lifted < 60)) return;
    go(glide, to);
  }
  /* It watches from the first push until the page has been still for a while. */
  let raf = 0, stirred = 0;
  const watch = (now) => { raf = 0; tick(now); if (mine || touching || queued || now - stirred < 900 || (way && !may())) raf = requestAnimationFrame(watch); else y = -1; };
  const wake = () => { stirred = performance.now(); raf ||= requestAnimationFrame(watch); };
  const WAKES = ["scroll", "wheel", "touchstart", "touchend", "touchcancel", "keydown"];
  WAKES.forEach((name) => window.addEventListener(name, wake, { passive: true }));
  setHold(hold);
  window.addEventListener("touchstart", touch, { passive: true });
  window.addEventListener("touchend", touch, { passive: true });
  window.addEventListener("touchcancel", touch, { passive: true });
  window.addEventListener("keydown", key);
  window.addEventListener("resize", sized);

  return {
    stop() {
      cancelAnimationFrame(raf); setHold(null);
      WAKES.forEach((name) => window.removeEventListener(name, wake));
      window.removeEventListener("touchstart", touch);
      window.removeEventListener("touchend", touch);
      window.removeEventListener("touchcancel", touch);
      window.removeEventListener("keydown", key);
      window.removeEventListener("resize", sized);
    },
  };
}
