/* His phone in each room, and what the agents write to it while he sleeps,
   works, has a coffee or eats. Every line is something the agents in
   content/work do. Three kinds: a note, a task that gets done while it is on
   screen, and the line of code behind a rule. */
const AGENTS = {
  calls: ["Call tagger", "#1f9d63", "M8 5.2c.5 0 .9.3 1 .8l.6 2.3c.1.4 0 .8-.3 1L8 10.5a9.6 9.6 0 0 0 5.5 5.5l1.2-1.3c.3-.3.6-.4 1-.3l2.3.6c.5.1.8.5.8 1v2.2c0 .6-.5 1-1 1C10.8 19.2 4.8 13.2 4.8 6.2c0-.5.4-1 1-1z"],
  leads: ["Lead scorer", "#2f6fdb", "M12 4.5l2.3 4.7 5.2.7-3.8 3.6.9 5.2-4.6-2.5-4.6 2.5.9-5.2-3.8-3.6 5.2-.7z"],
  bills: ["Invoice run", "#c2691c", "M7 4.5h10v15l-2.5-1.6L12 19.5l-2.5-1.6L7 19.5zM9.5 8.5h5M9.5 12h5"],
  files: ["Document reader", "#7a56c9", "M7 4.5h6.5L17 8v11.5H7zM9.5 11h5M9.5 14.5h5"],
  score: ["Call scorer", "#0f7f86", "M5 12.5l4.5 4.5L19 7.5"],
  texts: ["Welcome texts", "#b04a78", "M5 6h14v9.5h-7.5L8 19v-3.5H5zM8.5 9.5h7M8.5 12.2h4.5"],
};
/* [agent, kind, text, what it says once done | the code]. Two for each thing
   the words beside him say (Story.jsx), in the same order. */
const SAYS = {
  wake: [
    ["calls", "note", "Call transcribed. Outcome: voicemail."],
    ["calls", "note", "They want a callback. Filed on the right lead."],
    ["files", "task", "Reading a new résumé", "Résumé read. A recruiter decides."],
    ["files", "code", "A shaky guess is dropped.", "confidence >= FLOOR"],
    ["leads", "note", "First model timed out. The next one answered."],
    ["leads", "code", "The AI can only raise a score.", "final = max(rubric, ai)"],
  ],
  work: [
    ["leads", "task", "Scoring a new lead", "Scored. Application email is next."],
    ["leads", "code", "The rubric is saved first.", "final = max(rubric, ai)"],
    ["files", "task", "Reading a certificate", "Read. A recruiter checks it first."],
    ["files", "note", "Upload back in 3.5 seconds."],
    ["calls", "note", "Call tagged, and graded for QA."],
    ["calls", "note", "They asked for a callback. Tagged."],
  ],
  cafe: [
    ["bills", "task", "Finding today’s projects", "Billed, and the invoices emailed."],
    ["bills", "code", "A failed step says so.", 'status = "Error"'],
    ["texts", "task", "Texting a new lead", "Welcome text sent."],
    ["texts", "note", "Right brand, right welcome."],
    ["calls", "note", "Voicemail. Tagged and moved on."],
    ["calls", "note", "No matching lead. Logged, not lost."],
  ],
  dinner: [
    ["files", "task", "Reading a certificate", "Read. A recruiter checks it first."],
    ["files", "code", "A shaky guess never overwrites good data.", "confidence >= FLOOR"],
    ["leads", "note", "New lead scored, free text included."],
    ["leads", "note", "The AI took too long. The rubric score stands."],
    ["calls", "note", "Wrong number. Tagged and moved on."],
    ["calls", "note", "Summary added to the lead’s row."],
  ],
  sleep: [
    ["score", "task", "Scoring a sales call", "Scored, with quotes to back it."],
    ["score", "code", "No matching quote, no credit.", "quoteSupported(quote)"],
    ["calls", "note", "It’s daytime in the US. Calls keep coming in."],
    ["calls", "note", "Call transcribed, tagged and filed."],
    ["files", "note", "One PDF was unreadable. Nothing written."],
    ["files", "task", "Reading a new résumé", "Résumé read. A recruiter decides."],
  ],
};
const EACH = 2;
/* where they gather: left edge and bottom edge, as parts of the room; and the bottom edge in a small room, clear of his head */
const PLACE = { wake: [0.07, 0.618, 0.58], work: [0.096, 0.54, 0.47], cafe: [0.505, 0.562, 0.43], dinner: [0.557, 0.55, 0.41], sleep: [0.07, 0.618, 0.58] };
const EVERY = 3800, FLIGHT = 1050; // ms from one message to the next, and for one to leave the phone
const clamp = (x) => Math.max(0, Math.min(1, x)), ease = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t;

