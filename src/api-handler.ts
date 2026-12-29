import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  extensionLocalizations,
  extensionPublicColumns,
  extensionSummaryColumns,
  extensions,
} from "@/db/schema";
import {
  formatStars,
  getLatestRelease,
  getReleaseByTag,
  getReleases,
  getRepoInfo,
} from "@/lib/cache";
import type { CloudflareWorkerEnv } from "@/lib/cloudflare-env";
import { type SitemapPage, sitemapResponse } from "@/lib/sitemap";
import { syncExtensions } from "@/lib/store/fetcher";
import { parseExtensionListParams } from "@/lib/store/list-params";
import sitemapPagesJson from "@/src/generated/sitemap-pages.json";

const SORT_FIELDS = {
  stars: extensions.stars,
  installs: extensions.installCount,
  updated: extensions.updatedAt,
} as const;

const DEFAULT_RELEASES_PAGE_SIZE = 10;
const STATIC_SITEMAP_PAGES = sitemapPagesJson as SitemapPage[];

function jsonResponse(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {},
): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "X-Robots-Tag": "noindex",
      ...init.headers,
    },
  });
}

function extractReleaseTag(filename: string): string | null {
  return (
    filename.match(
      /(?:^|-)(v[^/]+?)-(?:windows|macos|linux|android|ios|qnap)(?:[-.])/i,
    )?.[1] ?? null
  );
}

/**
 * Native Cloudflare Worker API + Sitemap dispatcher.
 * Bypasses TanStack Start / React SSR completely for 20-100x lower CPU time
 * (~0.3-2ms instead of 28-185ms on Next.js + OpenNext).
 */
