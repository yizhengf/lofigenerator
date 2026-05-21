import fs from "node:fs";
import path from "node:path";

const frontendRoot = process.cwd();
const entries = fs.readdirSync(frontendRoot, { withFileTypes: true });
const targets = entries.filter(
  (entry) => entry.isDirectory() && (entry.name === ".next" || entry.name.startsWith(".next.")),
);

const removed = [];

for (const entry of targets) {
  const absolutePath = path.join(frontendRoot, entry.name);
  fs.rmSync(absolutePath, { recursive: true, force: true });
  removed.push(entry.name);
}

if (removed.length) {
  console.log(`[reset-next-cache] removed: ${removed.join(", ")}`);
} else {
  console.log("[reset-next-cache] no cache directories found");
}
