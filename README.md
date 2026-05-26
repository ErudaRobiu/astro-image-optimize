# astro-image-optimize

A Claude Code skill (and standalone toolkit) for optimizing every image in an Astro static site. Generates AVIF + WebP + JPEG at multiple widths, backs up originals, and prints `<picture>` snippets ready to paste.

Built for "boring and reliable" — no flags to remember, no decisions per image. Run two scripts and the site loads faster.

## What's in this repo

```
astro-image-optimize/
├── SKILL.md                          ← The skill, read by Claude Code
├── lib/
│   ├── optimize.js                   ← Image optimization core (sharp-based)
│   └── scan-img-tags.js              ← Walks .astro/.mdx/.html for <img> tags
├── scripts/
│   ├── optimize-images.js            ← Run this first
│   └── find-img-tags.js              ← Run this second
├── examples/
│   └── single-image.js
├── package.json
├── README.md
├── CHANGELOG.md
└── LICENSE
```

## What it does

1. Walks `src/assets/`, `src/content/`, `public/`, and anywhere else images live
2. Backs up originals to a `raw/` folder next to each image
3. Generates **12 variants per image**: 4 widths (480, 768, 1280, 1920) × 3 formats (AVIF, WebP, JPEG)
4. Skips already-optimized images on re-runs (idempotent)
5. Skips tiny images under 20KB
6. Prints copy-pasteable `<picture>` snippets

The browser picks the best format and width automatically. Mobile users get tiny AVIFs. Desktop users get full-resolution JPEGs. Everyone gets a fast page.

## Quick start

```bash
# Install
cd ~/.claude/skills
git clone https://github.com/ErudaRobiu/astro-image-optimize.git

# Use in any Astro project
cd /path/to/your-astro-site
npm install sharp
node ~/.claude/skills/astro-image-optimize/scripts/optimize-images.js
node ~/.claude/skills/astro-image-optimize/scripts/find-img-tags.js
```

Or use it via Claude Code naturally:

> "Optimize all the images on this Astro site"
> "Make this site load faster on mobile"
> "Convert all the photos to WebP and AVIF"

## Defaults (chosen for production sites)

| Setting | Value |
|---|---|
| Widths | 480, 768, 1280, 1920 |
| AVIF quality | 60 |
| WebP quality | 75 |
| JPEG quality | 82 (mozjpeg) |
| Skip threshold | 20KB |
| Upscaling | Never |

All overridable via the `lib/optimize.js` API.

## Programmatic API

```javascript
import { optimizeImage, optimizeProject, pictureSnippet } from "astro-image-optimize";

// Single image
const result = await optimizeImage("src/assets/hero.jpg");
console.log(pictureSnippet(result, { alt: "Hero image", sizes: "100vw" }));

// Whole project
const report = await optimizeProject();
console.log(`Saved ~${report.estimatedSavedHuman} per page load`);
```

## Cloudflare Pages / Netlify / Vercel

No special config. The optimized files are plain static assets — they deploy as-is.

## Limitations

- Build-time optimization only. For dynamic uploads, use Cloudflare Images or imgix.
- Doesn't currently process SVGs (SVGs should be optimized separately with SVGO).
- Doesn't modify source files automatically — `find-img-tags.js` prints suggestions you (or Claude Code) apply.

## Roadmap

- [ ] Automatic file modification with `--apply` flag
- [ ] SVG optimization via SVGO
- [ ] Astro integration plugin (run on `astro build` automatically)
- [ ] Lighthouse before/after report

PRs welcome.

## License

MIT.
