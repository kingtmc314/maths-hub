import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, rmSync, copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { build as buildServer } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const staticMode = args.includes("--static");
const base = args.find(arg => arg.startsWith("--base="))?.slice(7) || "/";
if (!base.startsWith("/") || !base.endsWith("/") || base.includes("..")) {
  throw new Error("Use an absolute deployment base ending in /.");
}
const env = { ...process.env };
// No browser-visible provider secret is needed by this calculator.
// Server-side credentials are not copied into the public client bundle.
for (const name of Object.keys(env)) {
  if (/^VITE_.*(?:KEY|TOKEN|SECRET|PASSWORD)/i.test(name)) delete env[name];
}
Object.assign(env, {
  VITE_BASE_URL: base,
  VITE_STATIC_MODE: String(staticMode),
  VITE_PUBLIC_EXPORT: "true",
});
const result = spawnSync(process.execPath,
  [path.join(root, "node_modules/vite/bin/vite.js"), "build"],
  { cwd: root, env, stdio: "inherit" });
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);
const output = path.join(root, "dist/public");
rmSync(path.join(output, "__manus__"), { recursive: true, force: true });
const indexPath = path.join(output, "index.html");
const html = readFileSync(indexPath, "utf8").replace(
  /<script\b[^>]*\bdata-website-id\b[^>]*>[\s\S]*?<\/script>/gi, ""
);
writeFileSync(indexPath, html);
if (/manus-runtime|__manus__/.test(html)) {
  throw new Error("Public output unexpectedly includes a managed debug runtime.");
}
if (staticMode) {
  copyFileSync(path.join(output, "index.html"), path.join(output, "404.html"));
  writeFileSync(path.join(output, ".nojekyll"), "");
} else {
  // Vercel's plain TS transpilation does not resolve extensionless ESM or
  // tsconfig aliases at runtime. Bundle local server modules before tracing.
  await buildServer({
    absWorkingDir: root,
    entryPoints: ["server/vercelApi.ts"],
    outfile: "dist/vercel-api.js",
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    packages: "external",
    tsconfig: "tsconfig.json",
  });
}
console.log(`Public build complete: ${staticMode ? "static Pages" : "Vercel + API"}, base ${base}`);