export async function handleApiOrSitemapRequest(
  request: Request,
  url: URL,
  env: CloudflareWorkerEnv,
  ctx: ExecutionContext,
): Promise<Response | null> {
  if (request.method === "HEAD") {
    const getReq = new Request(request.url, {
      method: "GET",
      headers: request.headers,
    });
    const res = await handleApiOrSitemapRequest(getReq, url, env, ctx);
    if (!res) return null;
    return new Response(null, {
      status: res.status,
      statusText: res.statusText,
      headers: res.headers,
    });
  }

  const { pathname } = url;
  const method = request.method;

  // ── GET /sitemap.xml ───────────────────────────────────────────────────
  if (pathname === "/sitemap.xml" && method === "GET") {
    return withEdgeCache(
      request,
      ctx,
      `/__gopeed_cache/v1/sitemap.xml`,
      600,
      async () =>
        sitemapResponse(STATIC_SITEMAP_PAGES, async () => {
          if (!env.DB) throw new Error("D1 database not available");
          return getDb(env.DB)
            .select({
              id: extensions.id,
              updatedAt:
                sql`max(${extensions.updatedAt}, coalesce(max(${extensionLocalizations.updatedAt}), 0))`.mapWith(
                  extensions.updatedAt,
                ),
            })
            .from(extensions)
            .leftJoin(
              extensionLocalizations,
              and(
                eq(extensionLocalizations.extensionId, extensions.id),
                eq(extensionLocalizations.sourceHash, extensions.contentHash),
              ),
            )
            .groupBy(extensions.id)
            .all();
        }),
    );
  }

  if (!pathname.startsWith("/api/")) return null;

  // ── POST /api/extensions/install ───────────────────────────────────────
  if (pathname === "/api/extensions/install" && method === "POST") {
    try {
      const body = (await request.json().catch(() => null)) as {
        id?: string;
      } | null;
      const id = body?.id;
      if (!id || typeof id !== "string") {
        return jsonResponse({ error: "Missing extension id" }, { status: 400 });
      }
      if (!env.DB) {
        return jsonResponse(
          { error: "D1 database not available" },
          { status: 503 },
        );
      }
      // Direct D1 prepared statement (~0.3ms CPU vs 28ms through Next.js+Drizzle)
      await env.DB.prepare(
        "UPDATE extensions SET install_count = install_count + 1 WHERE id = ?",
      )
        .bind(id)
        .run();
      return jsonResponse({ ok: true });
    } catch (error) {
      console.error("Install tracking error:", error);
      return jsonResponse(
        { error: "Failed to track install" },
        { status: 500 },
      );
    }
  }

  // ── POST /api/extensions/sync ──────────────────────────────────────────
  if (pathname === "/api/extensions/sync" && method === "POST") {
    try {
      if (env.SYNC_SECRET) {
        const auth = request.headers.get("authorization");
        if (auth !== `Bearer ${env.SYNC_SECRET}`) {
          return jsonResponse({ error: "Unauthorized" }, { status: 401 });
        }
      }
      if (!env.DB) {
        return jsonResponse(
          { error: "D1 database not available" },
          { status: 503 },
        );
      }
      const body = (await request.json().catch(() => ({}))) as {
        token?: string;
        page?: number;
        pageSize?: number;
      };
      const token =
        typeof body.token === "string" ? body.token : env.GITHUB_TOKEN;
      const page =
        typeof body.page === "number" && body.page >= 1
          ? Math.floor(body.page)
          : 1;
      const pageSize =
        typeof body.pageSize === "number"
          ? Math.min(10, Math.max(1, Math.floor(body.pageSize)))
          : 10;

      const stats = await syncExtensions(getDb(env.DB), token, page, pageSize);
      return jsonResponse({ ok: true, stats });
    } catch (error) {
      console.error("Extension sync error:", error);
      return jsonResponse(
        { error: "Sync failed", details: String(error) },
        { status: 500 },
      );
    }
  }

  // ── GET /api/extensions ────────────────────────────────────────────────
  // Both legacy full and summary views include the public manifest object
  // (null until the next store sync).
  if (pathname === "/api/extensions" && method === "GET") {
    try {
      const { page, limit, sort, order, q, view } = parseExtensionListParams(
        url.searchParams,
      );
      const offset = (page - 1) * limit;
      const orderFn = order === "asc" ? asc : desc;

      if (!env.DB) {
        return jsonResponse(
          { error: "D1 database not available" },
          { status: 503 },
        );
      }

      const db = getDb(env.DB);
      // Use instr(lower(...)) instead of LIKE '%...%' to prevent D1/SQLite
      // "LIKE or GLOB pattern too complex" 500 errors when users paste full GitHub URLs.
      const normalizedQuery = q.toLowerCase();
      const whereClause = normalizedQuery
        ? or(
            sql`instr(lower(${extensions.title}), ${normalizedQuery}) > 0`,
            sql`instr(lower(${extensions.name}), ${normalizedQuery}) > 0`,
            sql`instr(lower(${extensions.description}), ${normalizedQuery}) > 0`,
            sql`instr(lower(${extensions.author}), ${normalizedQuery}) > 0`,
            sql`instr(lower(${extensions.repoFullName}), ${normalizedQuery}) > 0`,
            sql`instr(lower(${extensions.repoUrl}), ${normalizedQuery}) > 0`,
          )
        : undefined;

      const [{ count }] = await db
        .select({ count: sql<number>`count(*)` })
        .from(extensions)
        .where(whereClause);

      const total = Number(count);
      const totalPages = Math.ceil(total / limit);

      const selection =
        view === "summary"
          ? db.select(extensionSummaryColumns)
          : db.select(extensionPublicColumns);
      const data = await selection
        .from(extensions)
        .where(whereClause)
        .orderBy(orderFn(SORT_FIELDS[sort]), asc(extensions.id))
        .limit(limit)
        .offset(offset);

      return jsonResponse(
        {
          data,
          pagination: {
            page,
            limit,
            total,
            totalPages,
            hasNext: page < totalPages,
            hasPrev: page > 1,
          },
        },
        {
          headers: {
            "Cache-Control": "public, max-age=60, s-maxage=600",
            "CDN-Cache-Control": "public, max-age=600",
          },
        },
      );
    } catch (error) {
      console.error("GET /api/extensions error:", error);
      return jsonResponse(
        { error: "Failed to fetch extensions" },
        { status: 500 },
      );
    }
  }

  // ── GET /api/extensions/:id ────────────────────────────────────────────
  if (
    /^\/api\/extensions\/[^/]+$/.test(pathname) &&
    pathname !== "/api/extensions/install" &&
    pathname !== "/api/extensions/sync" &&
    method === "GET"
  ) {
    try {
      const rawId = pathname.slice("/api/extensions/".length);
      let id: string;
      try {
        id = decodeURIComponent(rawId);
      } catch {
        return jsonResponse({ error: "Invalid id" }, { status: 400 });
      }
      if (!id) {
        return jsonResponse({ error: "Missing id" }, { status: 400 });
      }
      if (!env.DB) {
        return jsonResponse(
          { error: "D1 database not available" },
          { status: 503 },
        );
      }
      const extension = await getDb(env.DB)
        .select(extensionPublicColumns)
        .from(extensions)
        .where(eq(extensions.id, id))
        .get();

      if (!extension) {
        return jsonResponse({ error: "Extension not found" }, { status: 404 });
      }

      return jsonResponse(extension, {
        headers: {
          "Cache-Control": "public, max-age=60, s-maxage=1800",
          "CDN-Cache-Control": "public, max-age=1800",
        },
      });
    } catch (error) {
      console.error("GET /api/extensions/[id] error:", error);
      return jsonResponse(
        { error: "Failed to fetch extension" },
        { status: 500 },
      );
    }
  }

  // ── GET /api/release ───────────────────────────────────────────────────
  if (pathname === "/api/release" && method === "GET") {
    return withEdgeCache(
      request,
      ctx,
      `/__gopeed_cache/v1/api/release`,
      1800,
      async () => {
        try {
          const data = await getLatestRelease(env.GITHUB_TOKEN);
          return jsonResponse(data, {
            headers: {
              "Cache-Control":
                "public, max-age=60, s-maxage=1800, stale-while-revalidate=3600",
              "CDN-Cache-Control":
                "public, max-age=1800, stale-while-revalidate=3600",
            },
          });
        } catch (error) {
          console.error(
            "Error fetching release:",
            error instanceof Error ? error.message : String(error),
          );
          return jsonResponse(
            { error: "Failed to fetch release" },
            { status: 500 },
          );
        }
      },
    );
  }

  // ── GET /api/releases ──────────────────────────────────────────────────
  if (pathname === "/api/releases" && method === "GET") {
    const perPageParam = url.searchParams.get("per_page");
    const perPage =
      perPageParam === null ? DEFAULT_RELEASES_PAGE_SIZE : Number(perPageParam);

    if (!Number.isInteger(perPage) || perPage < 1 || perPage > 100) {
      return jsonResponse(
        { error: "per_page must be an integer between 1 and 100" },
        { status: 400 },
      );
    }

    return withEdgeCache(
      request,
      ctx,
      `/__gopeed_cache/v1/api/releases?per_page=${perPage}`,
      1800,
      async () => {
        try {
          const data = await getReleases(perPage, env.GITHUB_TOKEN);
          return jsonResponse(data, {
            headers: {
              "Cache-Control":
                "public, max-age=60, s-maxage=1800, stale-while-revalidate=3600",
              "CDN-Cache-Control":
                "public, max-age=1800, stale-while-revalidate=3600",
            },
          });
        } catch (error) {
          console.error(
            "Error fetching releases:",
            error instanceof Error ? error.message : String(error),
          );
          return jsonResponse(
            { error: "Failed to fetch releases" },
            { status: 500 },
          );
        }
      },
    );
  }

  // ── GET /api/stars ─────────────────────────────────────────────────────
  if (pathname === "/api/stars" && method === "GET") {
    return withEdgeCache(
      request,
      ctx,
      `/__gopeed_cache/v1/api/stars`,
      1800,
      async () => {
        try {
          const repo = await getRepoInfo(env.GITHUB_TOKEN);
          return jsonResponse(
            {
              stars: repo.stargazers_count,
              forks: repo.forks_count,
              watchers: repo.watchers_count,
              formatted: formatStars(repo.stargazers_count),
            },
            {
              headers: {
                "Cache-Control":
                  "public, max-age=60, s-maxage=1800, stale-while-revalidate=3600",
                "CDN-Cache-Control":
                  "public, max-age=1800, stale-while-revalidate=3600",
              },
            },
          );
        } catch (error) {
          console.error(
            "Error fetching repo info:",
            error instanceof Error ? error.message : String(error),
          );
          return jsonResponse(
            { error: "Failed to fetch repository info" },
            { status: 500 },
          );
        }
      },
    );
  }

  // ── GET /api/download ──────────────────────────────────────────────────
  if (pathname === "/api/download" && method === "GET") {
    const tpl = url.searchParams.get("tpl");
    if (!tpl) {
      return jsonResponse({ error: "Missing tpl parameter" }, { status: 400 });
    }

    return withEdgeCache(
      request,
      ctx,
      `/__gopeed_cache/v1/api/download?tpl=${encodeURIComponent(tpl)}`,
      1800,
      async () => {
        try {
          if (tpl.includes("$version")) {
            const release = await getLatestRelease(env.GITHUB_TOKEN);
            const filename = tpl.replaceAll("$version", release.tag_name);
            const asset = release.assets.find((item) => item.name === filename);
            if (asset) {
              return new Response(null, {
                status: 302,
                headers: {
                  Location: asset.browser_download_url,
                  "Cache-Control":
                    "public, max-age=300, s-maxage=1800, stale-while-revalidate=3600",
                  "CDN-Cache-Control": "public, max-age=1800",
                  "X-Robots-Tag": "noindex",
                },
              });
            }
          } else {
            const tag = extractReleaseTag(tpl);
            const release = tag
              ? await getReleaseByTag(tag, env.GITHUB_TOKEN)
              : null;
            const asset = release?.assets.find((item) => item.name === tpl);
            if (asset) {
              return new Response(null, {
                status: 302,
                headers: {
                  Location: asset.browser_download_url,
                  "Cache-Control":
                    "public, max-age=300, s-maxage=1800, stale-while-revalidate=3600",
                  "CDN-Cache-Control": "public, max-age=1800",
                  "X-Robots-Tag": "noindex",
                },
              });
            }
          }

          return jsonResponse(
            { error: "Release asset not found" },
            { status: 404 },
          );
        } catch (error) {
          console.error(
            "Error fetching release:",
            error instanceof Error ? error.message : String(error),
          );
          return jsonResponse(
            { error: "Failed to fetch release" },
            { status: 500 },
          );
        }
      },
      { cacheStatuses: [302] },
    );
  }

  return jsonResponse({ error: "Not Found" }, { status: 404 });
}

