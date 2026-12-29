import {
  createRootRoute,
  HeadContent,
  Link,
  Outlet,
  Scripts,
  useParams,
} from "@tanstack/react-router";
import { i18nProvider } from "fumadocs-ui/i18n";
import { RootProvider } from "fumadocs-ui/provider/tanstack";
import type { ComponentProps } from "react";
import { StaticSearchDialog } from "@/components/docs/StaticSearchDialog";
import { FirebaseAnalytics } from "@/components/FirebaseAnalytics";
import { LocalePreferenceTracker } from "@/components/LocalePreferenceTracker";
import { NavigationProgress } from "@/components/NavigationProgress";
import { fumadocsTranslations } from "@/lib/i18n/fumadocs";
import { getTranslation } from "@/lib/i18n/translations";
import {
  jsonLdScriptContent,
  organizationJsonLd,
  webSiteJsonLd,
} from "@/lib/jsonld";
import { LocaleProvider } from "@/lib/locale-context";
import { resolveLocale } from "@/lib/seo";
import appCss from "@/src/styles/app.css?url";

// Zero-CPU client-side browser locale auto-detection for unprefixed English entry URLs.
// Preserves 1:1 behavior with legacy middleware.ts without invoking Cloudflare Workers on static HTML.
const LOCALE_REDIRECT_SCRIPT = `(function(){try{var p=location.pathname;if(/^\\/(en|zh|zh-TW|ru)(\\/|$)/.test(p))return;var ua=navigator.userAgent||"";if(/bot|crawl|spider|slurp|bingpreview|facebookexternalhit|lighthouse|headless|google/i.test(ua))return;var ref=document.referrer;if(ref){try{var u=new URL(ref);if(u.origin===location.origin){var m=u.pathname.match(/^\\/(zh-TW|zh|ru)(\\/|$)/);if(m){document.cookie="user-locale=en; path=/; max-age=31536000; SameSite=Lax";return;}}}catch(e){}}var ck=document.cookie.match(/(?:^|; )user-locale=([^;]+)/);var saved=ck?decodeURIComponent(ck[1]):"";var langs=["en","zh","zh-TW","ru"];var target="";if(saved&&langs.indexOf(saved)!==-1){target=saved;}else{var nav=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||""];for(var i=0;i<nav.length;i++){var code=String(nav[i]).toLowerCase();if(!code)continue;if(code==="zh-tw"||code==="zh-hk"||code==="zh-mo"||code.indexOf("zh-hant")===0){target="zh-TW";break;}if(code==="zh"||code.indexOf("zh-")===0){target="zh";break;}if(code==="ru"||code.indexOf("ru-")===0){target="ru";break;}if(code==="en"||code.indexOf("en-")===0){target="en";break;}}}if(target&&target!=="en"){location.replace("/"+target+(p==="/"?"":p)+location.search+location.hash);}}catch(e){}})();`;

function NoPrefetchFumadocsLink({
  href,
  prefetch: _prefetch,
  ...props
}: ComponentProps<"a"> & { prefetch?: boolean }) {
  if (!href || href.startsWith("#") || /^https?:\/\//i.test(href)) {
    return <a href={href} {...props} />;
  }
  return <Link to={href} preload={false} {...props} />;
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "robots", content: "index, follow" },
      {
        name: "googlebot",
        content:
          "index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/images/logo.png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  }),
  component: RootDocument,
});

function RootDocument() {
  const { lang } = useParams({ strict: false }) as { lang?: string };
  const locale = resolveLocale(lang);
  const t = (key: string) => getTranslation(locale, key);

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <HeadContent />
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: Inline pre-paint locale preference redirect.
          dangerouslySetInnerHTML={{ __html: LOCALE_REDIRECT_SCRIPT }}
        />
        <script
          type="application/ld+json"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: Escaped JSON-LD Organization + WebSite structured data.
          dangerouslySetInnerHTML={{
            __html: jsonLdScriptContent(
              organizationJsonLd(),
              webSiteJsonLd(locale),
            ),
          }}
        />
        <meta name="application-name" content={t("site.name")} />
      </head>
      <body className="font-sans antialiased">
        <NavigationProgress />
        <FirebaseAnalytics />
        <RootProvider
          components={{ Link: NoPrefetchFumadocsLink }}
          search={{ SearchDialog: StaticSearchDialog }}
          theme={{
            enabled: true,
            defaultTheme: "dark",
            attribute: "class",
            enableSystem: true,
            disableTransitionOnChange: true,
          }}
          i18n={i18nProvider(fumadocsTranslations, locale)}
        >
          <LocaleProvider locale={locale}>
            <LocalePreferenceTracker />
            <Outlet />
          </LocaleProvider>
        </RootProvider>
        <Scripts />
      </body>
    </html>
  );
}
