"use client";
import Image from "next/image";
import Link from "next/link";
import { Fragment, useEffect, useRef } from "react";
import { glideTo, prefersReducedMotion } from "@/lib/motion";
import { site } from "@/lib/site";
import { STORY, playStory } from "./storyPlayer";
import { ROOMS, createPlan } from "./storyPlan";
import plan from "./story.json";

/* What each room says: the hour, and three things that take turns while he
   rests there, each with the agent it is about. The messages on his phone
   follow the same order (agentPings.js). Every number is in content/work. */
const CALLS = "ai-call-outcome-tagging-zapier", LEADS = "ai-lead-scoring-airtable", FILES = "llm-document-extraction-pipeline", MAKE = "make-com-airtable-automation-system", SCORE = "evidence-backed-sales-call-scoring";
const WORDS = {
  wake: {
    hour: "6:58 am",
    label: "While I sleep",
    actions: [["Email Jay", `mailto:${site.email}`], ["Case studies", "/work"]],
    turns: [
      ["AI agents and automations that hold up in production.", `I’m ${site.name.split(" ")[0]}, an AI engineer at ${site.employer.name}. I’ve contributed to 3,000+ automations for 70+ clients.`, "Sales calls get transcribed, given one of 12 outcomes and filed on the right lead.", CALLS],
      ["When the AI isn’t sure, it writes nothing down.", "Below 0.6 confidence the guess is thrown away, and the good data stays as it was.", "Applicants’ PDFs are read into clean fields. A recruiter has the last word.", FILES],
      ["If one model goes down, the next one answers.", "Three vendors in a row, with a fixed rubric underneath all of them.", "New leads are scored from 0 to 10, then the application email goes out.", LEADS],
    ],
  },
  work: {
    hour: "10:30 am",
    label: "While I build",
    turns: [
      ["This is where they get built.", "Python and TypeScript when it needs code. n8n and Make.com when it doesn’t.", "Another agent scores new leads. A fixed rubric goes first, and the AI can only raise it.", LEADS],
      ["An 18.5 second wait, cut to 3.5.", "The upload answers first. The reading carries on after, even if the tab is closed.", "Applicants’ documents get attached, then read, then checked against the rules.", FILES],
      ["One call, two prompts, two jobs.", "One tags how the call went. The other grades how it was handled.", "9,602 of 9,634 calls made it through between 1 July and 11 August.", CALLS],
    ],
  },
  cafe: {
    hour: "5:15 pm",
    label: "While I have a coffee",
    turns: [
      ["Coffee, and nothing to check on.", "If a run fails, it says so. Until then I leave it alone.", "The 5:15 invoice run finds the day’s projects and bills each one.", MAKE],
      ["127 automations, all on one map.", "I inherited them, then wrote down what each one does in plain English.", "New leads get a welcome text, from the brand they wrote to.", MAKE],
      ["Thousands of calls. A few that matter.", "About 72% were voicemail. The agent reads them all, so nobody has to.", "A call with no matching lead goes into a log. It doesn’t get lost.", CALLS],
    ],
  },
  dinner: {
    hour: "8:40 pm",
    label: "While I eat",
    turns: [
      ["Home in time for dinner.", "That’s the point of automating the boring part.", "Applicants’ PDFs turn into clean records. A guess it isn’t sure of never overwrites good data.", FILES],
      ["The AI can help a lead. It can’t hurt one.", "The rubric scores first and gets saved. The AI can only go higher.", "If the AI is slow or down, the saved score stands.", LEADS],
      ["Call notes that write themselves.", "A transcript, a tag and a summary, on the lead’s own row.", "A wrong number gets tagged as one, and the list moves on.", CALLS],
    ],
  },
  sleep: {
    hour: "11:30 pm",
    label: "All night",
    actions: [["Email Jay", `mailto:${site.email}`], ["Case studies", "/work"]],
    turns: [
      ["I clock out. They don’t.", "What should run itself at your company?", "Sales calls get scored, and code checks every quote the AI gives before it counts.", SCORE],
      ["My night is their working day.", "The calls are in the US. The agent doesn’t mind the hour.", "Each call is transcribed, tagged and filed with the right law firm.", CALLS],
      ["Quiet is the goal.", "If a file can’t be read, nothing gets written.", "Applicants’ documents get read, and shaky guesses are dropped.", FILES],
    ],
  },
};

/* A headline word by word, so the words can roll. Read out as one line. */
function Say({ as: Tag, className, text }) {
  return (
    <Tag className={className} aria-label={text}>
      <span aria-hidden="true">
        {text.split(" ").map((word, i) => <Fragment key={i}>{i > 0 && " "}<span className="s-w"><span style={{ "--i": i }}>{word}</span></span></Fragment>)}
      </span>
    </Tag>
  );
}

