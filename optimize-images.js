/**
 * scripts/optimize-images.js
 *
 * The main script — scans the project, optimizes every image found,
 * prints a savings report.
 *
 * Usage:
 *   npm install sharp
 *   node scripts/optimize-images.js
 *
 * Re-running is safe and fast — already-optimized images are skipped
 * unless --force is passed.
 */

import { optimizeProject, humanBytes } from "../lib/optimize.js";

const force = process.argv.includes("--force");

console.log("Scanning for images...");

const report = await optimizeProject({
  projectRoot: process.cwd(),
  force,
  onProgress: (file, i, total) => {
    process.stdout.write(`\r[${i}/${total}] ${file.slice(-60).padEnd(60)}`);
  },
});

process.stdout.write("\n\n");

console.log(`Found:      ${report.totalFound} image(s)`);
console.log(`Processed:  ${report.processed}`);
console.log(`Skipped:    ${report.skipped}  (already-optimized or too small)`);
console.log(`Failed:     ${report.failed}`);

if (report.estimatedSavedBytes > 0) {
  console.log(`Saved:      ~${report.estimatedSavedHuman} per page load (estimated)`);
}

const failures = report.results.filter((r) => !r.ok);
if (failures.length) {
  console.log("\nFailures:");
  failures.forEach((f) => console.log(`  ${f.source}: ${f.error}`));
}

console.log("\nDone. Originals backed up to */raw/, optimized variants in */images/.");
console.log("Next: replace <img> tags with <picture>. Run `node scripts/find-img-tags.js` for suggestions.");
