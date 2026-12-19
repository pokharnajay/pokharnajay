import type { Metadata } from "next";
import "./home.css";
import Studio from "@/components/site/home/Studio";
import { opening } from "@/components/site/home/devView";
import HomeEffects from "@/components/site/home/HomeEffects";
import { JsonLd, PERSON_ID, WEBSITE_ID, personSchema, websiteSchema } from "@/lib/jsonld";
import { SITE_URL, site } from "@/lib/site";
import { getCaseStudies } from "@/lib/work";

export const metadata: Metadata = {
  title: { absolute: site.title },
  alternates: { canonical: "/" },
  openGraph: { url: "/", title: site.title, description: site.description },
};

/* A refresh starts the day again. The browser is told not to put the page back
   where it was, and sent back up if it does so anyway; this runs while the HTML
   is read, so neither is seen. Coming back from another page still returns to
   the same spot. */
const START_OVER = `(function () {
  var nav = performance.getEntriesByType("navigation")[0];
  if (!nav || nav.type !== "reload") return;
  history.scrollRestoration = "manual";
  if (location.hash) history.replaceState(history.state, "", location.pathname + location.search);
  var hands = ["wheel", "touchstart", "keydown", "pointerdown"], done = false;
  var top = function () {
    if (!done && scrollY) scrollTo({ top: 0, behavior: "instant" });
  };
  var stop = function () {
    done = true;
    removeEventListener("scroll", top);
  };
  var back = function () {
    stop();
    history.scrollRestoration = "auto";
    hands.forEach(function (type) { removeEventListener(type, back, true); });
  };
  addEventListener("scroll", top);
  addEventListener("load", function () { setTimeout(stop, 600); });
  hands.forEach(function (type) { addEventListener(type, back, { capture: true, passive: true }); });
})()`;

export default function HomePage() {
  const profilePage = {
    "@type": "ProfilePage",
    "@id": `${SITE_URL}/#profile`,
    url: SITE_URL,
    name: site.title,
    isPartOf: { "@id": WEBSITE_ID },
    mainEntity: { "@id": PERSON_ID },
    inLanguage: "en",
  };
  const studies = getCaseStudies().map((c) => ({ slug: c.slug, title: c.title }));
  return (
    <>
      <JsonLd data={[profilePage, personSchema(), websiteSchema()]} />
      <script dangerouslySetInnerHTML={{ __html: START_OVER }} />
      <main id="main">
        <Studio studies={studies} opening={<script dangerouslySetInnerHTML={{ __html: opening() }} />} />
      </main>
      <HomeEffects />
    </>
  );
}
