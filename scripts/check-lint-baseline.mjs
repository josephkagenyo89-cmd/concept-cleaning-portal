import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const baseline = JSON.parse(readFileSync(new URL("../lint-baseline.json", import.meta.url), "utf8"));
const result = spawnSync("npx", ["eslint", ".", "--format", "json"], {
  encoding: "utf8",
  maxBuffer: 32 * 1024 * 1024,
});
if (result.error) throw result.error;
let reports;
try {
  reports = JSON.parse(result.stdout || "[]");
} catch {
  process.stderr.write(result.stderr || result.stdout || "ESLint did not return valid JSON.\n");
  process.exit(2);
}
const currentByFile = Object.fromEntries(
  reports
    .filter((report) => report.errorCount > 0)
    .map((report) => [
      report.filePath.replaceAll("\\", "/").replace(process.cwd().replaceAll("\\", "/") + "/", ""),
      report.errorCount,
    ]),
);
const currentTotal = Object.values(currentByFile).reduce((sum, count) => sum + count, 0);
const maxAllowed = baseline.maxErrors;
console.log(`Lint debt: ${currentTotal} errors; maximum allowed: ${maxAllowed}.`);
if (currentTotal > maxAllowed) {
  const increases = Object.entries(currentByFile)
    .filter(([file, count]) => count > (baseline.files[file] ?? 0))
    .sort((a, b) => b[1] - (baseline.files[b[0]] ?? 0) - (a[1] - (baseline.files[a[0]] ?? 0)));
  console.error("Lint debt increased. Files with increases:");
  for (const [file, count] of increases) {
    console.error(`  ${file}: ${baseline.files[file] ?? 0} -> ${count}`);
    const report = reports.find((item) => item.filePath.replaceAll("\\\\", "/").replace(process.cwd().replaceAll("\\\\", "/") + "/", "") === file);
    for (const issue of (report?.messages || []).filter((item) => item.severity === 2).slice(0, 5)) {
      console.error(`    line ${issue.line ?? "?"}: ${issue.ruleId ?? "eslint"} — ${issue.message}`);
    }
  }
  process.exit(1);
}
if (currentTotal < maxAllowed) {
  console.log(`Improved by ${maxAllowed - currentTotal} lint errors since the recorded baseline.`);
} else {
  console.log("No increase in lint errors since the recorded baseline.");
}
