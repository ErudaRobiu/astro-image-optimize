/**
 * scripts/find-img-tags.js
 *
 * Walks the project for <img> tags in .astro/.mdx/.html/.jsx files,
 * and prints suggested <picture> replacements wherever optimized
 * variants exist on disk.
 *
 * Does NOT modify files. Prints suggestions you (or Claude Code)
 * can apply with confidence.
 *
 *   node scripts/find-img-tags.js
 */

import { scanForImgTags, suggestReplacement } from "../lib/scan-img-tags.js";

const findings = await scanForImgTags();

if (findings.length === 0) {
  console.log("No <img> tags found in .astro/.mdx/.html/.jsx files.");
  process.exit(0);
}

console.log(`Found ${findings.length} <img> tag(s).\n`);

const ready = [];
const notReady = [];

for (const f of findings) {
  const result = await suggestReplacement(f);
  if (result.ready) ready.push(result);
  else notReady.push(result);
}

if (ready.length) {
  console.log(`=== ${ready.length} ready to replace ===\n`);
  ready.forEach((r, i) => {
    console.log(`--- [${i + 1}/${ready.length}] ${r.file} ---`);
    console.log(`OLD: ${r.rawTag}`);
    console.log(`NEW:`);
    console.log(r.replacement);
    console.log();
  });
}

if (notReady.length) {
  console.log(`=== ${notReady.length} not yet optimized ===`);
  notReady.forEach((r) => console.log(`  ${r.file}: ${r.src} — ${r.reason}`));
  console.log("\nRun `node scripts/optimize-images.js` first, then re-run this script.");
}
