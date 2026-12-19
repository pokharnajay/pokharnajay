"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { prefersReducedMotion, pushed, setGlide } from "@/lib/motion";

/* The page glides after the wheel instead of stepping with it. Touch keeps the
   phone's own scrolling, and reduced motion keeps the browser's. */
export default function Glide() {
  const pathname = usePathname(), lenis = useRef(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const glide = (lenis.current = new Lenis({ autoRaf: true, lerp: 0.095, virtualScroll: pushed }));
    setGlide(glide);
    return () => {
      setGlide(null);
      glide.destroy();
      lenis.current = null;
    };
  }, []);

  /* A glide still under way must not carry on into the next page. */
  useEffect(() => lenis.current?.reset(), [pathname]);

  return null;
}
