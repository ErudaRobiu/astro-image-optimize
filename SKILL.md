---
name: astro-image-optimize
description: Optimize all images in an Astro static site for fast loading. Use this skill whenever the user wants to compress, convert, or speed up images on a website — especially Astro projects deployed to Cloudflare Pages, Netlify, or Vercel. Trigger when the user mentions "optimize images", "make the site load faster", "compress photos", "convert to WebP/AVIF", "fix Lighthouse score", or "responsive images". This skill scans the entire project, backs up originals to /raw/, generates AVIF + WebP + JPEG variants at 4 widths (480/768/1280/1920), and prints copy-pasteable <picture> snippets to replace existing <img> tags.
---

# Astro Image Optimization Skill

This skill optimizes every image in an Astro project so the site loads fast on mobile, scores well on Lighthouse, and serves the right size to every device.

It's deliberately boring and reliable. No flags to remember, no decisions per image. Run two scripts and the site is faster.

---

## What it does

1. **Scans the project** — walks `src/assets/`, `src/content/`, `public/`, and anywhere else images live
2. **Backs up originals** to a `raw/` folder next to each image's source location
3. **Generates 12 variants per image** — 4 widths (480, 768, 1280, 1920) × 3 formats (AVIF, WebP, JPEG fallback)
4. **Skips already-optimized** images on re-runs (idempotent)
5. **Skips tiny images** (under 20KB) that wouldn't benefit
6. **Prints `<picture>` snippets** ready to paste into `.astro` files

The browser picks the best format (AVIF if supported, WebP next, JPEG fallback) at the right width for the device. That's how you get fast mobile loads without thinking about it.

---

## Prerequisites

```bash
npm install sharp
```

That's it. Sharp is a Node.js library that wraps libvips — extremely fast image processing.

---

## Workflow

### Step 1 — Run the optimizer

From the project root:

```bash
node scripts/optimize-images.js
```

This produces output like:

```
[12/12] src/assets/hero.jpg
Found:      12 image(s)
Processed:  10
Skipped:    2  (already-optimized or too small)
Failed:     0
Saved:      ~3.4MB per page load (estimated)
```

After it runs:
- Originals are in `src/assets/raw/` (preserved, never touched again)
- Optimized variants are in `src/assets/images/`
- Same structure mirrored for `public/` images

Re-running is safe — it skips anything already done. Use `--force` to redo everything:

```bash
node scripts/optimize-images.js --force
```

### Step 2 — Find `<img>` tags to upgrade

```bash
node scripts/find-img-tags.js
```

This walks all `.astro`, `.mdx`, `.md`, `.html`, `.jsx`, `.tsx` files looking for `<img>` tags whose source has already been optimized, and prints a ready-to-paste `<picture>` replacement for each.

Example output:

```
--- [1/3] src/pages/index.astro ---
OLD: <img src="/hero.jpg" alt="Vienna at night" class="hero">
NEW:
<picture>
  <source type="image/avif" srcset="/images/hero-480.avif 480w, /images/hero-768.avif 768w, /images/hero-1280.avif 1280w, /images/hero-1920.avif 1920w" sizes="100vw">
  <source type="image/webp" srcset="..." sizes="100vw">
  <img
    src="/images/hero-1920.jpg"
    srcset="/images/hero-480.jpg 480w, /images/hero-768.jpg 768w, /images/hero-1280.jpg 1280w, /images/hero-1920.jpg 1920w"
    sizes="100vw"
    alt="Vienna at night"
    loading="lazy"
    decoding="async"
    class="hero"
  >
</picture>
```

Apply each replacement by editing the file directly. Claude Code can do this step automatically — see Step 3.

### Step 3 — Apply replacements (Claude Code only)

If running this skill via Claude Code, after running `find-img-tags.js`, take each suggested replacement and:

1. Open the file mentioned
2. Find the exact `<img>` tag from the OLD line
3. Replace it with the NEW snippet
4. Repeat for every finding

Always preserve any classes, IDs, or other attributes from the original. The snippet defaults to `loading="lazy"` and `decoding="async"` for performance.

For above-the-fold images (hero shots), change `loading="lazy"` to `loading="eager"` and add `fetchpriority="high"` to avoid the LCP penalty.

### Step 4 — Verify

After replacements:

```bash
npm run build
npm run preview
```

Open the built site, check the network tab, confirm `.avif` and `.webp` files are being served on supported browsers. Run Lighthouse for before/after comparison.

