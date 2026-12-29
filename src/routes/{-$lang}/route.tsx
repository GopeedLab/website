import { createFileRoute, notFound, Outlet } from "@tanstack/react-router";
import { type Locale, locales } from "@/lib/i18n";

export const Route = createFileRoute("/{-$lang}")({
  beforeLoad: ({ params }) => {
    if (params.lang !== undefined && !locales.includes(params.lang as Locale)) {
      throw notFound();
    }
  },
  component: LocaleOutlet,
});

function LocaleOutlet() {
  return <Outlet />;
}
