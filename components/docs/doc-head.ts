import { getTranslation } from "@/lib/i18n/translations";
import { buildPageHead } from "@/lib/seo";
import type { SerializedDocPageData } from "./DocsClients";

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
