"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { site } from "@/lib/site";

const SHORT = {
  "ai-lead-scoring-airtable": "AI lead scoring",
  "llm-document-extraction-pipeline": "Document extraction",
  "evidence-backed-sales-call-scoring": "Sales call scoring",
  "airtable-interface-extensions-react": "Approvals dashboard",
  "make-com-airtable-automation-system": "Invoicing on Make",
  "ai-call-outcome-tagging-zapier": "Call outcome tagging",
};

export default function Studio({ studies }) {
  const stage = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let dispose = null, gone = false;
    import("./devScene")
      .then(({ createDevScene }) => {
        if (!gone) dispose = createDevScene(stage.current);
      })
      .catch((error) => {
        console.error("3D scene failed", error);
        setFailed(true);
      });
    return () => {
      gone = true;
      if (dispose) dispose();
    };
  }, []);

  return (
    <section className="studio wrap" id="top">
      <div className="s-copy">
        <h1 className="s-title">AI agents and automations that hold up in production.</h1>
        <p className="s-line">
          I&rsquo;m {site.name.split(" ")[0]}, an AI engineer at {site.employer.name} in {site.location.city}. I&rsquo;ve contributed to 3,000+ automations for 70+ clients.
        </p>
        <div className="s-actions" id="contact">
          <a href={`mailto:${site.email}`} className="btn btn-primary">Email me</a>
          <a href={site.resume} className="btn btn-ghost">Resume</a>
        </div>
        <h2 className="s-builds-title">Things I&rsquo;ve built</h2>
        <ul className="s-builds">
          {studies.map((c) => (
            <li key={c.slug}>
              <Link href={`/work/${c.slug}`}>{SHORT[c.slug] ?? c.title}</Link>
            </li>
          ))}
        </ul>
      </div>

      <div className="s-stage" ref={stage} role="img" aria-label="3D figure of Jay coding at a desk with two monitors and a coffee mug. Drag to turn it.">
        {failed ? <Image src="/jay-pokharna-portrait.jpg" alt="" width={480} height={600} /> : null}
      </div>
    </section>
  );
}
