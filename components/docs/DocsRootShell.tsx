import { i18nProvider } from "fumadocs-ui/i18n";
import { RootProvider } from "fumadocs-ui/provider/tanstack";
import type { ComponentProps, ReactNode } from "react";
import { StaticSearchDialog } from "@/components/docs/StaticSearchDialog";
import type { Locale } from "@/lib/i18n";
import { fumadocsTranslations } from "@/lib/i18n/fumadocs";

/**
 * Use native <a> navigation inside pre-rendered docs/API pages so page clicks
 * hit 0-CPU Cloudflare Static Assets instead of invoking Worker /_serverFn calls.
 */
function StaticAssetLink({
  href,
  prefetch: _prefetch,
  ...props
}: ComponentProps<"a"> & { prefetch?: boolean }) {
  return <a href={href} {...props} />;
}

export function DocsRootShell({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  return (
    <RootProvider
      components={{ Link: StaticAssetLink }}
      search={{ SearchDialog: StaticSearchDialog }}
      theme={{ enabled: false }}
      i18n={i18nProvider(fumadocsTranslations, locale)}
    >
      {children}
    </RootProvider>
  );
}
