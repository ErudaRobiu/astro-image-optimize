/**
 * examples/single-image.js
 *
 * Optimize a single image programmatically (instead of scanning the
 * whole project). Useful for one-off optimizations or as a reference
 * for integrating into your own build script.
 */

import { optimizeImage, pictureSnippet } from "../lib/optimize.js";

const sourceFile = "src/assets/hero.jpg"; // change this

const result = await optimizeImage(sourceFile);

if (result.skipped) {
  console.log(`Skipped (${result.skipped}): ${result.source}`);
  process.exit(0);
}

console.log("Optimized:", result.source);
console.log("Backup at:", result.rawBackup);
console.log("Output dir:", result.outputDir);
console.log("Widths generated:", result.widths.join(", "));
console.log("Total output size:", result.totalOutputSize, "bytes");
console.log("\nPaste this into your Astro/HTML:\n");
console.log(pictureSnippet(result, {
  alt: "Vienna luxury chauffeur service at night",
  sizes: "(max-width: 768px) 100vw, 80vw",
}));
