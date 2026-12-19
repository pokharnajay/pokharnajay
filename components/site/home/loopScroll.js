/* Lets a page of `days` identical stretches scroll forever. The stretches look
   the same, so moving by whole ones can't be seen: it happens while the page
   rests, or at the very edge if someone gets there in one go. */
export function loopScroll(track, pin, days) {
  let timer = 0, touching = false;
  const length = () => (track.offsetHeight - pin.offsetHeight) / days;
  const move = (count) => window.scrollTo({ top: window.scrollY + count * length(), behavior: "instant" });

  /* keep a full day free on both sides */
  const settle = () => {
    if (touching) return;
    const at = window.scrollY / length();
    if (at >= 2) move(1 - Math.floor(at));
    else if (at < 1 && window.scrollY > 10) move(1);
  };
  const onScroll = () => {
    const end = document.documentElement.scrollHeight - window.innerHeight;
    if (window.scrollY >= end - 2) move(2 - days);
    clearTimeout(timer);
    timer = setTimeout(settle, 220);
  };
  const onWheel = (e) => {
    if (e.deltaY < 0 && !e.ctrlKey && window.scrollY <= 0) move(1);
  };
  const onTouch = () => (touching = true);
  const onRelease = (e) => {
    touching = e.touches.length > 0;
    clearTimeout(timer);
    timer = setTimeout(settle, 220);
  };

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("wheel", onWheel, { passive: true });
  window.addEventListener("touchstart", onTouch, { passive: true });
  window.addEventListener("touchend", onRelease, { passive: true });
  window.addEventListener("touchcancel", onRelease, { passive: true });
  return () => {
    clearTimeout(timer);
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("wheel", onWheel);
    window.removeEventListener("touchstart", onTouch);
    window.removeEventListener("touchend", onRelease);
    window.removeEventListener("touchcancel", onRelease);
  };
}
