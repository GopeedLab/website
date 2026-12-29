#!/usr/bin/env node
/**
 * Build-time generator for zero-CPU Cloudflare Workers Static Assets:
 * - public/favicon.ico & public/apple-touch-icon.png
 * - public/robots.txt & public/openapi.json
 * - public/llms.txt, public/llms-full.txt, public/{zh,zh-TW,ru}/llms*.txt
 * - public/{docs,api-reference}/**.{md,mdx} & public/{zh,zh-TW,ru}/... & public/llms.mdx/...
 * - public/api/search & public/api/search.json (Fumadocs static ZBSearch index)
 * - src/generated/app-data.json (GitHub release + stars snapshot for static home pages)
 * - src/generated/static-pages.json (prerender list for Vite/TanStack Start)
 * - src/generated/sitemap-pages.json (static page URLs for lightweight /sitemap.xml)
 */

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineI18n } from "fumadocs-core/i18n";
import { structure } from "fumadocs-core/mdx-plugins/remark-structure";
import { createI18nSearchAPI } from "fumadocs-core/search/server";
import { defaultLocale, locales } from "../lib/i18n/config.ts";
import { getOperations } from "../lib/openapi/operations.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, "..");
const publicDir = join(rootDir, "public");
const generatedDir = join(rootDir, "src/generated");
const BASE_URL = "https://gopeed.com";

const i18n = defineI18n({
  defaultLanguage: defaultLocale,
  languages: [...locales],
  hideLocale: "default-locale",
  parser: "dir",
});

function writeOut(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, "utf-8");
}

function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { data: {}, body: raw };
  const data = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    let val = line.slice(idx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      try {
        val = JSON.parse(val);
      } catch {
        val = val.slice(1, -1);
      }
    }
    data[key] = val;
  }
  return { data, body: match[2] };
}

function walkMdxFiles(dir) {
  if (!existsSync(dir)) return [];
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkMdxFiles(full));
    } else if (entry.name.endsWith(".mdx") || entry.name.endsWith(".md")) {
      results.push(full);
    }
  }
  return results.sort();
}

function canonicalUrl(locale, path) {
  const prefix = locale === defaultLocale ? "" : `/${locale}`;
  const segments = path.split("/").filter(Boolean);
  if (locales.includes(segments[0])) segments.shift();
  const normPath = segments.length > 0 ? `/${segments.join("/")}` : "/";
  const full = `${BASE_URL}${prefix}${normPath === "/" ? "" : normPath}`;
  return normPath === "/" && !prefix ? `${full}/` : full;
}

function collectSectionPages(contentDir, baseUrl) {
  const files = walkMdxFiles(contentDir);
  const pages = [];
  for (const file of files) {
    const rel = relative(contentDir, file).replace(/\\/g, "/");
    const parts = rel.split("/");
    let locale = defaultLocale;
    let slugParts = [...parts];
    if (locales.includes(parts[0]) && parts[0] !== defaultLocale) {
      locale = parts[0];
      slugParts = parts.slice(1);
    }
    const last = slugParts.pop().replace(/\.(mdx|md)$/, "");
    if (last !== "index") slugParts.push(last);

    const raw = readFileSync(file, "utf-8");
    const { data, body } = parseFrontmatter(raw);
    const localePrefix = locale === defaultLocale ? "" : `/${locale}`;
    const url = `${localePrefix}${baseUrl}${slugParts.length ? `/${slugParts.join("/")}` : ""}`;
    pages.push({
      file,
      rel,
      locale,
      slugs: slugParts,
      url,
      title: String(data.title || slugParts.at(-1) || "Documentation"),
      description: data.description ? String(data.description) : undefined,
      body,
      isApi: baseUrl === "/api-reference",
    });
  }
  return pages;
}

function buildApiMarkdown(swagger, operations, slugs) {
  const entry = operations.find((op) => op.slugs.join("/") === slugs.join("/"));
  if (!entry) return undefined;
  const fragment = {
    openapi: swagger.openapi,
    info: {
      title: swagger.info?.title ?? "Gopeed API",
      version: swagger.info?.version ?? "v1",
    },
    servers: swagger.servers,
    paths: {
      [entry.path]: {
        parameters: entry.parameters,
        [entry.method]: entry.operation,
      },
    },
    components: {
      securitySchemes: swagger.components?.securitySchemes,
    },
  };
  const seen = new Set();
  function collectRefs(value) {
    if (!value || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value)) {
      if (
        key !== "$ref" ||
        typeof child !== "string" ||
        !child.startsWith("#/components/")
      ) {
        collectRefs(child);
        continue;
      }
      if (seen.has(child)) continue;
      seen.add(child);
      const [, , section, name] = child
        .split("/")
        .map((part) => part.replace(/~1/g, "/").replace(/~0/g, "~"));
      const referenced = swagger.components?.[section]?.[name];
      if (!referenced) continue;
      fragment.components[section] ??= {};
      fragment.components[section][name] = referenced;
      collectRefs(referenced);
    }
  }
  collectRefs(fragment);
  return `${entry.method.toUpperCase()} ${entry.path}\n\n${entry.operation.description ?? ""}\n\n## OpenAPI\n\n\`\`\`json\n${JSON.stringify(fragment, null, 2)}\n\`\`\``;
}

