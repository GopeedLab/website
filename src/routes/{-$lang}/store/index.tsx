import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { Footer } from "@/components/home/Footer";
import { Navbar } from "@/components/home/Navbar";
import { StoreGrid } from "@/components/store/StoreGrid";
import type { AppData } from "@/lib/data";
import { getTranslation } from "@/lib/i18n/translations";
import { buildPageHead, resolveLocale } from "@/lib/seo";
import { getExtensionSummaries } from "@/lib/store/data";
import appDataSnapshot from "@/src/generated/app-data.json";

const appData = appDataSnapshot as AppData;

const loadStoreList = createServerFn({ method: "GET" })
  .validator((lang: string | undefined) => resolveLocale(lang))
  .handler(async ({ data: locale }) => {
    const extensionList = await getExtensionSummaries(locale);
    return {
      locale,
      extensionList,
    };
  });

export const Route = createFileRoute("/{-$lang}/store/")({
  loader: ({ params }) => loadStoreList({ data: params.lang }),
  head: ({ params }) => {
    const locale = resolveLocale(params.lang);
    const t = (key: string) => getTranslation(locale, key);
    const siteName = getTranslation(locale, "site.name");
    return buildPageHead({
      locale,
      path: "/store",
      title: `${t("store.title")} | ${siteName}`,
      socialTitle: `${t("store.title")} | Gopeed`,
      description: t("store.subtitle"),
      keywords: t("seo.keywords.store"),
    });
  },
  component: StorePage,
});

function StorePage() {
  const { locale, extensionList } = Route.useLoaderData();
  const t = (key: string) => getTranslation(locale, key);

  return (
    <main className="min-h-screen stable-vh overflow-x-clip bg-white dark:bg-[#0A0A0A] text-gray-900 dark:text-gray-100 relative">
      <Navbar version={appData.version} stars={appData.stars} />

      {/* Minimalist Hero Header */}
      <section className="relative pt-32 pb-12 lg:pt-40 lg:pb-16 overflow-hidden">
        <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-16 relative">
          <div className="max-w-3xl mx-auto text-center">
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight text-gray-950 dark:text-white mb-5">
              {t("store.title")}
            </h1>
            <p className="text-lg sm:text-xl text-gray-500 dark:text-gray-400 font-medium tracking-wide">
              {t("store.subtitle")}
            </p>
          </div>
        </div>
      </section>

      {/* Extension grid */}
      <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-16 pb-24 relative">
        <div className="max-w-6xl mx-auto">
          <StoreGrid extensions={extensionList} />
        </div>
      </div>

      <Footer />
    </main>
  );
}