const LENGTH = { "--length": `${createPlan(plan).length}vh` };

export default function Story() {
  const root = useRef(null), track = useRef(null), pin = useRef(null), canvas = useRef(null), words = useRef(null), clock = useRef(null), pings = useRef(null), again = useRef(null), veil = useRef(null);
  const agent = useRef(null), scenario = useRef(null), laptop = useRef(null);

  useEffect(() => {
    const el = root.current;
    const past = () => { el.dataset.past = el.getBoundingClientRect().bottom < 70; };
    past();
    window.addEventListener("scroll", past, { passive: true });
    if (prefersReducedMotion()) return () => window.removeEventListener("scroll", past);

    const screens = { agent: agent.current, scenario: scenario.current, laptop: laptop.current };
    const story = playStory({
      root: el, track: track.current, pin: pin.current, canvas: canvas.current, screens, words: [...words.current.children], clock: clock.current, pings: pings.current, again: again.current, veil: veil.current, plan,
      onDesk: () => Object.values(screens).forEach((s) => { if (!s.src) s.src = s.dataset.src; }),
    });

    /* Tabbing to a link in another room goes there. */
    const onFocus = (e) => {
      const word = e.target.closest("[data-stop]");
      if (!word || !e.target.matches(":focus-visible") || Number(word.dataset.v) > 0.9) return;
      const top = track.current.getBoundingClientRect().top + window.scrollY;
      glideTo(top + (story.restAt(Number(word.dataset.stop)) * window.innerHeight) / 100);
    };
    const box = words.current;
    box.addEventListener("focusin", onFocus);
    return () => {
      window.removeEventListener("scroll", past);
      box.removeEventListener("focusin", onFocus);
      story.stop();
    };
  }, []);

  return (
    <section className="story" id="top" ref={root} data-tone="night" aria-label="A day with my agents">
      <div className="s-track" ref={track} style={LENGTH}>
        <div className="s-pin" ref={pin} tabIndex={-1}>
          <div className="s-screens" aria-hidden="true">
            <iframe ref={agent} data-src="/story/screens/agent.html" title="Agent" tabIndex={-1} width={2560} height={1440} />
            <iframe ref={scenario} data-src="/story/screens/scenario.html" title="Scenario" tabIndex={-1} width={2560} height={1440} />
            <iframe ref={laptop} data-src="/story/screens/calls.html" title="Calls" tabIndex={-1} width={1728} height={1117} />
          </div>
          <canvas className="s-house" ref={canvas} aria-hidden="true" />
          <div className="s-pings" ref={pings} aria-hidden="true" />
          <p className="s-clock" ref={clock} aria-hidden="true">{WORDS.wake.hour}</p>
          <div className="s-words" ref={words}>
            {ROOMS.map((room, i) => {
              const { hour, label, actions, turns } = WORDS[room];
              return (
                <div key={room} className={`s-word s-${room}`} data-stop={i}>
                  <div className="s-copy">
                    <p className="s-hour">{hour}</p>
                    <div className="s-turns">
                      {turns.map(([title, line], n) => (
                        <div key={n} className="s-turn" data-on={n ? 0 : 1}>
                          <Say as={i || n ? "h2" : "h1"} className={i ? "s-head" : "s-title"} text={title} />
                          <p className="s-line">{line}</p>
                        </div>
                      ))}
                    </div>
                    {actions && (
                      <div className="s-actions">
                        {actions.map(([text, href], n) => { const To = href[0] === "/" ? Link : "a"; return <To key={text} href={href} className={`btn ${n ? "btn-ghost" : "btn-primary"}`}>{text}</To>; })}
                      </div>
                    )}
                    <div className="s-agent">
                      <strong>{label}</strong>
                      <div className="s-turns">
                        {turns.map(([, , does, slug], n) => (
                          <p key={n} className="s-turn" data-on={n ? 0 : 1}>{does} <Link href={`/work/${slug}`}>See how it works</Link></p>
                        ))}
                      </div>
                    </div>
                  </div>
                  <Image className="s-still" src={`${STORY}/still/${room}.webp`} alt="" width={1280} height={801} loading="lazy" unoptimized />
                </div>
              );
            })}
          </div>
          <button type="button" className="s-again" ref={again}>
            <svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4.2 10a5.9 5.9 0 1 0 1.9-4.3L4 7.6M4 3.6v4h4" /></svg>
            Restart the day
          </button>
          <div className="s-veil" ref={veil} aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
