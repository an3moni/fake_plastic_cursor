import { mkdir, rename, rm, stat } from "node:fs/promises";
import { basename, join } from "node:path";
import { homedir } from "node:os";

export interface ReleaseAssetOptions {
  owner: string;
  repo: string;
  assetName: string;
  prerelease?: boolean;
}

function cacheDirectory(): string {
  if (process.env.XDG_CACHE_HOME) {
    return join(process.env.XDG_CACHE_HOME, "my-library");
  }

  if (process.platform === "win32") {
    return join(process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local"), "my-library", "Cache");
  }

  if (process.platform === "darwin") {
    return join(homedir(), "Library", "Caches", "my-library");
  }

  return join(homedir(), ".cache", "my-library");
}

/** Synchronously returns the expected cache path. Does not check or download the file. */
export function getReleaseAssetPath(options: ReleaseAssetOptions): string {
  return join(
    cacheDirectory(),
    `${options.owner}-${options.repo}`,
    options.prerelease ? "prerelease" : "stable",
    basename(options.assetName),
  );
}

/** Downloads the matching asset if it is not already cached, then returns its path. */
export async function downloadReleaseAsset(
  options: ReleaseAssetOptions,
): Promise<string> {
  const path = getReleaseAssetPath(options);

  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": `${options.owner}-${options.repo}-release-fetcher`,
    ...(process.env.GITHUB_TOKEN
      ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
      : {}),
  };

  let release: any;

  for (let page = 1; page <= 10 && !release; page++) {
    const url = new URL(
      `https://api.github.com/repos/${encodeURIComponent(options.owner)}/${encodeURIComponent(options.repo)}/releases`,
    );
    url.searchParams.set("per_page", "100");
    url.searchParams.set("page", String(page));

    const response = await fetch(url, { headers });
    if (!response.ok) {
      throw new Error(`GitHub releases API returned HTTP ${response.status}`);
    }

    const releases: any[] = await response.json();
    release = releases.find(
      (item) =>
        !item.draft &&
        Boolean(item.prerelease) === Boolean(options.prerelease),
    );

    if (releases.length < 100) break;
  }

  if (!release) {
    throw new Error(
      `No matching ${options.prerelease ? "prerelease" : "stable release"} found`,
    );
  }

  const asset = release.assets.find(
    (item: { name: string }) => item.name === options.assetName,
  );
  if (!asset) {
    throw new Error(
      `Asset "${options.assetName}" not found in release ${release.tag_name}`,
    );
  }

  const response = await fetch(asset.browser_download_url, { headers });
  if (!response.ok || !response.body) {
    throw new Error(`Asset download failed: HTTP ${response.status}`);
  }

  const directory = join(path, "..");
  await mkdir(directory, { recursive: true });

  const tempPath = `${path}.part`;

  try {
    await Bun.write(tempPath, response);

    // Replace the old cached file only after the new download succeeds.
    await rm(path, { force: true });
    await rename(tempPath, path);
  } catch (error) {
    await rm(tempPath, { force: true });
    throw error;
  }

  return path;
}
