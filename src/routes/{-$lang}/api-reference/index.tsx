import { createFileRoute } from "@tanstack/react-router";
import { ApiReferencePageView } from "@/components/docs/DocsPageView";
import { docPageHead } from "@/components/docs/doc-head";
import { loadApiRefPage } from "./$";

export const Route = createFileRoute("/{-$lang}/api-reference/")({
  loader: async ({ params }) => {
    const data = await loadApiRefPage({
      data: { lang: params.lang, slugs: [] },
    });
    const { apiReferenceClientLoader } = await import(
      "@/components/docs/DocsClients"
    );
    await apiReferenceClientLoader.preload(data.path);
    return data;
  },
  head: ({ loaderData }) => (loaderData ? docPageHead(loaderData) : {}),
  component: ApiRefIndexPage,
});

function ApiRefIndexPage() {
  const data = Route.useLoaderData();
  return <ApiReferencePageView data={data} />;
}
