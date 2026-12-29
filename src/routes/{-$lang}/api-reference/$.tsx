import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { serializeDocPage } from "@/components/docs/ContentPage";
import { ApiReferencePageView } from "@/components/docs/DocsPageView";
import { docPageHead } from "@/components/docs/doc-head";
import { resolveLocale } from "@/lib/seo";
import { apiReferenceSource } from "@/lib/source";

export const loadApiRefPage = createServerFn({ method: "GET" })
  .validator((input: { lang?: string; slugs: string[] }) => ({
    locale: resolveLocale(input.lang),
    slugs: input.slugs,
  }))
  .handler(async ({ data }) => {
    const page = apiReferenceSource.getPage(
      data.slugs.length > 0 ? data.slugs : undefined,
      data.locale,
    );
    if (!page) throw notFound();
    return serializeDocPage(page, data.locale, true);
  });

export const Route = createFileRoute("/{-$lang}/api-reference/$")({
  loader: async ({ params }) => {
    const slugs = params._splat ? params._splat.split("/").filter(Boolean) : [];
    const data = await loadApiRefPage({ data: { lang: params.lang, slugs } });
    const { apiReferenceClientLoader } = await import(
      "@/components/docs/DocsClients"
    );
    await apiReferenceClientLoader.preload(data.path);
    return data;
  },
  head: ({ loaderData }) => (loaderData ? docPageHead(loaderData) : {}),
  component: ApiRefCatchAllPage,
});

function ApiRefCatchAllPage() {
  const data = Route.useLoaderData();
  return <ApiReferencePageView data={data} />;
}