const make = (tag, name, parent) => { const el = document.createElement(tag); el.className = name; parent?.append(el); return el; };
function icon([, color, path]) {
  const el = make("span", "p-icon");
  el.style.background = color;
  el.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
  return el;
}

/* layer: an empty element over the house. phones: { room: the glass's four corners }, as the packer wrote them.
   onTurn(room, n): the messages have come to the nth thing. wait(): someone is about to click, leave it all where it is. */
export function createPings(layer, phones, { onTurn, wait } = {}) {
  const stack = make("div", "p-stack", layer), buzz = make("div", "p-buzz", layer);
  buzz.innerHTML = '<b></b><i></i><svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"><path d="M22 32q-9 18 0 36M8 24q-14 26 0 52"/><path d="M78 32q9 18 0 36M92 24q14 26 0 52"/></svg>';
  const [halo, glass, waves] = buzz.children;
  let room = null, next = 0, due = 0, cards = [], most = 3, timers = [], fresh = null, left = 0;

  function clear() {
    timers.forEach(clearTimeout); timers = []; cards = []; stack.replaceChildren(); fresh = null; room = null;
  }
  function ping() {
    glass.animate([{ opacity: 0 }, { opacity: 0.95, offset: 0.1 }, { opacity: 0.5, offset: 0.5 }, { opacity: 0 }], { duration: 1500, easing: "ease-out" });
    halo.animate([{ opacity: 0, transform: "scale(.7)" }, { opacity: 0.8, transform: "scale(1.1)", offset: 0.2 }, { opacity: 0, transform: "scale(1.2)" }], { duration: 1500, easing: "ease-out" });
    waves.animate([{ opacity: 0, transform: "scale(.72)" }, { opacity: 1, transform: "scale(1)", offset: 0.22 }, { opacity: 1, transform: "scale(.94)", offset: 0.4 }, { opacity: 1, transform: "scale(1.04)", offset: 0.58 }, { opacity: 0, transform: "scale(1.12)" }], { duration: 900, easing: "ease-out" });
  }
  function add([who, kind, text, more], now) {
    const agent = AGENTS[who], el = make("div", `p-card p-${kind}`, stack);
    el.append(icon(agent));
    make("span", "p-tip", el).innerHTML = '<svg viewBox="0 0 30 12"><path d="M0 0C7 0 9 3.4 12.2 8.6c1.4 2.3 4.2 2.3 5.6 0C21 3.4 23 0 30 0z"/></svg>';
    const body = make("div", "p-body", el), head = make("p", "p-head", body);
    head.textContent = agent[0]; make("span", "p-now", head).textContent = "now";
    const line = make("p", "p-text", body); line.textContent = text;
    if (kind === "task") {
      const state = make("span", "p-state", el); state.innerHTML = '<svg viewBox="0 0 20 20" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="7.5"/><path d="M6.6 10.3l2.4 2.4 4.6-5"/></svg>';
      timers.push(setTimeout(() => { el.classList.add("is-done"); line.textContent = more; settle(); }, 1900));
    }
    if (kind === "code") { const code = make("code", "p-line", body); code.textContent = more; }
    cards.at(-1)?.classList.remove("is-new"); cards.push(el); el.classList.add("is-out", "is-new"); fresh = el; left = now;
    settle();
    ping();
  }
  /* the newest lies at the bottom, nearest the phone, and the others move up */
  function settle() {
    let up = 0;
    for (let i = cards.length - 1; i >= 0; i--) {
      const el = cards[i];
      if (!el.matches(".is-out")) { el.style.transform = `translateY(${-up}px)`; el.style.opacity = cards.length - i > most ? 0 : ""; }
      up += el.offsetHeight + 8;
    }
    while (cards.length > most + 1) cards.shift().remove();
  }
  /* It leaves as a strip as wide as the phone's glass, lifts off and opens out
     into its place above, and points back at the phone. l, r, t, b: the glass;
     x, y: where the stack stands; wide: how wide a card is. */
  function fly(now, l, r, t, b, x, y, wide) {
    if (!fresh) return;
    const k = clamp((now - left) / FLIGHT), px = (l + r) / 2, tip = `${Math.max(34, Math.min(wide - 34, px - x)).toFixed(1)}px`;
    if (fresh.tip !== tip) fresh.style.setProperty("--tip", (fresh.tip = tip));
    if (k === 1) { if (fresh.matches(".is-out")) { fresh.style.transform = "translateY(0px)"; fresh.classList.remove("is-out"); } return; }
    const size = lerp((r - l) / wide, 1, ease((k - 0.1) / 0.72)) * (1 + 0.035 * Math.sin(Math.PI * clamp((k - 0.62) / 0.38)));
    const cx = lerp(px, x + wide / 2, ease((k - 0.12) / 0.7)), cy = lerp(lerp(t, b, 0.45), y, 1 - (1 - k) ** 2.6);
    fresh.style.transform = `translate(${(cx - x - (size * wide) / 2).toFixed(2)}px, ${(cy - y).toFixed(2)}px) scale(${size.toFixed(4)})`;
  }

  return {
    /* name: the room he rests in, or null on the way; box: where its picture is on the page */
    tick(name, now, box, width) {
      if (name !== room) {
        if (room && layer.dataset.on === "1") { layer.dataset.on = "0"; due = now + 260; } // let them fade first
        if (now < due && room) return;
        clear(); room = name; next = 0; due = now + 700;
        if (name) layer.dataset.room = name;
      }
      if (!name) return;
      const q = phones[name];
      if (!q) return;
      const xs = [0, 2, 4, 6].map((k) => box.x + q[k] * box.w), ys = [1, 3, 5, 7].map((k) => box.y + q[k] * box.h);
      const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys), [px, py, low] = PLACE[name], narrow = width < 620 || box.h < 340;
      const wide = Math.round(narrow ? 226 : Math.max(206, Math.min(330, box.w * 0.272))), x = Math.max(10, Math.min(width - wide - 10, box.x + px * box.w)), size = Math.max(12.5, Math.min(16.5, box.w * 0.0144)), y = Math.min(t - 17, box.y + (narrow ? low : py) * box.h);
      const look = `${wide} ${x.toFixed(1)} ${y.toFixed(1)} ${l.toFixed(1)} ${t.toFixed(1)}`;
      if (look !== layer.look) { // only when the page moved
        layer.look = look; layer.dataset.narrow = narrow; most = Math.max(1, Math.min(3, Math.floor((y - box.y) / (size * 5.2)))); // as many as there is wall for
        stack.style.width = `${wide}px`; stack.style.fontSize = `${size.toFixed(2)}px`; stack.style.transform = `translate(${x}px, ${y}px)`;
        buzz.style.transform = `translate(${l}px, ${t}px)`; buzz.style.width = `${r - l}px`; buzz.style.height = `${b - t}px`;
      }
      layer.dataset.on = "1";
      if (now >= due && wait?.()) due = now + 500;
      if (now >= due) { const n = next++ % SAYS[name].length; onTurn?.(name, Math.floor(n / EACH)); add(SAYS[name][n], now); due = now + EVERY; }
      fly(now, l, r, t, b, x, y, wide);
    },
    stop() { clear(); layer.replaceChildren(); },
  };
}
