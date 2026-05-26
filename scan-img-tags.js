/**
 * lib/scan-img-tags.js
 *
 * Walks .astro, .mdx, .html, and .jsx files looking for <img> tags
 * whose src matches one of the optimized images, and prints a
 * suggested <picture> replacement.
 *
 * Does NOT modify files automatically — prints suggestions for
 * the user (or Claude Code) to apply.
 */

import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

const TARGET_EXTENSIONS = [".astro", ".mdx", ".md", ".html", ".jsx", ".tsx"];

async function* walkSources(dir) {
  const skipDirs = new Set([
    "node_modules", ".git", "dist", ".astro", ".vercel", ".netlify",
    "raw", "images",
  ]);

  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (skipDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* walkSources(full);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (TARGET_EXTENSIONS.includes(ext)) {
        yield full;
      }
    }
  }
}

/**
 * Match <img ... /> or <img ...> with at least a src attribute.
 * Extract the src value.
 */
const IMG_TAG_RE = /<img\b([^>]*?)\/?>/gi;
const SRC_ATTR_RE = /\bsrc=["']([^"']+)["']/i;
const ALT_ATTR_RE = /\balt=["']([^"']*)["']/i;
const CLASS_ATTR_RE = /\bclass(?:Name)?=["']([^"']+)["']/i;

export async function scanForImgTags(projectRoot = process.cwd()) {
  const findings = [];

  for await (const file of walkSources(projectRoot)) {
    const content = await fs.readFile(file, "utf8");
    let match;
    IMG_TAG_RE.lastIndex = 0;
    while ((match = IMG_TAG_RE.exec(content)) !== null) {
      const attrs = match[1];
      const srcMatch = attrs.match(SRC_ATTR_RE);
      if (!srcMatch) continue;
      const altMatch = attrs.match(ALT_ATTR_RE);
      const classMatch = attrs.match(CLASS_ATTR_RE);

      findings.push({
        file: path.relative(projectRoot, file),
        rawTag: match[0],
        src: srcMatch[1],
        alt: altMatch ? altMatch[1] : "",
        className: classMatch ? classMatch[1] : "",
      });
    }
  }

  return findings;
}

/**
 * Given a finding from scanForImgTags(), check if optimized variants
 * exist on disk and return a suggested <picture> replacement.
 */
export async function suggestReplacement(finding, projectRoot = process.cwd()) {
  const { src, alt, className } = finding;

  // Resolve src to a filesystem location
  // - /foo.jpg → public/foo.jpg
  // - ./assets/foo.jpg → relative to file
  // - src/assets/foo.jpg → as-is
  let fsPath;
  if (src.startsWith("/")) {
    fsPath = path.join(projectRoot, "public", src);
  } else if (src.startsWith("src/")) {
    fsPath = path.join(projectRoot, src);
  } else {
    // Relative path — guess relative to the file
    fsPath = path.resolve(path.dirname(path.join(projectRoot, finding.file)), src);
  }

  const dir = path.dirname(fsPath);
  const ext = path.extname(fsPath);
  const baseName = path.basename(fsPath, ext);

  // Look for optimized siblings in dir/images/
  const optimizedDir = path.join(dir, "images");
  if (!existsSync(optimizedDir)) {
    return {
      ...finding,
      ready: false,
      reason: "No optimized images found (run optimize first)",
    };
  }

  // Find all widths that exist for this baseName
  let entries;
  try {
    entries = await fs.readdir(optimizedDir);
  } catch {
    return { ...finding, ready: false, reason: "Could not read images/ folder" };
  }

  const widthsFound = new Set();
  for (const f of entries) {
    const m = f.match(new RegExp(`^${baseName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-(\\d+)\\.(avif|webp|jpg)$`));
    if (m) widthsFound.add(parseInt(m[1], 10));
  }

  if (widthsFound.size === 0) {
    return { ...finding, ready: false, reason: `No optimized variants found for "${baseName}"` };
  }

  const widths = [...widthsFound].sort((a, b) => a - b);

  // Public path for HTML
  let publicPath = path.relative(projectRoot, optimizedDir);
  if (publicPath.startsWith("public/")) {
    publicPath = "/" + publicPath.replace(/^public\//, "");
  } else if (!publicPath.startsWith("/") && !publicPath.startsWith("src/")) {
    publicPath = "/" + publicPath;
  }

  const srcsetFor = (e) =>
    widths.map((w) => `${publicPath}/${baseName}-${w}.${e} ${w}w`).join(", ");

  const largestWidth = widths[widths.length - 1];
  const classAttr = className ? ` class="${className}"` : "";

  const replacement = `<picture>
  <source type="image/avif" srcset="${srcsetFor("avif")}" sizes="100vw">
  <source type="image/webp" srcset="${srcsetFor("webp")}" sizes="100vw">
  <img
    src="${publicPath}/${baseName}-${largestWidth}.jpg"
    srcset="${srcsetFor("jpg")}"
    sizes="100vw"
    alt="${alt}"
    loading="lazy"
    decoding="async"${classAttr}
  >
</picture>`;

  return {
    ...finding,
    ready: true,
    replacement,
    widths,
  };
}
