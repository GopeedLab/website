import handler from "@tanstack/react-start/server-entry";
import { withPublicApiCors } from "@/lib/api-cors";
import type { CloudflareWorkerEnv } from "@/lib/cloudflare-env";
import { i18n } from "@/lib/i18n";
import type { ExtensionAi } from "@/lib/store/content";
import { runScheduledExtensionSync } from "@/lib/store/cron";
import { withExtensionResponseCache } from "@/lib/store/response-cache";
import staticPagesJson from "@/src/generated/static-pages.json";
import { handleApiOrSitemapRequest, withEdgeCache } from "./api-handler";

const STATIC_PAGE_SET = new Set<string>(staticPagesJson as string[]);

function normalizeLocaleSegment(segment: string | undefined) {
  if (!segment) return undefined;
  if (/^zh-cn$/i.test(segment)) return "zh";
  return i18n.languages.find((locale) => locale === segment);
}

/**
 * Ultra-fast edge redirects (<0.05ms CPU) matching legacy next.config.mjs + middleware.ts 1:1.
 */
function handleEdgeRedirects(url: URL): Response | null {
  const hostname = url.hostname.toLowerCase();
  if (hostname === "www.gopeed.com") {
    const target = new URL(url.href);
    target.hostname = "gopeed.com";
    return Response.redirect(target.href, 301);
  }

  const { pathname } = url;

  if (pathname === "/privacy/chromewebstore") {
    return Response.redirect(
      new URL("/privacy/chromewebstore.html", url.origin).href,
      301,
    );
  }

  // Legacy OpenAPI doc redirects
  const openapiMd = pathname.match(
    /^(?:\/(en|zh|zh-TW|ru))?\/docs\/openapi\.(md|mdx)$/,
  );
  if (openapiMd) {
    const langPrefix =
      openapiMd[1] && openapiMd[1] !== i18n.defaultLanguage
        ? `/${openapiMd[1]}`
        : "";
    return Response.redirect(
      new URL(`${langPrefix}/api-reference/index.${openapiMd[2]}`, url.origin)
        .href,
      301,
    );
  }

  const openapiSub = pathname.match(
    /^(?:\/(en|zh|zh-TW|ru))?\/docs\/openapi(?:\/(.*))?$/,
  );
  if (openapiSub) {
    const langPrefix =
      openapiSub[1] && openapiSub[1] !== i18n.defaultLanguage
        ? `/${openapiSub[1]}`
        : "";
    const rest = openapiSub[2] ? `/${openapiSub[2]}` : "";
    return Response.redirect(
      new URL(`${langPrefix}/api-reference${rest}`, url.origin).href,
      301,
    );
  }

  // Repair double-encoded `%2540` in store detail URLs (fixes crawler 404s)
  if (/^(?:\/(?:zh|zh-TW|ru))?\/store\/[^/]*%2540/i.test(pathname)) {
    const fixed = new URL(url.href);
    fixed.pathname = pathname.replace(/%2540/gi, "%40");
    return Response.redirect(fixed.href, 301);
  }

  // Repair locale prefixes: /en/* -> /*, /zh-CN/* -> /zh/*, /ru/zh/docs -> /ru/docs
  const segments = pathname.split("/").filter(Boolean);
  const explicitLocale = normalizeLocaleSegment(segments[0]);
  let prefixLength = 0;
  while (normalizeLocaleSegment(segments[prefixLength])) prefixLength++;

  if (
    explicitLocale &&
    (prefixLength > 1 ||
      explicitLocale === i18n.defaultLanguage ||
      segments[0] !== explicitLocale)
  ) {
    const target = new URL(url.href);
    const contentPath = segments.slice(prefixLength).join("/");
    target.pathname =
      (explicitLocale === i18n.defaultLanguage ? "" : `/${explicitLocale}`) +
        (contentPath ? `/${contentPath}` : "") || "/";

    const headers = new Headers({ Location: target.href });
    if (explicitLocale === i18n.defaultLanguage) {
      // Explicit English choice from docs switcher (/en/*) saves user preference.
      headers.set("Cache-Control", "private, no-store");
      headers.set(
        "Set-Cookie",
        "user-locale=en; Path=/; Max-Age=31536000; SameSite=Lax",
      );
    }
    return new Response(null, { status: 301, headers });
  }

  return null;
}

