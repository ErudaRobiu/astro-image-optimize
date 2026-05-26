# Changelog

All notable changes to this skill will be documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [0.1.0] - 2026-05-24

### Added
- Initial release of `astro-image-optimize`
- `optimizeImage()` — single-image optimization with sharp (AVIF + WebP + JPEG)
- `optimizeProject()` — whole-project scan and optimization with progress callbacks
- `pictureSnippet()` and `astroImageSnippet()` — generate copy-pasteable HTML
- `scanForImgTags()` and `suggestReplacement()` — find <img> tags and propose <picture> replacements
- Defaults chosen for "boring and reliable": 4 widths (480/768/1280/1920), 3 formats, conservative quality
- Idempotent re-runs (skips already-optimized images)
- No-upscale guarantee
- `scripts/optimize-images.js` — main run script with progress and savings report
- `scripts/find-img-tags.js` — print <picture> suggestions for existing <img> tags
- `examples/single-image.js` — programmatic API example