---

## File structure after optimization

```
src/assets/
├── raw/                  ← originals, never modified again
│   ├── hero.jpg
│   └── product-1.jpg
├── images/               ← optimized variants
│   ├── hero-480.avif
│   ├── hero-480.webp
│   ├── hero-480.jpg
│   ├── hero-768.avif
│   ├── hero-768.webp
│   ├── hero-768.jpg
│   ├── hero-1280.avif
│   ├── ...
│   └── product-1-1920.jpg

public/
├── raw/                  ← originals from public/
└── images/               ← optimized public/ images
```

Add `raw/` to `.gitignore` if you don't want the originals committed (they take up space). The optimized `images/` folder should be committed since that's what gets deployed.

---

## Defaults (chosen for "boring and reliable")

| Setting | Value | Why |
|---|---|---|
| Widths | 480, 768, 1280, 1920 | Phone, tablet, laptop, desktop |
| AVIF quality | 60 | Aggressive but visually identical |
| WebP quality | 75 | Standard sweet spot |
| JPEG quality | 82 | High enough that no one notices |
| JPEG encoder | mozjpeg | 5-15% smaller than libjpeg |
| Skip threshold | 20KB | Tiny images aren't worth processing |
| No upscaling | Yes | If source is 800px, we don't generate a 1920w variant |

These defaults are well-tested for production sites. Override via the `lib/optimize.js` API only if you have a specific reason.

---

## Programmatic API

For custom workflows or integration into build scripts:

```javascript
import { optimizeImage, optimizeProject, pictureSnippet } from "./lib/optimize.js";

// One image
const result = await optimizeImage("src/assets/hero.jpg");
console.log(pictureSnippet(result, { alt: "Hero image", sizes: "100vw" }));

// Whole project
const report = await optimizeProject({
  projectRoot: process.cwd(),
  scanDirs: ["src/assets", "public"],
});
console.log(`Saved ~${report.estimatedSavedHuman} per page load`);
```

Available exports:
- `optimizeImage(sourcePath, opts)` — process a single image
- `optimizeProject(opts)` — scan and process the whole project
- `pictureSnippet(result, opts)` — generate `<picture>` HTML for a result
- `astroImageSnippet(result, opts)` — generate Astro `<Picture>` component snippet
- `scanForImgTags(projectRoot)` — find all `<img>` tags in source files
- `suggestReplacement(finding, projectRoot)` — get a `<picture>` replacement for a found `<img>` tag

---

## When NOT to use this skill

- **Non-static sites**: if the site has dynamic image uploads at runtime, you need server-side image processing (e.g. Cloudflare Image Resizing, imgix), not build-time optimization
- **Already using a CDN image service**: if Cloudinary, imgix, or Cloudflare Images is handling transforms via URL, don't double-optimize
- **Astro `<Image>` is already in use everywhere**: if every image is already an imported Astro `<Image>` component, Astro is already doing this work at build time — focus only on `public/` images

---

## Cloudflare Pages compatibility

This skill produces plain static files (`.avif`, `.webp`, `.jpg`). Cloudflare Pages serves them as-is, no special config needed. The file count goes up (12 files per image instead of 1) but Cloudflare doesn't bill by file count, and the total bytes deployed is usually smaller than the original images alone.

---

## Common issues

| Issue | Fix |
|---|---|
| `Cannot find module 'sharp'` | `npm install sharp` |
| Already-optimized images appearing in output again | Use the same widths/quality settings, or pass `--force` only when actually re-doing |
| AVIF files larger than WebP | This happens for images with little detail — totally fine. The browser still picks AVIF first if smaller, otherwise falls through |
| Astro `<Image>` already wraps an image | Skip it manually — this skill is for raw `<img>` tags |
| Source image is 800px, no 1920w variant generated | Correct — `withoutEnlargement: true` is the default, we never upscale |

---

## Decision tree

```
Is this an Astro static site?
  → Yes, continue.

Are images mostly in src/assets and imported into components?
  → Astro's <Image> already optimizes those at build time. This skill
    helps most with public/ images and migrating existing <img> tags.

Are images mostly in public/ or referenced via /-rooted URLs?
  → This skill is the perfect fit. Run optimize-images.js, then
    find-img-tags.js, then apply replacements.

Mix of both?
  → Run the skill. It handles both correctly.

Deploying to Cloudflare Pages / Netlify / Vercel?
  → No special config. The optimized files just deploy.
```
