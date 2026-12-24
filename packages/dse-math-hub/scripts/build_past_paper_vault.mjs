#!/usr/bin/env node
/** GitHub vault builder compatibility entry point. Password is supplied at runtime only. */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

if (!process.env.PAST_PAPER_PASSWORD) {
  throw new Error("Supply PAST_PAPER_PASSWORD at runtime; never commit it.");
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = [path.join(root, "scripts/build_github_vault.py"), "--upload", "--verify", "--activate"];
if (process.env.GITHUB_ASSET_REPOSITORY) args.push("--repo", process.env.GITHUB_ASSET_REPOSITORY);
if (process.env.GITHUB_VAULT_TAG) args.push("--tag", process.env.GITHUB_VAULT_TAG);
if (process.env.PAST_PAPER_WORK_DIR) args.push("--work", process.env.PAST_PAPER_WORK_DIR);
const result = spawnSync("python3", args, { cwd: root, stdio: "inherit", env: process.env });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
