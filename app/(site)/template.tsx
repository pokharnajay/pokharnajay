"use client";
import { usePathname } from "next/navigation";

/* Re-mounts on every navigation, so each page fades in. The homepage doesn't:
   its words are there at once, and the room fades in round them. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className={usePathname() === "/" ? undefined : "page-enter"}>{children}</div>;
}
