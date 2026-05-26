/**
 * lib/optimize.js
 *
 * Image optimization for Astro static sites.
 * Generates AVIF + WebP + JPEG variants at 4 widths each, with sensible
 * defaults that make sites load fast on mobile without thinking about it.
 *
 * Pipeline per source image:
 *   1. Move original to raw/ (backup, never modified again)
 *   2. Generate 4 widths (480, 768, 1280, 1920) — skipping any above original
 *   3. For each width, write AVIF + WebP + JPEG
 *   4. Generate a <Picture> snippet ready to paste into Astro files
 */

import sharp from "sharp";
import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

// ---------- Defaults ----------

export const DEFAULTS = {
  widths: [480, 768, 1280, 1920],
  quality: {
    avif: 60,
    webp: 75,
    jpeg: 82,
  },
  formats: ["avif", "webp", "jpeg"],
  inputExtensions: [".jpg", ".jpeg", ".png", ".webp"],
  // Default scan locations (relative to project root)
  scanDirs: ["src/assets", "src/content", "public"],
  // Where backups of originals go
  rawDir: "raw",
  // Where optimized output goes
  outputDir: "images",
  // Skip files smaller than this — already small enough
  skipUnderBytes: 20 * 1024, // 20kb
};

// ---------- Helpers ----------

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

async function fileSize(p) {
  try {
    const s = await fs.stat(p);
    return s.size;
  } catch {
    return 0;
  }
}

function humanBytes(b) {
  if (b < 1024) return `${b}B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)}KB`;
  return `${(b / 1024 / 1024).toFixed(2)}MB`;
}

function isImage(file, extensions = DEFAULTS.inputExtensions) {
  const ext = path.extname(file).toLowerCase();
  return extensions.includes(ext);
}

/**
 * Recursively walk a directory and yield image file paths.
 * Skips node_modules, .git, dist, .astro, and any "raw" or "images" output folder.
 */
async function* walkImages(dir, opts = {}) {
  const skipDirs = new Set([
    "node_modules",
    ".git",
    "dist",
    ".astro",
    ".vercel",
    ".netlify",
    opts.rawDir || DEFAULTS.rawDir,
    opts.outputDir || DEFAULTS.outputDir,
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
      yield* walkImages(full, opts);
    } else if (entry.isFile() && isImage(entry.name, opts.inputExtensions)) {
      yield full;
    }
  }
}

// ---------- Core: optimize one image ----------

/**
 * Process a single source image:
 *  - Backup original to rawDir (preserving relative path)
 *  - Generate AVIF + WebP + JPEG at configured widths
 *  - Return result metadata
 *
 * Idempotent: if outputs already exist and are newer than the source, skips.
 */
export async function optimizeImage(sourcePath, opts = {}) {
  const {
    projectRoot = process.cwd(),
    widths = DEFAULTS.widths,
    quality = DEFAULTS.quality,
    formats = DEFAULTS.formats,
    rawDir = DEFAULTS.rawDir,
    outputDir = DEFAULTS.outputDir,
    force = false,
    skipUnderBytes = DEFAULTS.skipUnderBytes,
  } = opts;

  const absSource = path.resolve(sourcePath);
  const relSource = path.relative(projectRoot, absSource);

  // Where this image lives logically (which top-level dir, e.g. src/assets vs public)
  // We mirror that structure inside both raw/ and images/.
  const sourceStat = await fileSize(absSource);

  if (sourceStat < skipUnderBytes) {
    return {
      skipped: "too-small",
      source: relSource,
      sourceSize: sourceStat,
    };
  }

  // Set up paths
  const baseName = path.basename(absSource, path.extname(absSource));
  const sourceDir = path.dirname(absSource);

  // raw/ sits next to the source folder, mirroring structure
  // e.g. src/assets/hero.jpg → src/assets/raw/hero.jpg
  // e.g. public/photos/x.jpg → public/photos/raw/x.jpg
  const rawTarget = path.join(sourceDir, rawDir, path.basename(absSource));
  const outDir = path.join(sourceDir, outputDir);

  // Check if already optimized (idempotent)
  if (!force) {
    const probe = path.join(outDir, `${baseName}-${widths[0]}.${formats[0]}`);
    if (existsSync(probe)) {
      const outStat = await fileSize(probe);
      if (outStat > 0) {
        return {
          skipped: "already-optimized",
          source: relSource,
        };
      }
    }
  }

  // Read source once
  const buffer = await fs.readFile(absSource);
  const meta = await sharp(buffer).metadata();
  const sourceWidth = meta.width || Math.max(...widths);

  // Backup original
  await ensureDir(path.dirname(rawTarget));
  if (!existsSync(rawTarget)) {
    await fs.copyFile(absSource, rawTarget);
  }
  await ensureDir(outDir);

  // Determine which widths to actually generate (don't upscale)
  const targetWidths = widths
    .filter((w) => w < sourceWidth)
    .concat(sourceWidth); // always include "original-size" at the end
  // Dedupe (in case sourceWidth happens to equal a target width)
  const finalWidths = [...new Set(targetWidths)].sort((a, b) => a - b);

  const generated = [];
  let totalOutBytes = 0;

  for (const width of finalWidths) {
    for (const fmt of formats) {
      const ext = fmt === "jpeg" ? "jpg" : fmt;
      const outFile = path.join(outDir, `${baseName}-${width}.${ext}`);

      let pipeline = sharp(buffer).resize({
        width,
        withoutEnlargement: true,
        fit: "inside",
      });

      if (fmt === "avif") {
        pipeline = pipeline.avif({ quality: quality.avif, effort: 4 });
      } else if (fmt === "webp") {
        pipeline = pipeline.webp({ quality: quality.webp });
      } else if (fmt === "jpeg") {
        pipeline = pipeline.jpeg({ quality: quality.jpeg, mozjpeg: true });
      }

      await pipeline.toFile(outFile);
      const sz = await fileSize(outFile);
      totalOutBytes += sz;
      generated.push({ width, format: fmt, path: outFile, size: sz });
    }
  }

  // Now delete the original from its source location (it lives in raw/ now)
  // Only do this if the original is NOT inside the raw/ or images/ dir already
  if (!absSource.includes(`/${rawDir}/`) && !absSource.includes(`/${outputDir}/`)) {
    await fs.unlink(absSource);
  }

  return {
    source: relSource,
    sourceSize: sourceStat,
    sourceWidth,
    rawBackup: path.relative(projectRoot, rawTarget),
    outputDir: path.relative(projectRoot, outDir),
    baseName,
    widths: finalWidths,
    formats,
    generated,
    totalOutputSize: totalOutBytes,
    saved: sourceStat - Math.round(totalOutBytes / finalWidths.length / formats.length),
  };
}