async function generateAppDataSnapshot() {
  const snapshotPath = join(generatedDir, "app-data.json");
  let fallback = {
    version: "",
    stars: "",
    starsCount: 0,
    releaseAssets: [],
  };
  if (existsSync(snapshotPath)) {
    try {
      fallback = JSON.parse(readFileSync(snapshotPath, "utf-8"));
    } catch {
      // ignore corrupted snapshot
    }
  }

  const headers = {
    Accept: "application/vnd.github.v3+json",
    "User-Agent": "Gopeed-Website-Build",
  };
  if (process.env.GITHUB_TOKEN?.trim()) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN.trim()}`;
  }

  try {
    const [relRes, repoRes] = await Promise.all([
      fetch("https://api.github.com/repos/GopeedLab/gopeed/releases/latest", {
        headers,
        signal: AbortSignal.timeout(10_000),
      }),
      fetch("https://api.github.com/repos/GopeedLab/gopeed", {
        headers,
        signal: AbortSignal.timeout(10_000),
      }),
    ]);

    if (relRes.ok && repoRes.ok) {
      const release = await relRes.json();
      const repo = await repoRes.json();
      const starsCount = repo.stargazers_count ?? 0;
      const snapshot = {
        version: release.tag_name ?? fallback.version,
        stars:
          starsCount >= 1000
            ? `${(starsCount / 1000).toFixed(1)}k`
            : String(starsCount || fallback.stars),
        starsCount,
        releaseAssets: (release.assets ?? []).map((a) => ({
          name: a.name,
          browser_download_url: a.browser_download_url,
          size: a.size,
        })),
      };
      writeOut(snapshotPath, JSON.stringify(snapshot, null, 2));
      console.log(
        `[static] Saved app-data snapshot (${snapshot.version}, ${snapshot.stars} stars, ${snapshot.releaseAssets.length} assets)`,
      );
      return;
    }
    console.warn(
      `[static] GitHub snapshot fetch returned ${relRes.status}/${repoRes.status}, trying gopeed.com API fallback`,
    );
    const [apiRel, apiStars] = await Promise.all([
      fetch("https://gopeed.com/api/release", {
        signal: AbortSignal.timeout(10_000),
      }),
      fetch("https://gopeed.com/api/stars", {
        signal: AbortSignal.timeout(10_000),
      }),
    ]);
    if (apiRel.ok && apiStars.ok) {
      const release = await apiRel.json();
      const starsData = await apiStars.json();
      const snapshot = {
        version: release.tag_name ?? fallback.version,
        stars: starsData.formatted ?? fallback.stars,
        starsCount: starsData.stars ?? fallback.starsCount,
        releaseAssets: (release.assets ?? []).map((a) => ({
          name: a.name,
          browser_download_url: a.browser_download_url,
          size: a.size,
        })),
      };
      writeOut(snapshotPath, JSON.stringify(snapshot, null, 2));
      console.log(
        `[static] Saved app-data snapshot from gopeed.com (${snapshot.version}, ${snapshot.stars} stars, ${snapshot.releaseAssets.length} assets)`,
      );
      return;
    }
  } catch (err) {
    console.warn(`[static] GitHub snapshot fetch failed, using fallback:`, err);
  }

  writeOut(snapshotPath, JSON.stringify(fallback, null, 2));
}

async function main() {
  mkdirSync(generatedDir, { recursive: true });

  // 1. Static icons (stops 1,280 Worker hits/day on /favicon.ico & /apple-touch-icon.png)
  const logoPath = join(publicDir, "images/logo.png");
  if (existsSync(logoPath)) {
    copyFileSync(logoPath, join(publicDir, "favicon.ico"));
    copyFileSync(logoPath, join(publicDir, "apple-touch-icon.png"));
  }

  // 2. robots.txt (1:1 match with legacy app/robots.ts)
  writeOut(
    join(publicDir, "robots.txt"),
    `User-Agent: *\nAllow: /\nDisallow: /api/\n\nHost: ${BASE_URL}\nSitemap: ${BASE_URL}/sitemap.xml\n`,
  );

  // 3. openapi.json
  const swaggerPath = join(rootDir, "lib/openapi/swagger.json");
  const swagger = JSON.parse(readFileSync(swaggerPath, "utf-8"));
  const operations = getOperations(swagger);
  writeOut(join(publicDir, "openapi.json"), JSON.stringify(swagger));

  // 4. Collect all Docs + API Reference pages
  const docPages = collectSectionPages(join(rootDir, "content/docs"), "/docs");
  const apiPages = collectSectionPages(
    join(rootDir, "content/api-reference"),
    "/api-reference",
  );
  const allPages = [...docPages, ...apiPages];

  // 5. Generate prerender path list + sitemap page list
  const staticHtmlPaths = [
    ...locales.map((l) => (l === defaultLocale ? "/" : `/${l}`)),
    ...allPages.map((p) => p.url),
  ];
  writeOut(
    join(generatedDir, "static-pages.json"),
    JSON.stringify(staticHtmlPaths, null, 2),
  );
  writeOut(
    join(generatedDir, "sitemap-pages.json"),
    JSON.stringify(
      allPages.map((p) => ({ url: p.url, locale: p.locale })),
      null,
      2,
    ),
  );

  // 6. Generate per-page .md/.mdx + llms.mdx/* + llms.txt + llms-full.txt static files
  const byLocale = Object.fromEntries(locales.map((l) => [l, []]));
  for (const page of allPages) {
    const content =
      (page.isApi
        ? buildApiMarkdown(swagger, operations, page.slugs)
        : undefined) ?? page.body.trim();
    const rendered = `# ${page.title}\n\nSource: ${canonicalUrl(page.locale, page.url)}\n\n${content}`;
    byLocale[page.locale].push({ page, rendered });

    const section = page.isApi ? "api-reference" : "docs";
    const slugSuffix = page.slugs.length === 0 ? "index" : page.slugs.join("/");
    const localeDir = page.locale === defaultLocale ? "" : page.locale;

    for (const ext of ["md", "mdx"]) {
      // Public URL: /{section}/{slug}.md(x) and /{lang}/{section}/{slug}.md(x)
      writeOut(
        join(publicDir, localeDir, section, `${slugSuffix}.${ext}`),
        rendered,
      );
    }
    // Legacy /llms.mdx/{lang}/{section}/{slug} route
    writeOut(
      join(publicDir, "llms.mdx", page.locale, section, slugSuffix),
      rendered,
    );
    if (page.locale === defaultLocale && !page.isApi) {
      writeOut(join(publicDir, "llms.mdx", "docs", slugSuffix), rendered);
    }
  }

  for (const locale of locales) {
    const entries = byLocale[locale];
    const indexText = [
      "# Documentation",
      "",
      ...entries.map(
        ({ page }) =>
          `- [${page.title}](${canonicalUrl(locale, page.url)})${page.description ? `: ${page.description}` : ""}`,
      ),
    ].join("\n");
    const fullText = entries.map(({ rendered }) => rendered).join("\n\n");

    if (locale === defaultLocale) {
      writeOut(join(publicDir, "llms.txt"), indexText);
      writeOut(join(publicDir, "llms-full.txt"), fullText);
    }
    writeOut(join(publicDir, locale, "llms.txt"), indexText);
    writeOut(join(publicDir, locale, "llms-full.txt"), fullText);
  }

  // 7. Generate Fumadocs static ZBSearch index -> public/api/search & public/api/search.json
  const searchServer = createI18nSearchAPI("advanced", {
    i18n,
    indexes: allPages.map((page) => {
      const structuredData = structure(page.body);
      const apiOp = page.isApi
        ? operations.find((op) => op.slugs.join("/") === page.slugs.join("/"))
        : undefined;
      return {
        id: page.url,
        locale: page.locale,
        title: page.title,
        description: page.description,
        url: page.url,
        structuredData: {
          ...structuredData,
          contents: [
            ...structuredData.contents,
            ...(apiOp
              ? [
                  {
                    heading: undefined,
                    content: `${apiOp.method.toUpperCase()} ${apiOp.path} ${apiOp.operation.operationId}\n${JSON.stringify({ parameters: apiOp.operation.parameters, requestBody: apiOp.operation.requestBody })}`,
                  },
                ]
              : []),
          ],
        },
      };
    }),
  });
  const searchResponse = await searchServer.staticGET();
  const searchJson = await searchResponse.text();
  writeOut(join(publicDir, "api/search"), searchJson);

  // 8. Build-time GitHub app data snapshot
  await generateAppDataSnapshot();

  console.log(
    `[static] Generated ${staticHtmlPaths.length} prerender routes, ${allPages.length} markdown exports, and ${(searchJson.length / 1024).toFixed(1)} KB static search index`,
  );
}

main().catch((err) => {
  console.error("[static] fatal:", err);
  process.exit(1);
});
