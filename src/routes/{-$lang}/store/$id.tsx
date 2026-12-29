import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { DocsBody } from "fumadocs-ui/layouts/docs/page";
import { Footer } from "@/components/home/Footer";
import { Navbar } from "@/components/home/Navbar";
import {
  ExtensionDetailClient,
  type ExtensionDetailTranslations,
} from "@/components/store/ExtensionDetailClient";
import { renderReadmeHtml } from "@/components/store/ReadmeRenderer";
import { toExtensionSummary } from "@/db/schema";
import type { AppData } from "@/lib/data";
import { i18n } from "@/lib/i18n";
import { getTranslation } from "@/lib/i18n/translations";
import { breadcrumbJsonLd, jsonLdScriptContent } from "@/lib/jsonld";
import { buildPageHead, canonicalUrl, resolveLocale } from "@/lib/seo";
import { getStoreExtension } from "@/lib/store/data";
import appDataSnapshot from "@/src/generated/app-data.json";

const appData = appDataSnapshot as AppData;

const loadStoreDetail = createServerFn({ method: "GET" })
  .validator((input: { lang?: string; id: string }) => ({
    locale: resolveLocale(input.lang),
    id: decodeURIComponent(input.id),
  }))
  .handler(async ({ data }) => {
    const extension = await getStoreExtension(data.id, data.locale);
    if (!extension) throw notFound();

    const tr = (key: string) => getTranslation(data.locale, key);
    const displayTitle = extension.title || extension.name;
    const seoTitle = extension.seoTitle || extension.title || extension.name;
    const authorName = extension.author || extension.repoFullName.split("/")[0];
    const seoDesc =
      extension.seoDescription ||
      extension.description ||
      `${seoTitle} by ${authorName} — Gopeed Extension`;

    const translations: ExtensionDetailTranslations = {
      back: tr("store.detail.back"),
      summary: tr("store.detail.summary"),
      readme: tr("store.detail.readme"),
      noReadme: tr("store.detail.noReadme"),
      installs: tr("store.detail.installs"),
      stars: tr("store.detail.stars"),
      author: tr("store.detail.author"),
      updated: tr("store.detail.updated"),
      install: tr("store.detail.install"),
      copied: tr("store.detail.copied"),
      copyUrl: tr("store.detail.copyUrl"),
      viewSource: tr("store.detail.viewSource"),
      installFailed: tr("store.detail.installFailed"),
    };

    const jsonLd = jsonLdScriptContent(
      breadcrumbJsonLd(data.locale, [
        { name: "Gopeed", path: "/" },
        { name: tr("store.title"), path: "/store" },
        {
          name: displayTitle,
          path: `/store/${encodeURIComponent(data.id)}`,
        },
      ]),
      {
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: extension.seoTitle || displayTitle,
        description: extension.seoDescription || extension.description,
        inLanguage: data.locale,
        url: canonicalUrl(data.locale, `/store/${encodeURIComponent(data.id)}`),
        mainEntity: {
          "@type": "SoftwareApplication",
          name: displayTitle,
          softwareVersion: extension.version,
          softwareRequirements: "Gopeed",
          applicationCategory: "UtilitiesApplication",
          author: {
            "@type": "Person",
            name: authorName,
          },
          url: extension.repoUrl,
        },
      },
    );

    return {
      id: data.id,
      locale: data.locale,
      summary: toExtensionSummary(extension),
      seoTitle: extension.seoTitle,
      seoDescription: extension.seoDescription,
      metaTitle: seoTitle,
      metaDescription: seoDesc,
      icon: extension.icon || undefined,
      readmeHtml: extension.readme ? renderReadmeHtml(extension.readme) : null,
      translations,
      jsonLd,
    };
  });

export const Route = createFileRoute("/{-$lang}/store/$id")({
  loader: ({ params }) =>
    loadStoreDetail({ data: { lang: params.lang, id: params.id } }),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const siteName = getTranslation(loaderData.locale, "site.name");
    return buildPageHead({
      locale: loaderData.locale,
      path: `/store/${encodeURIComponent(loaderData.id)}`,
      title: `${loaderData.metaTitle} | ${siteName}`,
      socialTitle: `${loaderData.metaTitle} | Gopeed`,
      description: loaderData.metaDescription,
      image: loaderData.icon,
    });
  },
  component: ExtensionDetailPage,
});

function ExtensionDetailPage() {
  const data = Route.useLoaderData();
  const storeHref =
    data.locale === i18n.defaultLanguage ? "/store" : `/${data.locale}/store`;

  const readmeNode = data.readmeHtml ? (
    <DocsBody>
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: Sanitized Markdown HTML generated server-side. */}
      <div dangerouslySetInnerHTML={{ __html: data.readmeHtml }} />
    </DocsBody>
  ) : null;

  return (
    <main className="min-h-screen stable-vh overflow-x-clip bg-white dark:bg-[#0A0A0A] text-gray-900 dark:text-gray-100 relative">
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: Escaped JSON-LD structured data.
        dangerouslySetInnerHTML={{ __html: data.jsonLd }}
      />
      <Navbar version={appData.version} stars={appData.stars} />
      <ExtensionDetailClient
        extension={data.summary}
        seoTitle={data.seoTitle}
        seoDescription={data.seoDescription}
        storeHref={storeHref}
        translations={data.translations}
        readmeNode={readmeNode}
      />
      <Footer />
    </main>
  );
}
