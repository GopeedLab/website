import { getPageMarkdownUrl } from "@/lib/docs-urls";
import type { Locale } from "@/lib/i18n";
import { docsCopy } from "@/lib/i18n/docs";
import { getTranslation } from "@/lib/i18n/translations";
import { breadcrumbJsonLd, jsonLdScriptContent } from "@/lib/jsonld";
import { apiOperations, openapi } from "@/lib/openapi";
import { buildPageHead, localePrefix } from "@/lib/seo";
import type { DocumentationPage } from "@/lib/source";
import type { SerializedDocPageData } from "./DocsClients";

export async function serializeDocPage(
  page: DocumentationPage,
  locale: Locale,
  api = false,
): Promise<SerializedDocPageData> {
  const root = api ? "/api-reference" : "/docs";
  const sectionTitle = api
    ? docsCopy[locale].title
    : getTranslation(locale, "nav.docs");
  const markdownUrl = getPageMarkdownUrl(page);
  const githubUrl = api
    ? "https://github.com/GopeedLab/gopeed-js/blob/main/packages/gopeed-openapi/swagger.json"
    : `https://github.com/GopeedLab/website/blob/main/content/docs/${page.path}`;

  const breadcrumbs = [
    { name: "Gopeed", path: "/" },
    { name: sectionTitle, path: root },
  ];
  if (page.slugs.length) {
    breadcrumbs.push({ name: page.data.title, path: page.url });
  }

  const preloadedOpenAPI =
    api && page.data._openapi
      ? await openapi.preloadOpenAPIPage(page)
      : undefined;

  const legacyDestinations =
    api && page.slugs.length === 0
      ? Object.fromEntries(
          apiOperations.map((entry) => [
            `tag/${entry.operation.tags?.[0]}/${entry.method}${entry.path}`.toLowerCase(),
            `${localePrefix(locale)}/api-reference/${entry.slugs.join("/")}`,
          ]),
        )
      : undefined;

  return {
    path: page.path,
    title: page.data.title,
    description: page.data.description,
    url: page.url,
    slugs: page.slugs,
    locale,
    markdownUrl,
    githubUrl,
    breadcrumbJsonLd: jsonLdScriptContent(
      breadcrumbJsonLd(locale, breadcrumbs),
    ),
    api,
    legacyDestinations,
    preloadedOpenAPI,
  };
}

export function docPageHead(data: SerializedDocPageData) {
  const description =
    data.description || getTranslation(data.locale, "site.description");
  const siteName = getTranslation(data.locale, "site.name");
  return buildPageHead({
    locale: data.locale,
    path: data.url,
    title: `${data.title} | ${siteName}`,
    socialTitle: `${data.title} | Gopeed`,
    description,
  });
}
