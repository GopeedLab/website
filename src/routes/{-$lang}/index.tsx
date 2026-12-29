import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Downloads,
  Extensions,
  Features,
  Footer,
  Hero,
  Navbar,
} from "@/components/home";
import { SeoFaq } from "@/components/home/SeoFaq";
import type { AppData, ReleaseAsset } from "@/lib/data";
import { getTranslation } from "@/lib/i18n/translations";
import {
  faqJsonLd,
  jsonLdScriptContent,
  softwareApplicationJsonLd,
} from "@/lib/jsonld";
import { buildPageHead, resolveLocale } from "@/lib/seo";
import appDataSnapshot from "@/src/generated/app-data.json";

const initialAppData = appDataSnapshot as AppData;

export const Route = createFileRoute("/{-$lang}/")({
  head: ({ params }) => {
    const locale = resolveLocale(params.lang);
    const t = (key: string) => getTranslation(locale, key);
    return buildPageHead({
      locale,
      path: "/",
      title: t("site.title"),
      description: t("site.description"),
      keywords: t("seo.keywords.en"),
    });
  },
  component: HomePage,
});

function HomePage() {
  const { lang } = Route.useParams();
  const locale = resolveLocale(lang);
  const [appData, setAppData] = useState<AppData>(initialAppData);

  // Silently hydrate latest release & stars from edge-cached APIs so new releases
  // appear without requiring a static site rebuild.
  useEffect(() => {
    let active = true;
    Promise.allSettled([
      fetch("/api/release").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/stars").then((r) => (r.ok ? r.json() : null)),
    ]).then(([releaseRes, starsRes]) => {
      if (!active) return;
      const release =
        releaseRes.status === "fulfilled"
          ? (releaseRes.value as {
              tag_name?: string;
              assets?: ReleaseAsset[];
            } | null)
          : null;
      const stars =
        starsRes.status === "fulfilled"
          ? (starsRes.value as { stars?: number; formatted?: string } | null)
          : null;

      setAppData((prev) => ({
        version: release?.tag_name || prev.version,
        releaseAssets:
          release?.assets && release.assets.length > 0
            ? release.assets.map((a) => ({
                name: a.name,
                browser_download_url: a.browser_download_url,
                size: a.size,
              }))
            : prev.releaseAssets,
        stars: stars?.formatted || prev.stars,
        starsCount: stars?.stars ?? prev.starsCount,
      }));
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen stable-vh overflow-x-clip bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 relative">
      {/* JSON-LD: SoftwareApplication + FAQ */}
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: Escaped JSON-LD structured data.
        dangerouslySetInnerHTML={{
          __html: jsonLdScriptContent(
            softwareApplicationJsonLd(locale, appData.version),
            faqJsonLd(locale),
          ),
        }}
      />
      {/* Global background effects - only visible in dark mode */}
      <div className="fixed inset-0 -z-10 dark:block hidden">
        {/* Main background gradient */}
        <div className="absolute inset-0 bg-gradient-to-b from-gray-950 via-gray-900 to-gray-950" />

        {/* Dynamic light effect */}
        <div className="absolute inset-0 bg-gradient-radial from-primary-900/20 via-transparent to-transparent opacity-50" />

        {/* Decorative gradients */}
        <div className="absolute top-0 right-0 w-[800px] h-[600px] bg-primary-900/20 rounded-full blur-3xl opacity-20 animate-pulse-slow" />
        <div className="absolute bottom-0 left-0 w-[600px] h-[400px] bg-primary-900/20 rounded-full blur-3xl opacity-20 animate-pulse-slow" />
      </div>

      <Navbar version={appData.version} stars={appData.stars} />
      <Hero version={appData.version} releaseAssets={appData.releaseAssets} />
      <Features />
      <Extensions locale={locale} />
      <SeoFaq locale={locale} />
      <Downloads
        version={appData.version}
        releaseAssets={appData.releaseAssets}
      />
      <Footer />
    </main>
  );
}
