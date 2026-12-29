import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  extensionLocalizations,
  extensionSummaryColumns,
  extensions,
} from "@/db/schema";
import { getCloudflareEnv } from "@/lib/cloudflare-env";
import type { Locale } from "@/lib/i18n/config";

async function storeDb(d1?: D1Database) {
  const binding = d1 ?? (await getCloudflareEnv()).DB;
  if (!binding) throw new Error("D1 database not available");
  return getDb(binding);
}

export async function getExtensionSummaries(locale: Locale, d1?: D1Database) {
  const db = await storeDb(d1);
  return db
    .select({
      ...extensionSummaryColumns,
      title: sql<string>`coalesce(${extensionLocalizations.title}, ${extensions.title})`,
      description: sql<string>`coalesce(${extensionLocalizations.description}, ${extensions.description})`,
    })
    .from(extensions)
    .leftJoin(
      extensionLocalizations,
      and(
        eq(extensionLocalizations.extensionId, extensions.id),
        eq(extensionLocalizations.locale, locale),
        eq(extensionLocalizations.sourceHash, extensions.contentHash),
      ),
    )
    .orderBy(desc(extensions.installCount), desc(extensions.stars))
    .all();
}

export async function getStoreExtension(
  id: string,
  locale: Locale,
  d1?: D1Database,
) {
  const db = await storeDb(d1);
  const extension = await db
    .select()
    .from(extensions)
    .where(eq(extensions.id, id))
    .get();
  if (!extension) return undefined;
  const localized = await db
    .select()
    .from(extensionLocalizations)
    .where(
      and(
        eq(extensionLocalizations.extensionId, id),
        eq(extensionLocalizations.locale, locale),
        eq(extensionLocalizations.sourceHash, extension.contentHash ?? ""),
      ),
    )
    .get();
  return {
    ...extension,
    title: localized?.title ?? extension.title,
    description: localized?.description ?? extension.description,
    seoTitle: localized?.seoTitle ?? null,
    seoDescription: localized?.seoDescription ?? null,
    readme: localized ? localized.readme : extension.readme,
  };
}
