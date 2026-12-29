import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { Suspense } from "react";
import { serializeDocPage } from "@/components/docs/ContentPage";
import { docsClientLoader } from "@/components/docs/DocsClients";
import { docPageHead } from "@/components/docs/doc-head";
import { resolveLocale } from "@/lib/seo";
import { source } from "@/lib/source";

export const loadDocsPage = createServerFn({ method: "GET" })
  .validator((input: { lang?: string; slugs: string[] }) => ({
    locale: resolveLocale(input.lang),
    slugs: input.slugs,
  }))
  .handler(async ({ data }) => {
    const page = source.getPage(
      data.slugs.length > 0 ? data.slugs : undefined,
      data.locale,
    );
    if (!page) throw notFound();
    return serializeDocPage(page, data.locale, false);
  });

export const Route = createFileRoute("/{-$lang}/docs/$")({
  loader: async ({ params }) => {
    const slugs = params._splat ? params._splat.split("/").filter(Boolean) : [];
    const data = await loadDocsPage({ data: { lang: params.lang, slugs } });
    await docsClientLoader.preload(data.path);
    return data;
  },
  head: ({ loaderData }) => (loaderData ? docPageHead(loaderData) : {}),
  component: DocsCatchAllPage,
});

function DocsCatchAllPage() {
  const data = Route.useLoaderData();
  const Content = docsClientLoader.getComponent(data.path);
  return (
    <Suspense>
      <Content {...data} />
    </Suspense>
  );
}
