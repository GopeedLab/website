import type { ExtensionAi } from "@/lib/store/content";

export interface CloudflareWorkerEnv {
  DB?: D1Database;
  AI?: ExtensionAi;
  ASSETS?: Fetcher;
  GITHUB_TOKEN?: string;
  SYNC_SECRET?: string;
  NODE_ENV?: string;
}

/**
 * Retrieve the active Cloudflare Worker env bindings at runtime.
 * Falls back safely to process.env during build-time prerendering.
 */
export async function getCloudflareEnv(): Promise<CloudflareWorkerEnv> {
  try {
    const mod = (await import("cloudflare:workers")) as {
      env?: CloudflareWorkerEnv;
    };
    if (mod?.env) return mod.env;
  } catch {
    // Prerender / Node build environment without cloudflare:workers runtime
  }
  return {
    GITHUB_TOKEN: process.env.GITHUB_TOKEN,
    SYNC_SECRET: process.env.SYNC_SECRET,
    NODE_ENV: process.env.NODE_ENV,
  };
}