/**
 * Determine if a dynamic (non-static-asset) path belongs to a real app route.
 * Rejects bot vulnerability probes (.git, wp-content, *.php) AND non-existent
 * static subpaths (e.g. /docs/apple-touch-icon.png) in ~0.05ms instead of
 * invoking TanStack Start SSR (~53-84ms previously).
 */
function isValidAppPath(pathname: string): boolean {
  if (pathname.startsWith("/_serverFn")) return true;
  const trimmed = pathname.replace(/\/+$/, "") || "/";
  if (STATIC_PAGE_SET.has(trimmed)) return true;
  if (/^(?:\/(zh|zh-TW|ru))?\/store(\/[^/]+)?$/.test(trimmed)) {
    return true;
  }
  return false;
}

function storePageCachePolicy(
  request: Request,
  url: URL,
): { key: string; ttl: number } | null {
  if (request.method !== "GET" || url.searchParams.size > 0) return null;
  const trimmed = url.pathname.replace(/\/+$/, "") || "/";
  if (/^(?:\/(zh|zh-TW|ru))?\/store$/.test(trimmed)) {
    return { key: `/__gopeed_page_cache/v1${trimmed}`, ttl: 600 };
  }
  if (/^(?:\/(zh|zh-TW|ru))?\/store\/[^/]+$/.test(trimmed)) {
    return { key: `/__gopeed_page_cache/v1${trimmed}`, ttl: 1800 };
  }
  return null;
}

export default {
  async fetch(
    request: Request,
    env: CloudflareWorkerEnv,
    ctx: ExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);

    // 1. Instant edge redirects (<0.05ms CPU)
    const redirect = handleEdgeRedirects(url);
    if (redirect) return redirect;

    // 2. Native APIs & Sitemap with CORS + edge response cache
    if (url.pathname.startsWith("/api/") || url.pathname === "/sitemap.xml") {
      return withPublicApiCors(request, () =>
        withExtensionResponseCache(
          request,
          ctx,
          async () => {
            const response = await handleApiOrSitemapRequest(
              request,
              url,
              env,
              ctx,
            );
            return response ?? new Response("Not Found", { status: 404 });
          },
          (caches as CacheStorage & { default: Cache }).default,
        ),
      );
    }

    // 3. Fast 404 reject for scanner/bot paths (~0.05ms vs 34ms SSR 404)
    if (!isValidAppPath(url.pathname)) {
      return new Response("Not Found", {
        status: 404,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "public, max-age=60, s-maxage=300",
        },
      });
    }

    // 4. Edge-cached Store SSR pages (10 min list / 30 min detail)
    const storeCache = storePageCachePolicy(request, url);
    if (storeCache) {
      return withEdgeCache(
        request,
        ctx,
        storeCache.key,
        storeCache.ttl,
        async () => {
          const response = await handler.fetch(request);
          if (response.status === 200) {
            const headers = new Headers(response.headers);
            headers.set(
              "Cache-Control",
              `public, max-age=60, s-maxage=${storeCache.ttl}, stale-while-revalidate=3600`,
            );
            headers.set(
              "CDN-Cache-Control",
              `public, max-age=${storeCache.ttl}, stale-while-revalidate=3600`,
            );
            return new Response(response.body, {
              status: response.status,
              statusText: response.statusText,
              headers,
            });
          }
          return response;
        },
      );
    }

    // 5. Fallback to TanStack Start SSR handler (e.g. _serverFn or dev mode)
    return handler.fetch(request);
  },

  async scheduled(_event: ScheduledEvent, env: CloudflareWorkerEnv) {
    if (!env.DB) {
      throw new Error("D1 database binding DB is not configured");
    }
    await runScheduledExtensionSync({
      DB: env.DB,
      GITHUB_TOKEN: env.GITHUB_TOKEN,
      AI: env.AI as ExtensionAi,
    });
  },
};
