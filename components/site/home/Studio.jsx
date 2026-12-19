"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/lib/motion";
import { site } from "@/lib/site";
import { loopScroll } from "./loopScroll";

const SHORT = {
  "ai-lead-scoring-airtable": "AI lead scoring",
  "llm-document-extraction-pipeline": "Document extraction",
  "evidence-backed-sales-call-scoring": "Sales call scoring",
  "airtable-interface-extensions-react": "Approvals dashboard",
  "make-com-airtable-automation-system": "Invoicing on Make",
  "ai-call-outcome-tagging-zapier": "Call outcome tagging",
};

const DAYS = 4; // identical days on the track; the page loops over them

/* What the line under the scene says, from each point of the day on. */
const CAPTIONS = [
  [0, "Asleep. The automations aren’t."],
  [0.06, "Waking up."],
  [0.25, "Straight to the desk."],
  [0.44, "Building."],
  [0.74, "Done for the day."],
  [0.9, "Back to bed."],
  [0.975, "Asleep. The automations aren’t."],
];

const NIGHT = [13, 27, 20], DAWN = [253, 238, 226], WHITE = [255, 255, 255];
const blend = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const ramp = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a)));

function Builds({ studies, className }) {
  return (
    <div className={className}>
      <h2 className="s-builds-title">Things I&rsquo;ve built</h2>
      <ul className="s-builds">
        {studies.map((c) => (
          <li key={c.slug}>
            <Link href={`/work/${c.slug}`}>{SHORT[c.slug] ?? c.title}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Studio({ studies }) {
  const section = useRef(null), track = useRef(null), stage = useRef(null), copy = useRef(null), clock = useRef(null), caption = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let dispose = null, gone = false, unloop = null;
    const root = section.current;

    /* The page's own light follows the scene's. Written straight to the DOM:
       this runs every frame while scrolling. */
    const onDay = (now, p) => {
      if (!clock.current) return; // leaving the page
      const sky = now.daylight < 0.4 ? "night" : "day";
      const tint = sky === "night" ? NIGHT : blend(DAWN, WHITE, ramp(now.daylight, 0.45, 1));
      root.style.setProperty("--sky", `rgb(${tint.join(" ")})`);
      if (root.dataset.sky !== sky) root.dataset.sky = sky;
      const minutes = Math.floor((now.hour * 60) / 5) * 5, h = Math.floor(minutes / 60);
      const time = `${h % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
      if (clock.current.textContent !== time) clock.current.textContent = time;
      const line = CAPTIONS.findLast(([from]) => p >= from)[1];
      if (caption.current.textContent !== line) caption.current.textContent = line;
      if (p > 0.01) root.dataset.started = true;
    };

    import("./devScene")
      .then(({ createDevScene }) => {
        if (gone) return;
        dispose = createDevScene(stage.current, { track: track.current, days: DAYS, copy: copy.current, onDay });
        if (!prefersReducedMotion()) unloop = loopScroll(track.current, stage.current.parentElement, DAYS);
      })
      .catch((error) => {
        console.error("3D scene failed", error);
        setFailed(true);
      });
    return () => {
      gone = true;
      if (unloop) unloop();
      if (dispose) dispose();
    };
  }, []);

  return (
    <section className={failed ? "studio is-still" : "studio"} id="top" data-sky={failed ? "day" : "night"} ref={section}>
      <div className="s-track" ref={track} style={{ "--days": DAYS }}>
        <div className="s-pin" data-pinned>
          <div
            className="s-stage"
            ref={stage}
            role="img"
            aria-label="A day in 3D, driven by scrolling: Jay asleep in bed, waking up, running to his desk, coding while the platform turns, then going back to bed."
          >
            {failed ? <Image src="/jay-pokharna-portrait.jpg" alt="" width={480} height={600} /> : null}
          </div>
          <div className="wrap s-front">
            <div className="s-copy" ref={copy}>
              <h1 className="s-title">AI agents and automations that hold up in production.</h1>
              <p className="s-line">
                I&rsquo;m {site.name.split(" ")[0]}, an AI engineer at {site.employer.name} in {site.location.city}. I&rsquo;ve contributed to 3,000+ automations for 70+ clients.
              </p>
              <div className="s-actions" id="contact">
                <a href={`mailto:${site.email}`} className="btn btn-primary">Email me</a>
                <a href={site.resume} className="btn btn-ghost">Resume</a>
                <nav className="s-links" aria-label="Elsewhere">
                  <Link href="/work" className="s-narrow">Case studies</Link>
                  <a href={site.links.github} target="_blank" rel="noreferrer">GitHub</a>
                  <a href={site.links.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
                </nav>
              </div>
              <Builds studies={studies} className="s-beside" />
            </div>
            {failed ? null : (
              <div className="s-time" aria-hidden="true">
                <span className="s-clock" ref={clock}>3:00 am</span>
                <span ref={caption}>{CAPTIONS[0][1]}</span>
                <span className="s-hint">Scroll to wake me up</span>
              </div>
            )}
          </div>
        </div>
      </div>
      <Builds studies={studies} className="wrap s-below" />
    </section>
  );
}
