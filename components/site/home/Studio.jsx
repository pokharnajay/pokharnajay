"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/lib/motion";
import { site } from "@/lib/site";
import { TALL, WIDE, lens, measure, nearest, wallTint } from "./devView";
import { loopScroll } from "./loopScroll";

const SHORT = {
  "ai-lead-scoring-airtable": "AI lead scoring",
  "llm-document-extraction-pipeline": "Document extraction",
  "evidence-backed-sales-call-scoring": "Sales call scoring",
  "airtable-interface-extensions-react": "Approvals dashboard",
  "make-com-airtable-automation-system": "Invoicing on Make",
  "ai-call-outcome-tagging-zapier": "Call outcome tagging",
};

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

const DAYS = 4; // identical days on the track; the page loops over them

/* What the line under the scene says, from each point of the day on. */
const CAPTIONS = [
  [0, "Asleep. The agents aren’t."],
  [0.045, "The sun’s up."],
  [0.07, "So is the alarm."],
  [0.104, "Five more minutes."],
  [0.122, "Waking up."],
  [0.215, "Off to the desk."],
  [0.4, "Building."],
  [0.67, "Done for the day."],
  [0.893, "Back to bed."],
  [0.978, "Asleep. The agents aren’t."],
];

function Builds({ studies }) {
  return (
    <>
      <h2 className="s-head">Things I&rsquo;ve built</h2>
      <ul className="s-builds">
        {studies.map((c) => (
          <li key={c.slug}>
            <Link href={`/work/${c.slug}`}>{SHORT[c.slug] ?? c.title}</Link>
          </li>
        ))}
      </ul>
    </>
  );
}

/* `opening` is the script that puts the words in place while the page is read:
   by the time React arrives they carry its styles, hence suppressHydrationWarning. */
