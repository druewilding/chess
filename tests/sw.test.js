import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

// The files the service worker saves for offline use, read from its PRECACHE list
const source = readFileSync("sw.js", "utf8");
const list = source.match(/const PRECACHE = \[([\s\S]*?)\];/)[1];
const precached = [...list.matchAll(/"([^"]+)"/g)].map(([, path]) => path);

/** Every file in a folder and the folders inside it, leaving out hidden ones like .DS_Store. */
function filesIn(folder) {
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => !entry.name.startsWith("."))
    .flatMap((entry) => (entry.isDirectory() ? filesIn(join(folder, entry.name)) : [join(folder, entry.name)]));
}

describe("service worker", () => {
  it("saves every file the site serves, for offline use", () => {
    const served = [
      "index.html",
      "game.html",
      "past-games.html",
      "manifest.json",
      ...filesIn("css"),
      ...filesIn("js"),
      ...filesIn("assets"),
    ];
    expect(served.filter((file) => !precached.includes(file))).toEqual([]);
  });

  it("only lists files that exist", () => {
    // (js/firebase-config.js is written at deploy time, so it isn't in git)
    const local = precached.filter((path) => !path.startsWith("https://") && path !== "./");
    expect(local.filter((path) => !existsSync(path) && path !== "js/firebase-config.js")).toEqual([]);
  });

  it("saves the klods stylesheet the pages load", () => {
    for (const page of ["index.html", "game.html", "past-games.html"]) {
      const stylesheet = readFileSync(page, "utf8").match(/href="(https:\/\/cdn\.jsdelivr\.net\/[^"]+)"/)[1];
      expect(precached).toContain(stylesheet);
    }
  });
});
