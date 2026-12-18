import Link from "next/link";
import { CATEGORIES } from "@/lib/work";

/* Three picks only; the rest live on /work. */
const PICKS = ["ai-lead-scoring-airtable", "llm-document-extraction-pipeline", "make-com-airtable-automation-system"];

export default function WorkSection({ studies }) {
  const picks = PICKS.map((slug) => studies.find((c) => c.slug === slug)).filter(Boolean);
  return (
    <section className="work" id="work" aria-labelledby="work-title">
      <div className="wrap">
        <div className="work-head">
          <h2 className="h-section" id="work-title">Case studies.</h2>
          <Link href="/work" className="text-link">All {studies.length} case studies</Link>
        </div>
        <ul className="work-grid">
          {picks.map((c) => (
            <li key={c.slug} className="work-card" data-reveal>
              <span className="tag is-green">{CATEGORIES[c.category]}</span>
              <h3 className="h-3">
                <Link href={`/work/${c.slug}`} className="stretched">{c.title}</Link>
              </h3>
              {c.metrics[0] ? (
                <p className="work-metric">
                  <strong>{c.metrics[0].value}</strong> {c.metrics[0].label}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
