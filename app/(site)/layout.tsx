import "./globals.css";
import Glide from "@/components/site/Glide";
import Nav from "@/components/site/Nav";
import SiteFooter from "@/components/site/SiteFooter";
import AnimatedFavicon from "@/components/site/AnimatedFavicon";

/* Chrome shared by every marketing page. Page CSS (home, article) is
   imported by those routes. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <Glide />
      <Nav />
      {children}
      <SiteFooter />
      <AnimatedFavicon />
    </>
  );
}
