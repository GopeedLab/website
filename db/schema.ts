import {
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import { locales } from "@/lib/i18n/config";

/**
 * Extensions table - stores parsed gopeed extension metadata
 * One row per extension (a single git repo can have multiple extensions via subdirectory)
 */
export const extensions = sqliteTable("extensions", {
  // Unique identifier: "<author>@<name>" from manifest.json
  // e.g. "monkeyWie@gopeed-extension-bilibili"
  // Falls back to repo owner if manifest author is absent.
  id: text("id").primaryKey(),

  // Git repo info
  repoFullName: text("repo_full_name").notNull(), // e.g. "monkeyWie/gopeed-extension-bilibili"
  repoUrl: text("repo_url").notNull(), // e.g. "https://github.com/monkeyWie/gopeed-extension-bilibili"
  directory: text("directory"), // subdirectory within the repo (null if root)

  // Commit-based cache key
  commitSha: text("commit_sha"), // last commit SHA used when fetching, for cache busting

  manifest: text("manifest", { mode: "json" }).$type<Record<string, unknown>>(),
  // Extension manifest fields (from manifest.json)
  name: text("name").notNull(),
  author: text("author").notNull().default(""),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  icon: text("icon"), // resolved absolute URL to icon image
  version: text("version").notNull().default("0.0.0"),
  homepage: text("homepage"),

  // README content (raw markdown, with relative image paths resolved to absolute URLs)
  readme: text("readme"),
  contentHash: text("content_hash"),

  // Stats
  installCount: integer("install_count").notNull().default(0),

  // GitHub metadata
  stars: integer("stars").notNull().default(0),
  topics: text("topics").notNull().default("[]"), // JSON array of strings

  // Timestamps
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const extensionLocalizations = sqliteTable(
  "extension_localizations",
  {
    extensionId: text("extension_id")
      .notNull()
      .references(() => extensions.id, { onDelete: "cascade" }),
    locale: text("locale", { enum: locales }).notNull(),
    // Null until a faithful manifest translation has been generated.
    title: text("title"),
    description: text("description"),
    seoTitle: text("seo_title").notNull(),
    seoDescription: text("seo_description").notNull(),
    readme: text("readme"),
    sourceHash: text("source_hash").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.extensionId, table.locale] })],
);

export type Extension = typeof extensions.$inferSelect;
export type NewExtension = typeof extensions.$inferInsert;

// Keep the download client's existing public API representation unchanged.
export const extensionPublicColumns = {
  id: extensions.id,
  manifest: extensions.manifest,
  repoFullName: extensions.repoFullName,
  repoUrl: extensions.repoUrl,
  directory: extensions.directory,
  commitSha: extensions.commitSha,
  name: extensions.name,
  author: extensions.author,
  title: extensions.title,
  description: extensions.description,
  icon: extensions.icon,
  version: extensions.version,
  homepage: extensions.homepage,
  readme: extensions.readme,
  installCount: extensions.installCount,
  stars: extensions.stars,
  topics: extensions.topics,
  createdAt: extensions.createdAt,
  updatedAt: extensions.updatedAt,
};

// Shared by the summary API. Do not select README here.
export const extensionSummaryColumns = {
  id: extensions.id,
  manifest: extensions.manifest,
  repoFullName: extensions.repoFullName,
  repoUrl: extensions.repoUrl,
  directory: extensions.directory,
  name: extensions.name,
  author: extensions.author,
  title: extensions.title,
  description: extensions.description,
  icon: extensions.icon,
  version: extensions.version,
  installCount: extensions.installCount,
  stars: extensions.stars,
  updatedAt: extensions.updatedAt,
};

// Lightweight subset for website Store SSR pages (omits manifest JSON & README).
export const extensionCardColumns = {
  id: extensions.id,
  repoFullName: extensions.repoFullName,
  repoUrl: extensions.repoUrl,
  directory: extensions.directory,
  name: extensions.name,
  author: extensions.author,
  title: extensions.title,
  description: extensions.description,
  icon: extensions.icon,
  version: extensions.version,
  installCount: extensions.installCount,
  stars: extensions.stars,
  updatedAt: extensions.updatedAt,
};

export type ExtensionSummary = Pick<
  Extension,
  keyof typeof extensionSummaryColumns
>;

export type ExtensionCardSummary = Pick<
  Extension,
  keyof typeof extensionCardColumns
>;

export function toExtensionCardSummary(
  extension: Extension,
): ExtensionCardSummary {
  return Object.fromEntries(
    Object.keys(extensionCardColumns).map((key) => [
      key,
      extension[key as keyof ExtensionCardSummary],
    ]),
  ) as ExtensionCardSummary;
}

export function toExtensionSummary(extension: Extension): ExtensionSummary {
  return Object.fromEntries(
    Object.keys(extensionSummaryColumns).map((key) => [
      key,
      extension[key as keyof ExtensionSummary],
    ]),
  ) as ExtensionSummary;
}
