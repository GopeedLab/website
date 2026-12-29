/**
 * Cache utilities compatible with Cloudflare Workers.
 * Uses optional GitHub token authentication (5,000 req/hr) with automatic
 * fallback to unauthenticated edge-cached requests on 401/403 token errors.
 */

const GITHUB_API = "https://api.github.com";
const CACHE_TTL = 1800; // 30 minutes in seconds

export interface GitHubRelease {
  tag_name: string;
  name: string;
  body: string;
  html_url: string;
  draft: boolean;
  prerelease: boolean;
  published_at: string;
  assets: Array<{
    name: string;
    browser_download_url: string;
    size: number;
    download_count?: number;
  }>;
}

export interface GitHubRepo {
  stargazers_count: number;
  forks_count: number;
  watchers_count: number;
}

async function cachedFetch<T>(url: string, githubToken?: string): Promise<T> {
  const baseHeaders: Record<string, string> = {
    Accept: "application/vnd.github.v3+json",
    "User-Agent": "Gopeed-Website/1.0",
  };
  const token = githubToken?.trim();

  if (token) {
    const authRes = await fetch(url, {
      headers: {
        ...baseHeaders,
        Authorization: `Bearer ${token}`,
      },
    });
    if (authRes.ok) {
      return (await authRes.json()) as T;
    }
    const remaining = authRes.headers.get("x-ratelimit-remaining");
    const authErrText = (await authRes.text().catch(() => "")).slice(0, 200);
    // Fallback to public unauthenticated fetch when token lacks org/repo access or expired
    if (
      authRes.status === 401 ||
      (authRes.status === 403 && remaining !== "0")
    ) {
      console.warn(
        `GitHub auth fetch ${authRes.status} for ${url} (remaining=${remaining}): ${authErrText}; retrying unauthenticated`,
      );
    } else {
      throw new Error(
        `GitHub API error: ${authRes.status} (remaining=${remaining}) ${authErrText}`,
      );
    }
  }

  const response = await fetch(url, {
    headers: baseHeaders,
    cf: {
      cacheTtl: CACHE_TTL,
      cacheEverything: true,
    },
  } as RequestInit);

  if (!response.ok) {
    const remaining = response.headers.get("x-ratelimit-remaining");
    const errText = (await response.text().catch(() => "")).slice(0, 200);
    throw new Error(
      `GitHub API error: ${response.status} (remaining=${remaining}) ${errText}`,
    );
  }

  return (await response.json()) as T;
}

export async function getLatestRelease(
  githubToken?: string,
): Promise<GitHubRelease> {
  return cachedFetch<GitHubRelease>(
    `${GITHUB_API}/repos/GopeedLab/gopeed/releases/latest`,
    githubToken,
  );
}

export async function getReleaseByTag(
  tag: string,
  githubToken?: string,
): Promise<GitHubRelease> {
  return cachedFetch<GitHubRelease>(
    `${GITHUB_API}/repos/GopeedLab/gopeed/releases/tags/${encodeURIComponent(tag)}`,
    githubToken,
  );
}

export async function getReleases(
  perPage = 10,
  githubToken?: string,
): Promise<GitHubRelease[]> {
  const normalizedPerPage = Math.min(Math.max(Math.trunc(perPage), 1), 100);
  return cachedFetch<GitHubRelease[]>(
    `${GITHUB_API}/repos/GopeedLab/gopeed/releases?per_page=${normalizedPerPage}`,
    githubToken,
  );
}

export async function getRepoInfo(githubToken?: string): Promise<GitHubRepo> {
  return cachedFetch<GitHubRepo>(
    `${GITHUB_API}/repos/GopeedLab/gopeed`,
    githubToken,
  );
}

export function formatStars(stars: number): string {
  if (stars >= 1000) {
    return `${(stars / 1000).toFixed(1)}k`;
  }
  return stars.toString();
}
