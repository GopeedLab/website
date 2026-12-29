import { createFileRoute, Outlet } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useFumadocsLoader } from "fumadocs-core/source/client";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { DocsRootShell } from "@/components/docs/DocsRootShell";
import { SidebarFooter } from "@/components/docs/SidebarFooter";
import { baseOptions } from "@/lib/layout.shared";
import { resolveLocale } from "@/lib/seo";
import { source } from "@/lib/source";

const loadDocsLayout = createServerFn({ method: "GET" })
  .validator((lang: string | undefined) => resolveLocale(lang))
  .handler(async ({ data: locale }) => ({
    locale,
    pageTree: await source.serializePageTree(source.getPageTree(locale)),
  }));

export const Route = createFileRoute("/{-$lang}/docs")({
  loader: ({ params }) => loadDocsLayout({ data: params.lang }),
  staleTime: Number.POSITIVE_INFINITY,
  component: DocsRouteLayout,
});

function DocsRouteLayout() {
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
