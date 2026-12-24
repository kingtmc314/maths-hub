import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
let commit = process.env.VERCEL_GIT_COMMIT_SHA;
if (!commit) {
  try { commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(); }
  catch { commit = "unknown"; }
}
mkdirSync("client/public", { recursive: true });
writeFileSync("client/public/build-info.json", JSON.stringify({ app: "DualCalc", commit, builtAt: new Date().toISOString() }, null, 2) + "\n");
console.log(`DualCalc build source: ${commit}`);
