import Image from "next/image";
import Tilt from "@/components/work/Tilt";
import AboutStatus from "./AboutStatus";
import { site } from "@/lib/site";

export default function About() {
  return (
    <section className="about" id="about" aria-labelledby="about-title">
      <div className="wrap about-grid" data-scroll-focus>
        <Tilt className="about-photo" max={5}>
          <Image
            src="/jay-pokharna-portrait.jpg"
            alt="Jay Pokharna in a black hoodie at his desk, with monitors showing dashboards behind him"
            width={960}
            height={1200}
            sizes="(max-width: 860px) 70vw, 340px"
            // Fetch with the page (low priority) so it's ready before you scroll here.
            loading="eager"
            fetchPriority="low"
          />
          <AboutStatus />
        </Tilt>
        <div className="about-copy">
          <h2 className="h-section" id="about-title">Hi, I&rsquo;m Jay.</h2>
          <p className="lead">
            AI engineer at {site.employer.name}, based in {site.location.city}. I&rsquo;ve contributed to 3,000+ automations across 70+ clients, and I care most about error handling, logging and documentation.
          </p>
          <p>I work async-first with teams in the US, UK and Europe.</p>
        </div>
      </div>
    </section>
  );
}
