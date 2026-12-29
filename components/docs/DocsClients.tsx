import browserCollections from "fumadocs-mdx:collections/browser";
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  MarkdownCopyButton,
  ViewOptionsPopover,
} from "fumadocs-ui/layouts/docs/page";
import { LegacyAPIAnchor } from "@/components/docs/LegacyAPIAnchor";
import { OpenAPIPage } from "@/components/docs/OpenAPIPage";
import type { Locale } from "@/lib/i18n";
import { canonicalUrl } from "@/lib/seo";
import { getMDXComponents } from "@/mdx-components";

export interface SerializedDocPageData {
  path: string;
  title: string;
  description?: string;
  url: string;
  slugs: string[];
  locale: Locale;
  markdownUrl: string;
  githubUrl: string;
  breadcrumbJsonLd: string;
  api: boolean;
  legacyDestinations?: Record<string, string>;
  // biome-ignore lint/suspicious/noExplicitAny: Serialized preloaded OpenAPI props from fumadocs-openapi.
  preloadedOpenAPI?: Record<string, any>;
}

function DocBodyShell({
  toc,
  full,
  MDX,
  meta,
}: {
  toc: Parameters<typeof DocsPage>[0]["toc"];
  full?: boolean;
  // biome-ignore lint/suspicious/noExplicitAny: Compiled MDX React component.
  MDX: React.ComponentType<{ components?: Record<string, any> }>;
  meta: SerializedDocPageData;
}) {
  return (
    <DocsPage toc={toc} full={full} tableOfContent={{ style: "clerk" }}>
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: Structured JSON-LD safely escaped by jsonLdScriptContent.
        dangerouslySetInnerHTML={{ __html: meta.breadcrumbJsonLd }}
      />
      <DocsTitle>{meta.title}</DocsTitle>
      <DocsDescription>{meta.description}</DocsDescription>
      <div className="flex flex-wrap items-center gap-2 border-b pb-6 not-prose">
        <MarkdownCopyButton markdownUrl={meta.markdownUrl} />
        <ViewOptionsPopover
          markdownUrl={meta.markdownUrl}
          githubUrl={meta.githubUrl}
          pageUrl={canonicalUrl(meta.locale, meta.markdownUrl)}
        />
      </div>
      {meta.api && meta.slugs.length === 0 && meta.legacyDestinations && (
        <LegacyAPIAnchor destinations={meta.legacyDestinations} />
      )}
      <DocsBody>
        <MDX
          components={getMDXComponents({
            ...(meta.api
              ? {
                  // biome-ignore lint/suspicious/noExplicitAny: OpenAPIPage accepts preloaded + MDX props.
                  OpenAPIPage: (props: any) => (
                    <OpenAPIPage {...meta.preloadedOpenAPI} {...props} />
                  ),
                }
              : {}),
          })}
        />
      </DocsBody>
    </DocsPage>
  );
}

export const docsClientLoader = browserCollections.docs.createClientLoader({
  id: "gopeed-docs",
  component(loaded, props: SerializedDocPageData) {
    return (
      <DocBodyShell
        toc={loaded.toc}
        full={loaded.frontmatter.full}
        MDX={loaded.default}
        meta={props}
      />
    );
  },
});

export const apiReferenceClientLoader =
  browserCollections.apiReference.createClientLoader({
    id: "gopeed-api-reference",
    component(loaded, props: SerializedDocPageData) {
      return (
        <DocBodyShell
          toc={loaded.toc}
          full={loaded.frontmatter.full}
          MDX={loaded.default}
          meta={props}
        />
      );
    },
  });
