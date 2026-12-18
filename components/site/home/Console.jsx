"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { site } from "@/lib/site";

const SHORT = {
  "ai-lead-scoring-airtable": "AI lead scoring",
  "llm-document-extraction-pipeline": "Document extraction",
  "evidence-backed-sales-call-scoring": "Sales call scoring",
  "airtable-interface-extensions-react": "Approvals dashboard",
  "make-com-airtable-automation-system": "Invoicing on Make",
  "ai-call-outcome-tagging-zapier": "Call outcome tagging",
};

/* The case study diagrams run left to right; here they run top to bottom so
   the labels stay readable in a column. */
function layout({ nodes, edges }) {
  const cols = [...new Set(nodes.map((n) => n.col))].sort((a, b) => a - b);
  const pos = {};
  cols.forEach((col, level) => {
    const row = nodes.filter((n) => n.col === col).sort((a, b) => a.row - b.row);
    row.forEach((n, i) => {
      pos[n.id] = { ...n, level, count: row.length, x: ((i + 0.5) / row.length) * 100, y: ((level + 0.5) / cols.length) * 100 };
    });
  });
  const paths = edges.map((e) => {
    const a = pos[e.from], b = pos[e.to];
    const mid = (a.y + b.y) / 2;
    // Long or same-level edges bow sideways so they aren't hidden behind nodes.
    const bow = Math.abs(a.level - b.level) === 1 ? 0 : a.x + b.x < 100 ? -24 : 24;
    return {
      key: e.from + e.to,
      d: `M ${a.x} ${a.y} C ${a.x + bow} ${mid}, ${b.x + bow} ${mid}, ${b.x} ${b.y}`,
      hot: a.accent || b.accent,
    };
  });
  return { nodes: Object.values(pos), paths };
}

function Pipeline({ diagram }) {
  const { nodes, paths } = layout(diagram);
  const label = `${diagram.title}: ${nodes.map((n) => n.label).join(", then ")}.`;
  return (
    <div className="pipe" role="img" aria-label={label}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {paths.map((p) => (
          <path key={p.key} d={p.d} className={p.hot ? "is-hot" : undefined} vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      {nodes.map((n) => (
        <span
          key={n.id}
          aria-hidden="true"
          className={"pipe-node" + (n.accent ? " is-hot" : "")}
          style={{ left: n.x + "%", top: n.y + "%", width: `calc(${100 / n.count}% - 10px)`, "--level": n.level }}
        >
          <span>{n.label}</span>
        </span>
      ))}
    </div>
  );
}

export default function Console({ studies }) {
  const [slug, setSlug] = useState(studies[0].slug);
  const current = studies.find((c) => c.slug === slug);
  return (
    <section className="console wrap" id="top">
      <div className="c-intro">
        <h1 className="c-title">AI agents and automations that hold up in production.</h1>
        <p className="c-line">
          Agents, RAG assistants, document pipelines, and n8n and Make.com flows. I&rsquo;ve contributed to 3,000+ automations for 70+ clients.
        </p>
      </div>

      <ul className="c-builds" aria-label="Pick a build to see how it works">
        {studies.map((c) => (
          <li key={c.slug}>
            <button type="button" aria-pressed={c.slug === slug} aria-controls="build-panel" onClick={() => setSlug(c.slug)}>
              <strong>{SHORT[c.slug] ?? c.title}</strong>
              <span>{c.categoryLabel}</span>
            </button>
          </li>
        ))}
      </ul>

      <div className="c-panel" id="build-panel" aria-live="polite">
        <p className="c-summary">{current.summary}</p>
        {current.diagram ? <Pipeline key={slug} diagram={current.diagram} /> : null}
        <div className="c-foot">
          <dl>
            {current.metrics.map((m) => (
              <div key={m.label}>
                <dt>{m.label}</dt>
                <dd>{m.value}</dd>
              </div>
            ))}
          </dl>
          <Link href={`/work/${current.slug}`} className="btn btn-light btn-sm">Read the case study</Link>
        </div>
      </div>

      <div className="c-person" id="contact">
        <Image src="/jay-pokharna-portrait.jpg" alt="Jay Pokharna" width={64} height={64} priority />
        <p>
          <strong>{site.name}</strong>
          AI engineer at {site.employer.name}, {site.location.city}. Working with teams in the US, UK and Europe.
        </p>
        <div className="c-actions">
          <a href={`mailto:${site.email}`} className="btn btn-primary">Email me</a>
          <a href={site.resume} className="btn btn-ghost">Resume</a>
        </div>
      </div>
    </section>
  );
}
