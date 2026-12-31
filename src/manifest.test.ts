import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

function read(rel: string): string {
  return readFileSync(new URL(rel, new URL("../", import.meta.url)), "utf8");
}

describe("installable web app manifest", () => {
  it("links the manifest with credentials so a private signed-in session can install", () => {
    const html = read("index.html");
    assert.match(
      html,
      /<link\s+rel="manifest"\s+href="\/site\.webmanifest"\s+crossorigin="use-credentials"\s*\/>/,
    );
  });

  it("declares the Chrome install fields and silhouette icons", () => {
    const manifest = JSON.parse(read("public/site.webmanifest")) as {
      name?: string;
      short_name?: string;
      start_url?: string;
      display?: string;
      icons?: Array<{ src: string; sizes: string; type: string }>;
    };
    assert.equal(manifest.name, "Live Wrestling Score Book");
    assert.equal(manifest.short_name, "Score Book");
    assert.equal(manifest.start_url, "/");
    assert.equal(manifest.display, "standalone");
    const icons = manifest.icons ?? [];
    assert.ok(icons.some((icon) => icon.src === "/icon-192.png" && icon.sizes === "192x192"));
    assert.ok(icons.some((icon) => icon.src === "/icon-512.png" && icon.sizes === "512x512"));
    for (const icon of icons) {
      assert.equal(icon.type, "image/png");
      const bytes = readFileSync(`${root}/public${icon.src}`);
      assert.ok(bytes.length > 0, `${icon.src} is missing`);
    }
  });
});
