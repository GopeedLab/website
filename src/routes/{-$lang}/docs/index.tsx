import { createFileRoute } from "@tanstack/react-router";
import { DocsPageView } from "@/components/docs/DocsPageView";
import { docPageHead } from "@/components/docs/doc-head";
import { loadDocsPage } from "./$";

export const Route = createFileRoute("/{-$lang}/docs/")({
  loader: async ({ params }) => {
    const data = await loadDocsPage({
      data: { lang: params.lang, slugs: [] },
    });
    const { docsClientLoader } = await import("@/components/docs/DocsClients");
    await docsClientLoader.preload(data.path);
    return data;
  },
  head: ({ loaderData }) => (loaderData ? docPageHead(loaderData) : {}),
  component: DocsIndexPage,
});

function DocsIndexPage() {
  const data = Route.useLoaderData();
  return <DocsPageView data={data} />;
}
