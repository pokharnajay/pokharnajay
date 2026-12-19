/* The words beside him take turns while he rests: each room says a few things,
   one for each agent that is writing to his phone. The old words roll up and
   out, the new ones roll in after them (home.css, .s-turn). */
const AWAY = 620; // ms until the old words are gone

/* words: the rooms' blocks. In each, every .s-turns holds the same number of turns. */
export function createTurns(words) {
  const rooms = words.map((el) => ({ now: 0, sets: [...el.querySelectorAll(".s-turns")].map((box) => [...box.children]), timer: 0 }));
  const each = (room, n, say) => room.sets.forEach((turns) => { if (turns[n]) turns[n].dataset.on = say; });
  return {
    show(i, n) {
      const room = rooms[i], old = room.now;
      if (n === old) return;
      clearTimeout(room.timer);
      room.sets.flat().forEach((el) => { el.dataset.on = "0"; });
      room.now = n; each(room, old, "out"); each(room, n, "1");
      room.timer = setTimeout(() => each(room, old, "0"), AWAY);
    },
    /* out of sight: back to the first, without a show */
    reset(i) {
      const room = rooms[i];
      clearTimeout(room.timer); room.now = 0;
      room.sets.forEach((turns) => turns.forEach((el, n) => { el.dataset.on = n ? "0" : "1"; }));
    },
    stop() { rooms.forEach((_, i) => this.reset(i)); },
  };
}
