import { createFileRoute, Outlet } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useFumadocsLoader } from "fumadocs-core/source/client";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { DocsRootShell } from "@/components/docs/DocsRootShell";
import { SidebarFooter } from "@/components/docs/SidebarFooter";
import { baseOptions } from "@/lib/layout.shared";
import { resolveLocale } from "@/lib/seo";
import { apiReferenceSource } from "@/lib/source";

const loadApiRefLayout = createServerFn({ method: "GET" })
  .validator((lang: string | undefined) => resolveLocale(lang))
  .handler(async ({ data: locale }) => ({
    locale,
    pageTree: await apiReferenceSource.serializePageTree(
      apiReferenceSource.getPageTree(locale),
    ),
  }));

export const Route = createFileRoute("/{-$lang}/api-reference")({
  loader: ({ params }) => loadApiRefLayout({ data: params.lang }),
  staleTime: Number.POSITIVE_INFINITY,
  component: ApiRefRouteLayout,
});

function ApiRefRouteLayout() {
  const data = useFumadocsLoader(Route.useLoaderData());

  return (
    <DocsRootShell locale={data.locale}>
      <DocsLayout
        tree={data.pageTree}
        {...baseOptions(data.locale)}
        i18n
        sidebar={{ footer: <SidebarFooter /> }}
      >
        <Outlet />
      </DocsLayout>
    </DocsRootShell>
  );
}
