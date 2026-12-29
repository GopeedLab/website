import { homeScreenshotBase } from "@/lib/home-screenshot";
import { defaultLocale, type Locale, locales } from "@/lib/i18n";

export const BASE_URL = "https://gopeed.com";

export function localePrefix(locale: Locale | string): string {
  return locale === defaultLocale ? "" : `/${locale}`;
}

export function resolveLocale(lang?: string): Locale {
  if (lang && locales.includes(lang as Locale)) {
    return lang as Locale;
  }
  return defaultLocale;
}

export function canonicalUrl(
  locale: Locale | string,
  path: string = "/",
): string {
  const prefix = localePrefix(locale);
  const segments = path.split("/").filter(Boolean);
  if (locales.some((item) => item === segments[0])) segments.shift();
  const normPath = segments.length > 0 ? `/${segments.join("/")}` : "/";
  const full = `${BASE_URL}${prefix}${normPath === "/" ? "" : normPath}`;
  return normPath === "/" && !prefix ? `${full}/` : full;
}

export function hreflangAlternates(path: string = "/"): Record<string, string> {
  const map: Record<string, string> = {};
  for (const locale of locales) {
    map[locale] = canonicalUrl(locale, path);
  }
  map["x-default"] = canonicalUrl(defaultLocale, path);
  return map;
}

const openGraphLocale: Record<Locale, string> = {
  en: "en_US",
  zh: "zh_CN",
  "zh-TW": "zh_TW",
  ru: "ru_RU",
};

export interface PageHeadOptions {
  locale: Locale;
  path: string;
  title: string;
  socialTitle?: string;
  description: string;
  keywords?: string;
  image?: string;
}

export function buildPageHead({
  locale,
  path,
  title,
  socialTitle = title,
  description,
  keywords,
  image = `${BASE_URL}${homeScreenshotBase(locale)}-light.png`,
}: PageHeadOptions) {
  const canonical = canonicalUrl(locale, path);
  const alternates = hreflangAlternates(path);

  const meta: Array<Record<string, string | undefined>> = [
    { title },
    { name: "description", content: description },
    ...(keywords ? [{ name: "keywords", content: keywords }] : []),
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: "Gopeed" },
    { property: "og:title", content: socialTitle },
    { property: "og:description", content: description },
    { property: "og:url", content: canonical },
    { property: "og:locale", content: openGraphLocale[locale] },
    { property: "og:image", content: image },
    { property: "og:image:alt", content: socialTitle },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: socialTitle },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: image },
  ];

  const links = [
    { rel: "canonical", href: canonical },
    ...Object.entries(alternates).map(([hrefLang, href]) => ({
      rel: "alternate",
      hrefLang,
      href,
    })),
  ];

  return { meta, links };
}
