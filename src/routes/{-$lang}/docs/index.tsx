import { createFileRoute } from "@tanstack/react-router";
import { Suspense } from "react";
import { docsClientLoader } from "@/components/docs/DocsClients";
import { docPageHead } from "@/components/docs/doc-head";
import { loadDocsPage } from "./$";

export const Route = createFileRoute("/{-$lang}/docs/")({
  loader: async ({ params }) => {
    const data = await loadDocsPage({
      data: { lang: params.lang, slugs: [] },
    });
    await docsClientLoader.preload(data.path);
    return data;
  },
  head: ({ loaderData }) => (loaderData ? docPageHead(loaderData) : {}),
  component: DocsIndexPage,
});

function DocsIndexPage() {
  const data = Route.useLoaderData();
  const Content = docsClientLoader.getComponent(data.path);
  return (
    <Suspense>
      <Content {...data} />
    </Suspense>
  );
}
