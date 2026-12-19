import Image from "next/image";
import Link from "next/link";
import { site } from "@/lib/site";

/* After the day: everything I've written up, then who I am and how to reach
   me, at the very bottom, where "Get in touch" goes. Each is a screen of its
   own, the second together with the footer, and one push goes from one to the
   next (carry.js), hence data-screen. */
export default function Below({ studies }) {
  return (
    <div className="below">
      <section className="wrap b-work" aria-labelledby="work" data-screen>
        <h2 className="b-title" id="work">Things I&rsquo;ve built</h2>
        <ul>
          {studies.map((c) => (
            <li key={c.slug}>
              <Link href={`/work/${c.slug}`}>
                <span className="b-name">{c.title}</span>
                <span className="b-for">{c.clientType}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="wrap b-me" aria-labelledby="me" data-screen>
        <Image className="b-photo" src="/jay-pokharna-portrait.jpg" alt="Jay Pokharna" width={960} height={1200} sizes="(max-width: 800px) 60vw, 500px" />
        <div className="b-words">
          <h2 className="b-title" id="me">The person at the desk</h2>
          <p>I build LLM agents, RAG systems and automations at {site.employer.name}, from {site.location.city}.</p>
          <p>Most of the work is the unglamorous part: what happens when a model times out, an API says no, or the same invoice tries to go out twice.</p>
          <div className="b-actions" id="contact">
            <a href={`mailto:${site.email}`} className="btn btn-primary">Email Jay</a>
            <a href={site.resume} className="btn btn-ghost">Resume</a>
            <a className="b-link" href={site.links.github} target="_blank" rel="noreferrer">GitHub</a>
            <a className="b-link" href={site.links.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
          </div>
        </div>
      </section>
    </div>
  );
}
