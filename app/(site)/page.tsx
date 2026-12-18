import type { Metadata } from "next";
import "./home.css";
import Console from "@/components/site/home/Console";
import HomeEffects from "@/components/site/home/HomeEffects";
import { JsonLd, PERSON_ID, WEBSITE_ID, personSchema, websiteSchema } from "@/lib/jsonld";
import { SITE_URL, site } from "@/lib/site";
import { CATEGORIES, getCaseStudies } from "@/lib/work";

export const metadata: Metadata = {
  title: { absolute: site.title },
  alternates: { canonical: "/" },
  openGraph: { url: "/", title: site.title, description: site.description },
};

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
  const studies = getCaseStudies().map((c) => ({
    slug: c.slug,
    title: c.title,
    summary: c.summary,
    categoryLabel: CATEGORIES[c.category],
    metrics: c.metrics,
    diagram: c.diagram,
  }));
  return (
    <>
      <JsonLd data={[profilePage, personSchema(), websiteSchema()]} />
      <main id="main">
        <Console studies={studies} />
      </main>
      <HomeEffects />
    </>
  );
}
