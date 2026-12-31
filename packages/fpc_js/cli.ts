#!/usr/bin/env bun

import { downloadReleaseAsset } from "./model.js";

const prerelease = process.argv.includes("--pre");

try {
  const path = await downloadReleaseAsset({
    owner: "an3moni",
    repo: "fake_plastic_cursor",
    assetName: "mouse_classifier.json",
    prerelease,
  });

  console.log(path);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
