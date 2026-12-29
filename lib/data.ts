/**
 * App release & repository data helpers.
 * Build-time snapshot is embedded for zero-CPU static home pages,
 * while runtime callers can fetch fresh edge-cached data from GitHub.
 */

import { formatStars, getLatestRelease, getRepoInfo } from "./cache";

export interface ReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

export interface AppData {
  version: string;
  stars: string;
  starsCount: number;
  releaseAssets: ReleaseAsset[];
}

export const EMPTY_APP_DATA: AppData = {
  version: "",
  stars: "",
  starsCount: 0,
  releaseAssets: [],
};

export async function getAppData(githubToken?: string): Promise<AppData> {
  try {
    const [release, repo] = await Promise.all([
      getLatestRelease(githubToken),
      getRepoInfo(githubToken),
    ]);

    const starsCount = repo.stargazers_count;

    return {
      version: release.tag_name,
      stars: formatStars(starsCount),
      starsCount,
      releaseAssets: release.assets.map((asset) => ({
        name: asset.name,
        browser_download_url: asset.browser_download_url,
        size: asset.size,
      })),
    };
  } catch (error) {
    console.error("Failed to fetch app data:", error);
    return EMPTY_APP_DATA;
  }
}