export async function withEdgeCache(
  request: Request,
  ctx: ExecutionContext,
  cachePath: string,
  ttlSeconds: number,
  compute: () => Promise<Response>,
  options: { cacheStatuses?: number[]; browserMaxAge?: number } = {},
): Promise<Response> {
  const cache = (caches as CacheStorage & { default?: Cache }).default;
  if (!cache || request.method !== "GET") {
    return compute();
  }

  const browserMaxAge = options.browserMaxAge ?? 60;
  const clientCacheControl = `public, max-age=${browserMaxAge}, s-maxage=${ttlSeconds}, stale-while-revalidate=3600`;

  const origin = new URL(request.url).origin;
  const cacheKey = new Request(`${origin}${cachePath}`);
  const cached = await cache.match(cacheKey).catch(() => undefined);
  if (cached) {
    const res = new Response(cached.body, cached);
    res.headers.set("Cache-Control", clientCacheControl);
    res.headers.set("X-Gopeed-Cache", "HIT");
    return res;
  }

  const upstream = await compute();
  const allowedStatuses = options.cacheStatuses ?? [200];
  if (
    allowedStatuses.includes(upstream.status) &&
    !upstream.headers.has("set-cookie") &&
    !/private|no-store/i.test(upstream.headers.get("cache-control") ?? "")
  ) {
    const toStore = upstream.clone();
    toStore.headers.set("Cache-Control", `public, max-age=${ttlSeconds}`);
    toStore.headers.delete("Vary");
    ctx.waitUntil(cache.put(cacheKey, toStore).catch(() => {}));
  }

  const res = new Response(upstream.body, upstream);
  res.headers.set("X-Gopeed-Cache", "MISS");
  return res;
}
