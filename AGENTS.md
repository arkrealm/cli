# AGENTS.md

## Project Overview

ArkRealm CLI (`arkrealm`) is a zero-bloat Node.js 24 TypeScript CLI that scaffolds ArkRealm full-stack authentication workspaces and injects manifest-driven modules via `giget`.

## Architecture Rules

- **Entrypoint** (`src/index.ts`): Parses CLI arguments, downloads templates via `giget`, copies bundled Docker Compose templates, and applies `module.manifest.json` rules.
- **Registry** (`src/registry.json`): Single source of truth mapping module/template names to GitHub repositories (`github:arkrealm/<repo>`), tiers (`free` | `paid`), and `standalone` flags.
- **Templates** (`templates/`): Bundled `docker-compose.lite.yml` and `docker-compose.paid.yml` copied into `dist/templates/` at build time.

## Security Rules

- Never log, persist, or write GitHub Personal Access Tokens (`--token` or `ARKREALM_GITHUB_TOKEN`) to disk, `.env` files, or console output.
- Never hard-code credentials or private repository secrets.
- Clean up `.arkrealm-tmp` in `finally` blocks even when template downloads or manifest steps fail.

## Dependency & Runtime Rules

- Keep dependencies minimal (`giget` + Node built-ins) so `npx arkrealm` executes fast without heavy transitive trees.
- Maintain ESM (`"type": "module"`) and Node 24 compatibility (`NodeNext` module resolution).
- Ensure `npm run build` copies both `src/registry.json` and `templates/` into `dist/` and sets `+x` on `dist/index.js`.

## Verification Rules

Before tagging a release (`v*`):

```bash
npm run typecheck
npm run build
npm pack --dry-run
node dist/index.js --help
```

## Product Scope

- Keep the CLI focused on scaffolding ArkRealm repositories and applying `module.manifest.json` packages.
- Do not add telemetry, analytics, interactive prompt frameworks, or network calls outside GitHub template downloads.