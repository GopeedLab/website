import { apiReference, docs } from "fumadocs-mdx:collections/server";
import { type InferPageType, loader } from "fumadocs-core/source";
import { lucideIconsPlugin } from "fumadocs-core/source/lucide-icons";
import { openapiPlugin } from "fumadocs-openapi/server";
import { i18n } from "@/lib/i18n";

// i18n docs source
export const source = loader({
  baseUrl: "/docs",
  source: docs.toFumadocsSource(),
  plugins: [lucideIconsPlugin()],
  i18n,
});

export const apiReferenceSource = loader({
  baseUrl: "/api-reference",
  source: apiReference.toFumadocsSource(),
  plugins: [openapiPlugin()],
  i18n,
});

export type DocumentationPage = InferPageType<typeof source>;

export function getAllPages(locale?: string) {
  return [...source.getPages(locale), ...apiReferenceSource.getPages(locale)];
}
