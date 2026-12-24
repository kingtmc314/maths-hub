# 線域 / Linear Lab

A bilingual HKDSE linear-programming learning platform built with React, TypeScript, Vite and exact rational arithmetic. It includes exploration, guided practice and a timed challenge, seven original DSE-style templates, feasible-region graphs, inequality arrows, vertices, draggable objective lines, and an unknown-coefficient mode with inverse extremum solving and fixed-target parameter exploration.

[Live Vercel website](https://dse-linear-lab-vercel.vercel.app) · [Private GitHub repository](https://github.com/kingtmc314/dse-linear-lab-vercel)

## Local development

Use Node.js 22 and pnpm 10.18.0. Install dependencies with `pnpm install --frozen-lockfile`, then run `pnpm dev:static`. The development port defaults to 3000 and can be changed with `PORT`.

Run `pnpm test` for unit tests, `pnpm check` for TypeScript checks, and `pnpm build:static` to create the production website in `dist/public`.

## GitHub and Vercel

The complete project and its main-branch history are stored in the owner-confirmed GitHub repository. Import that repository into Vercel with the repository root as the Root Directory. The checked-in `vercel.json` selects Vite, pins the pnpm installation command, runs `build:static`, serves `dist/public`, and enables SPA deep links. Vercel serves existing static assets before applying the SPA fallback.

The learning platform is a static frontend: its mathematical calculations run in the browser. No database, login service, API key or backend environment variable is needed for these learning features. The retained `server/`, `shared/` and `drizzle/` starter code is preserved in Git but is not deployed as an Express service by this Vercel configuration. Do not enter server secrets as public frontend variables.

Production deployment uses the linked GitHub `main` branch. Future pushes are handled by Vercel's Git integration. Do not change the existing site's custom-domain DNS unless the owner separately requests migration; deploying a new Vercel project does not move that domain.

On 7 December 2026, the initial Vercel production deployment was confirmed READY from commit `2c05ec21e9391e054f98f7319b27a5245268f4a0`, which contains the unknown-coefficient/fixed-P feature checkpoint and deployment configuration. The public homepage, JavaScript, CSS, favicon, KaTeX font and SPA fallback returned HTTP 200. The JavaScript, CSS and favicon matched a clean local build without Manus public environment values. All 270 unit tests, TypeScript checks and the static build passed. The original custom-domain website was not republished or migrated.

## Mathematical scope

The graph supports two decision variables, including lowercase Latin and Greek letters. Nonnegative coordinates are applied only when explicitly constrained. Parameter objectives allow one selected parameter with affine coefficients and constants; the inverse solver supports bounded feasible regions and reports unique, multiple, interval, all-real or empty solution sets. Unbounded regions remain available for numerical exploration but are explicitly unsupported for inverse solving.

## Deployment references

[Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite) documents the SPA fallback. [Vercel static project configuration](https://vercel.com/docs/project-configuration/vercel-json) documents build, installation and output-directory overrides and confirms that rewrites check the filesystem by default. These settings were checked on 7 December 2026.
