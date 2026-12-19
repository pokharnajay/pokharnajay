"use client";
import { useEffect, useState } from "react";

export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(REDUCED_MOTION_QUERY);
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return reduced;
}

/* Adds .is-in to [data-reveal] elements once they scroll into view; CSS does
   the fade/slide. Elements are visible by default (no-JS, reduced motion). */
export function useReveal(rootSelector = "[data-reveal]", key = "") {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll(rootSelector));
    if (!els.length) return;
    if (prefersReducedMotion() || !("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("is-in"));
      return;
    }
    document.documentElement.classList.add("reveal-ready");
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            io.unobserve(e.target);
          }
        });
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.05 }
    );
    els.forEach((el) => {
      if (el.classList.contains("is-in")) return;
      // Anything already above the fold reveals immediately.
      if (el.getBoundingClientRect().top < window.innerHeight * 0.9) el.classList.add("is-in");
      else io.observe(el);
    });
    return () => io.disconnect();
  }, [rootSelector, key]);
}

/* Where a section link should land:
   - "contact" goes to the very bottom of the page;
   - otherwise the section's [data-scroll-focus] block (or the section)
     lands just under the sticky nav, so tall screens don't leave a gap
     above it. */
const NAV_H = 68;
function sectionTarget(id) {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  if (id === "contact") return max;
  const section = document.getElementById(id);
  if (!section) return null;
  const focus = section.querySelector("[data-scroll-focus]") || section;
  const y = focus.getBoundingClientRect().top + window.scrollY - NAV_H - 40;
  return Math.max(0, Math.min(max, Math.round(y)));
}

/* The page's glide (components/site/Glide.jsx) signs in here while it runs. */
let glide = null;
export function setGlide(lenis) {
  glide = lenis;
}
export const getGlide = () => glide;

/* Whoever wants to see a push before the page follows it (home/carry.js). */
let hold = null;
export function setHold(fn) {
  hold = fn;
}
export const pushed = (data) => hold?.(data);

/* Every move the page makes by itself: far takes a little longer than near. */
export function glideTo(y) {
  if (prefersReducedMotion()) return window.scrollTo({ top: y, behavior: "instant" });
  if (!glide) return window.scrollTo({ top: y, behavior: "smooth" });
  const screens = Math.abs(y - window.scrollY) / window.innerHeight;
  glide.scrollTo(y, {
    userData: { own: true },
    duration: Math.min(2.2, 0.9 + screens * 0.16),
    easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  });
}

/* Glide to a section by id; jumps with reduced motion. */
export function smoothScrollToId(id) {
  const y = sectionTarget(id);
  if (y === null) return false;
  glideTo(y);
  history.replaceState(null, "", `#${id}`);
  /* Answer the click even when nothing had to move. */
  const target = document.getElementById(id);
  target.classList.remove("is-called");
  void target.offsetWidth;
  target.classList.add("is-called");
  return true;
}

export const PENDING_SECTION_KEY = "jp:scroll-to";
