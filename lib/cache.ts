/**
 * Cache utilities compatible with Cloudflare Workers.
 * Uses Cloudflare edge fetch caching + optional GitHub token authentication
 * to avoid hitting the anonymous 60 req/hr rate limit.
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
  const headers: Record<string, string> = {
    Accept: "application/vnd.github.v3+json",
    "User-Agent": "Gopeed-Website",
  };
  if (githubToken?.trim()) {
    headers.Authorization = `Bearer ${githubToken.trim()}`;
  }

  const response = await fetch(url, {
    headers,
    cf: {
      cacheTtl: CACHE_TTL,
      cacheEverything: true,
    },
  } as RequestInit);

  if (!response.ok) {
    throw new Error(`GitHub API error: ${response.status}`);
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
