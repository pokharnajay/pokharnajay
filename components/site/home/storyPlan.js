/* One day, five rooms, one on top of the other. He rests in each while its
   words are read, and between two rests he leaves one and settles in the next.
   A room's frames come in named runs (tools/story/story.mjs); `R` plays one
   backwards. */
export const ROOMS = ["wake", "work", "cafe", "dinner", "sleep"];
const R = (name) => ({ name, back: true }), F = (name) => ({ name });
const COMES = {
  wake: [],
  work: ["down", "walk", "turn", "sit"].map(F),
  cafe: ["down", "walk", "turn", "sit", "settle", "reach", "lift"].map(F),
  dinner: ["down", "walk", "turn", "sit", "scoot", "settle"].map(F),
  sleep: ["down", "walk", "turn", "sit", "lie"].map(F),
};
const LEAVES = {
  wake: ["snooze", "rise", "stretch", "lower", "stand", "walk", "off"].map(F),
  work: ["rise", "go", "off"].map(F),
  cafe: [R("lift"), R("reach"), R("settle"), R("sit"), F("go"), F("off")],
  dinner: [R("settle"), R("scoot"), R("sit"), F("go"), F("off")],
  sleep: [],
};
const REST = [2, 8, 8, 8, 16]; // vh of scrolling
export const PER_FRAME = 0.75;
/* How much of the way down goes evenly with the scroll. The rest follows his
   leap. Without it the house would stand dead still for nine tenths of the day. */
const DRIFT = 0.22;
const HOURS = [6.97, 10.5, 17.25, 20.67, 23.5];

/* plan: what the renderer wrote, { room: { run: [first frame, how many] } } */
export function createPlan(plan) {
  const list = (room, runs) => runs.flatMap(({ name, back }) => { const [first, n] = plan[room].runs[name], all = Array.from({ length: n }, (_, i) => first + i); return back ? all.reverse() : all; });
  const [FLIGHT, SHARED] = plan.flight; // pictures of the leap: how many in all, and how many of them both rooms count
  const comes = ROOMS.map((r) => list(r, COMES[r])), leaves = ROOMS.map((r) => list(r, LEAVES[r])), parts = [];
  let y = 0;
  ROOMS.forEach((room, i) => {
    parts.push({ rest: true, room: i, from: y, to: (y += REST[i]) });
    if (i === ROOMS.length - 1) return;
    const out = leaves[i].length, n = out + comes[i + 1].length - SHARED;
    parts.push({ room: i, from: y, to: (y += n * PER_FRAME), n, out });
  });
  const stops = ROOMS.map((_, i) => { const p = parts.find((q) => q.rest && q.room === i); return i ? (p.from + p.to) / 2 : 0; });
  const length = y, ease = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

  return {
    length,
    restAt: (room) => stops[room],
    leaves: (room) => parts.find((q) => q.rest && q.room === room).to, // where he sets off
    enters: (room) => parts.find((q) => q.rest && q.room === room).from, // and where he has settled
    /* After scrolling `at` vh: who is where. shown: [room, frame] pairs;
       floor: how far down the house the view is, `drift` of it evenly; words: how far in each is. */
    locate(at, drift = DRIFT) {
      const v = Math.min(length, Math.max(0, at)), p = parts.find((q) => v <= q.to) ?? parts[parts.length - 1];
      const words = ROOMS.map(() => 0), k = stops.filter((s) => v >= s).length - 1, even = k === ROOMS.length - 1 ? 0 : (v - stops[k]) / (stops[k + 1] - stops[k]);
      const down = (leapt) => k + even * drift + (leapt - k) * (1 - drift);
      if (p.rest) { words[p.room] = 1; return { rest: p.room, shown: [], floor: down(p.room), words, hour: HOURS[p.room] }; }
      const t = (v - p.from) / (p.to - p.from), i = Math.min(p.n - 1, Math.floor(t * p.n)), shown = [], into = i - (p.out - SHARED);
      if (i < p.out) shown.push([p.room, leaves[p.room][i]]);
      if (into >= 0) shown.push([p.room + 1, comes[p.room + 1][into]]);
      const fall = t * p.n - p.out; // 0 as he is gone from the first room
      const gone = Math.min(p.out * 0.6, p.out - FLIGHT - 2); // his words stay until he is up and off
      words[p.room] = 1 - ease((t * p.n - gone) / (p.out * 0.3) + 1);
      words[p.room + 1] = ease((fall - 4) / 14);
      return { rest: -1, shown, floor: down(p.room + ease((fall + FLIGHT - 2) / (FLIGHT + 10))), words, hour: HOURS[p.room] + (HOURS[p.room + 1] - HOURS[p.room]) * t };
    },
  };
}
