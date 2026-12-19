"use client";
import { useEffect } from "react";
import { PENDING_SECTION_KEY, smoothScrollToId, useReveal } from "@/lib/motion";

/* Homepage-only behaviour: smooth in-page anchor routing that clears the
   sticky nav, and scroll reveals. Wheel scrolling stays native: it runs off
   the main thread, so the 3D scene can't stall it. */
export default function HomeEffects() {
  useReveal();

  useEffect(() => {
    /* Same-page anchors ("#x" or "/#x") scroll smoothly instead of jumping. */
    const onClick = (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = e.target.closest && e.target.closest('a[href^="#"], a[href^="/#"]');
      if (!a) return;
      const id = a.getAttribute("href").split("#")[1];
      const tgt = id ? document.getElementById(id) : null;
      if (!tgt) return;
      e.preventDefault();
      smoothScrollToId(id);
      // Move focus for keyboard and screen-reader users.
      if (!tgt.hasAttribute("tabindex")) tgt.setAttribute("tabindex", "-1");
      tgt.focus({ preventScroll: true });
    };
    document.addEventListener("click", onClick);

    /* Arrived from another page via a nav section link: start at the top,
       then glide down once smooth scrolling is ready. */
    let pendingTimer = 0;
    try {
      const pending = sessionStorage.getItem(PENDING_SECTION_KEY);
      if (pending) {
        window.scrollTo(0, 0);
        // Clear the key only when the scroll fires, so a dev-mode
        // remount (which cancels this timer) still finds it.
        const go = () => {
          try {
            sessionStorage.removeItem(PENDING_SECTION_KEY);
          } catch {}
          smoothScrollToId(pending);
        };
        pendingTimer = window.setTimeout(go, 350);
      }
    } catch {}

    return () => {
      clearTimeout(pendingTimer);
      document.removeEventListener("click", onClick);
    };
  }, []);

  return null;
}
