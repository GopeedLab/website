import { createFileRoute } from "@tanstack/react-router";
import { Suspense } from "react";
import { apiReferenceClientLoader } from "@/components/docs/DocsClients";
import { docPageHead } from "@/components/docs/doc-head";
import { loadApiRefPage } from "./$";

export const Route = createFileRoute("/{-$lang}/api-reference/")({
  loader: async ({ params }) => {
    const data = await loadApiRefPage({
      data: { lang: params.lang, slugs: [] },
    });
    await apiReferenceClientLoader.preload(data.path);
    return data;
  },
  head: ({ loaderData }) => (loaderData ? docPageHead(loaderData) : {}),
  component: ApiRefIndexPage,
});

function ApiRefIndexPage() {
  const data = Route.useLoaderData();
  const Content = apiReferenceClientLoader.getComponent(data.path);
  return (
    <Suspense>
      <Content {...data} />
    </Suspense>
  );
}