export default function Studio({ studies, opening }) {
  const section = useRef(null), track = useRef(null), stage = useRef(null), wall = useRef(null), clock = useRef(null), caption = useRef(null);
  const [failed, setFailed] = useState(false);

  useBeforePaint(() => {
    let dispose = null, gone = false, unloop = null, hung = null;
    const root = section.current, page = document.documentElement;
    const blocks = [...wall.current.querySelectorAll("[data-block]")];

    /* The words hang on the wall: each block keeps its place in the room and
       moves with the camera. Written straight to the DOM, as all of this runs
       every frame while scrolling. */
    const words = (layout) => {
      root.dataset.layout = layout.wide ? "wide" : "tall";
      return blocks[0].offsetHeight;
    };
    const hang = ({ cam, shot }, rig) => {
      const { layout } = rig, view = lens(rig, shot, cam);
      if (hung !== rig) {
        hung = rig;
        rig.unit = lens(rig, layout.shots[0][1], 0).wall(0, 2.5).scale;
        wall.current.style.setProperty("--u", `${rig.unit.toFixed(2)}px`);
        root.dataset.small = layout.wide && rig.unit < 88; // a phone on its side
        blocks.forEach((el) => layout.wide && el.style.setProperty("--w", layout.blocks[el.dataset.block].w));
        rig.half = blocks.map((el) => el.offsetHeight / 2);
        rig.apart = layout.wide ? 0 : (blocks[0].offsetWidth + 28) / 6.2; // px a unit, at least, so neighbours never meet
      }
      blocks.forEach((el, i) => {
        const { x, y, w = 0 } = layout.blocks[el.dataset.block];
        const at = view.wall(nearest(x + w / 2, cam, layout.loop), y ?? 2.5);
        el.style.transform = layout.wide
          ? `translate(${at.x.toFixed(1)}px, ${Math.max(at.y, rig.half[i] + 8).toFixed(1)}px) translate(-50%, -50%) scale(${(at.scale / rig.unit).toFixed(4)})`
          : `translate(${(rig.W / 2 + (at.x - rig.W / 2) * Math.max(1, rig.apart / at.scale)).toFixed(1)}px, ${(rig.view.top - 12).toFixed(1)}px) translate(-50%, -100%)`;
      });
    };

    /* The page's own light follows the scene's: its background is the wall. */
    const onDay = (now, p, rig) => {
      if (!clock.current) return; // leaving the page
      hang(now, rig);
      const sky = now.daylight < 0.4 ? "night" : "day";
      page.style.setProperty("--sky", `rgb(${wallTint(now).join(" ")})`);
      if (root.dataset.sky !== sky) root.dataset.sky = sky;
      const minutes = Math.floor((now.hour * 60) / 5) * 5, h = Math.floor(minutes / 60);
      const time = `${h % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
      if (clock.current.textContent !== time) clock.current.textContent = time;
      const line = CAPTIONS.findLast(([from]) => p >= from)[1];
      if (caption.current.textContent !== line) caption.current.textContent = line;
      if (p > 0.01) root.dataset.started = true;
    };

    /* Hang the words where the first frame will have them. */
    const first = () => {
      const rig = measure(stage.current, words);
      hang({ cam: 0.15 + rig.layout.lead, shot: rig.layout.shots[0][1] }, rig);
    };
    root.classList.add("is-live");
    first();

    /* Tabbing to a link further along the wall walks there. */
    const onFocus = (e) => {
      const block = e.target.closest("[data-block]");
      if (!block || !e.target.matches(":focus-visible")) return;
      const r = block.getBoundingClientRect();
      if (r.left > -8 && r.right < window.innerWidth + 8) return;
      const { at } = (hung.layout.wide ? WIDE : TALL).blocks[block.dataset.block];
      const day = (track.current.offsetHeight - stage.current.offsetHeight) / DAYS;
      window.scrollTo({ top: (Math.floor(window.scrollY / day) + at) * day, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    };
    const board = wall.current;
    board.addEventListener("focusin", onFocus);

    Promise.all([import("./devScene"), fetch("/figure.bin")])
      .then(async ([{ createDevScene, unpack }, file]) => {
        const figure = await unpack(file);
        if (gone) return;
        dispose = createDevScene(stage.current, { track: track.current, days: DAYS, words, onDay, figure });
        if (!prefersReducedMotion()) unloop = loopScroll(track.current, stage.current.parentElement, DAYS);
      })
      .catch((error) => {
        console.error("3D scene failed", error);
        root.classList.remove("is-live");
        setFailed(true);
      });
    return () => {
      gone = true;
      board.removeEventListener("focusin", onFocus);
      page.style.removeProperty("--sky");
      root.classList.remove("is-live");
      if (unloop) unloop();
      if (dispose) dispose();
    };
  }, []);

  return (
    <section className={failed ? "studio is-still" : "studio"} id="top" data-sky={failed ? "day" : "night"} ref={section} suppressHydrationWarning>
      <div className="s-track" ref={track} data-days={DAYS} style={{ "--days": DAYS }}>
        <div className="s-pin" data-pinned>
          <div className="s-wall" ref={wall} suppressHydrationWarning>
            <div className="s-block s-copy" data-block="copy" suppressHydrationWarning>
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
            </div>
            <div className="s-block s-crew" data-block="crew" suppressHydrationWarning>
              <h2 className="s-head">The night shift</h2>
              <p>They keep going while I sleep.</p>
            </div>
            <div className="s-block s-stack" data-block="stack" suppressHydrationWarning>
              <p>I build LLM agents, RAG systems and automations with Python, TypeScript, n8n and Make.com.</p>
            </div>
            <div className="s-block s-shelf" data-block="builds" suppressHydrationWarning>
              <Builds studies={studies} />
            </div>
          </div>
          {opening}
          <div
            className="s-stage"
            ref={stage}
            role="img"
            aria-label="A day in 3D, driven by scrolling: Jay asleep under a night window, the sun coming up, his alarm clock ringing, getting up, walking past portraits of his AI agents to his desk, coding as the desk turns to face the window and the sun crosses it, then walking past a calendar and a bookshelf to bed."
          >
            {failed ? <Image src="/jay-pokharna-portrait.jpg" alt="" width={480} height={600} /> : null}
          </div>
          {failed ? null : (
            <div className="s-time" aria-hidden="true">
              <span className="s-clock" ref={clock}>3:00 am</span>
              <span className="s-now" ref={caption}>{CAPTIONS[0][1]}</span>
              <span className="s-hint">Scroll to wake me up</span>
            </div>
          )}
        </div>
      </div>
      <div className="wrap s-below">
        <Builds studies={studies} />
      </div>
    </section>
  );
}