// ---------- Batch: scan and optimize a whole project ----------

/**
 * Walk all configured scanDirs, optimize every image found, return a report.
 */
export async function optimizeProject(opts = {}) {
  const {
    projectRoot = process.cwd(),
    scanDirs = DEFAULTS.scanDirs,
    onProgress,
    ...rest
  } = opts;

  const allSources = [];
  for (const dir of scanDirs) {
    const abs = path.resolve(projectRoot, dir);
    if (!existsSync(abs)) continue;
    for await (const file of walkImages(abs, rest)) {
      allSources.push(file);
    }
  }

  const results = [];
  let totalSavedBytes = 0;
  let processedCount = 0;

  for (let i = 0; i < allSources.length; i++) {
    const file = allSources[i];
    if (onProgress) onProgress(file, i + 1, allSources.length);

    try {
      const r = await optimizeImage(file, { projectRoot, ...rest });
      results.push({ ok: true, ...r });
      if (r.sourceSize && r.totalOutputSize) {
        // Estimate savings vs original (using smallest variant per format as the realistic served size)
        const avgServedSize = r.totalOutputSize / r.generated.length;
        totalSavedBytes += Math.max(0, r.sourceSize - avgServedSize);
        processedCount++;
      }
    } catch (err) {
      results.push({ ok: false, source: path.relative(projectRoot, file), error: err.message });
    }
  }

  return {
    totalFound: allSources.length,
    processed: processedCount,
    skipped: results.filter((r) => r.ok && r.skipped).length,
    failed: results.filter((r) => !r.ok).length,
    estimatedSavedBytes: totalSavedBytes,
    estimatedSavedHuman: humanBytes(totalSavedBytes),
    results,
  };
}

// ---------- Snippet generation ----------

/**
 * Given the metadata from optimizeImage(), produce a copy-pasteable
 * <Picture> snippet for use in Astro / HTML.
 *
 * The snippet uses the optimized images as a normal <picture> element
 * (works in any HTML, no Astro-specific import needed).
 */
export function pictureSnippet(result, opts = {}) {
  if (!result || result.skipped) return null;

  const { alt = "DESCRIBE THIS IMAGE", className = "", sizes = "100vw", projectRoot = process.cwd() } = opts;
  const { baseName, widths, outputDir } = result;

  // Use the largest width as the default src for the JPEG fallback
  const largestWidth = widths[widths.length - 1];

  // Path used in HTML — public/ becomes /, src/ stays src/
  let publicPath = outputDir.replace(/^public\//, "/");
  if (!publicPath.startsWith("/") && !publicPath.startsWith("src/")) {
    publicPath = `/${publicPath}`;
  }

  const srcsetFor = (ext) =>
    widths.map((w) => `${publicPath}/${baseName}-${w}.${ext} ${w}w`).join(", ");

  const classAttr = className ? ` class="${className}"` : "";

  return `<picture>
  <source type="image/avif" srcset="${srcsetFor("avif")}" sizes="${sizes}">
  <source type="image/webp" srcset="${srcsetFor("webp")}" sizes="${sizes}">
  <img
    src="${publicPath}/${baseName}-${largestWidth}.jpg"
    srcset="${srcsetFor("jpg")}"
    sizes="${sizes}"
    alt="${alt}"
    loading="lazy"
    decoding="async"${classAttr}
  >
</picture>`;
}

/**
 * For Astro projects: if a result came from src/assets/, also offer the
 * Astro <Image>-based snippet. Astro will further optimize at build time.
 */
export function astroImageSnippet(result, opts = {}) {
  if (!result || result.skipped) return null;
  if (!result.outputDir.startsWith("src/")) return null; // Only applies to src/ images

  const { alt = "DESCRIBE THIS IMAGE", widths } = opts;
  const importPath = `${result.outputDir}/${result.baseName}-${widths ? widths[widths.length - 1] : result.widths[result.widths.length - 1]}.jpg`;

  return `---
import { Picture } from "astro:assets";
import myImage from "${importPath.replace(/^src\//, "../")}";
---

<Picture
  src={myImage}
  formats={["avif", "webp"]}
  widths={${JSON.stringify(result.widths)}}
  sizes="100vw"
  alt="${alt}"
  loading="lazy"
/>`;
}

export { humanBytes };
