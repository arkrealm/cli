#!/usr/bin/env node
import { downloadTemplate } from "giget";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  cpSync,
  copyFileSync,
  rmSync,
  mkdirSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import registry from "./registry.json" with { type: "json" };

type RegistryEntry = {
  repo: string;
  tier: "free" | "paid";
  standalone?: boolean;
  description: string;
};

type ModuleManifest = {
  name: string;
  version?: string;
  files?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  env?: Record<string, string> | string[];
  postInstall?: string[];
};

const __dirname = dirname(fileURLToPath(import.meta.url));
const modules = registry as Record<string, RegistryEntry>;

function getCliVersion(): string {
  const pkgPath = resolve(__dirname, "..", "package.json");
  if (!existsSync(pkgPath)) return "0.0.0";
  const pkg = JSON.parse(readFileSync(pkgPath, "utf-8")) as { version?: string };
  return pkg.version ?? "0.0.0";
}

function mergePackageJson(targetRoot: string, manifest: ModuleManifest) {
  const pkgPath = join(targetRoot, "package.json");
  if (!existsSync(pkgPath)) return;

  const pkg = JSON.parse(readFileSync(pkgPath, "utf-8"));
  let updated = false;

  if (manifest.dependencies && Object.keys(manifest.dependencies).length > 0) {
    pkg.dependencies = {
      ...(pkg.dependencies ?? {}),
      ...manifest.dependencies,
    };
    updated = true;
  }

  if (
    manifest.devDependencies &&
    Object.keys(manifest.devDependencies).length > 0
  ) {
    pkg.devDependencies = {
      ...(pkg.devDependencies ?? {}),
      ...manifest.devDependencies,
    };
    updated = true;
  }

  if (updated) {
    writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
    console.log("  Updated package.json dependencies");
  }
}

function mergeEnvExample(
  targetRoot: string,
  env?: Record<string, string> | string[],
) {
  if (!env) return;

  const envPath = join(targetRoot, ".env.example");
  const existing = existsSync(envPath) ? readFileSync(envPath, "utf-8") : "";
  const lines = existing ? existing.split("\n") : [];

  const entries: [string, string][] = Array.isArray(env)
    ? env.map((k) => [k, ""])
    : Object.entries(env);

  let added = 0;
  for (const [key, defaultVal] of entries) {
    const alreadyExists = lines.some((line) => line.startsWith(`${key}=`));
    if (!alreadyExists) {
      lines.push(`${key}=${defaultVal}`);
      added++;
    }
  }

  if (added > 0) {
    writeFileSync(
      envPath,
      lines.filter((l, i) => i < lines.length - 1 || l !== "").join("\n") +
        "\n",
    );
    console.log(`  Added ${added} variable(s) to .env.example`);
  }
}

async function scaffoldStandaloneApp(
  moduleName: string,
  workspaceRoot: string,
  envTargetFile: ".env" | ".env.local",
  token?: string,
  force = false,
) {
  const entry = modules[moduleName];
  if (!entry) {
    throw new Error(`Unknown module "${moduleName}".`);
  }

  if (entry.tier === "paid" && !token) {
    throw new Error(
      `"${moduleName}" requires GitHub access. Pass --token <github_pat> or set ARKREALM_GITHUB_TOKEN.`,
    );
  }

  const destDir = join(workspaceRoot, moduleName);
  if (existsSync(destDir) && !force) {
    console.log(
      `Skipped ${moduleName} (already exists; pass --force to overwrite)`,
    );
    return;
  }

  console.log(`Downloading ${moduleName} (${entry.repo})...`);

  await downloadTemplate(entry.repo, {
    dir: destDir,
    force: true,
    auth: entry.tier === "paid" ? token : undefined,
  });

  const envExample = join(destDir, ".env.example");
  const envDest = join(destDir, envTargetFile);
  if (existsSync(envExample) && !existsSync(envDest)) {
    copyFileSync(envExample, envDest);
    console.log(`  Created ${moduleName}/${envTargetFile} from .env.example`);
  }

  console.log(`Done: ${moduleName}\n`);
}

function copyComposeTemplate(
  targetRoot: string,
  tier: "lite" | "paid",
  force = false,
) {
  const templatePath = join(__dirname, "templates", `docker-compose.${tier}.yml`);
  const destPath = join(targetRoot, "docker-compose.yml");
  if (!existsSync(templatePath)) {
    throw new Error(`Missing bundled template: ${templatePath}`);
  }
  if (existsSync(destPath) && !force) {
    console.log(
      "Skipped docker-compose.yml (already exists; pass --force to overwrite)\n",
    );
    return;
  }
  copyFileSync(templatePath, destPath);
  console.log("Created docker-compose.yml\n");
}

async function installModule(
  moduleName: string,
  targetRoot: string,
  token?: string,
  force = false,
) {
  const entry = modules[moduleName];
  if (!entry) {
    throw new Error(
      `Unknown module "${moduleName}". Available: ${Object.keys(modules).join(", ")}`,
    );
  }

  if (entry.standalone) {
    const flagHint = entry.tier === "free" ? " --lite" : " --token <github_pat>";
    throw new Error(
      `"${moduleName}" is a standalone starter app, not an injectable module. Run "arkrealm init <dir>${flagHint}" instead.`,
    );
  }

  if (entry.tier === "paid" && !token) {
    throw new Error(
      `"${moduleName}" is a paid module. Pass --token <github_pat> or set ARKREALM_GITHUB_TOKEN.`,
    );
  }

  const tmpDir = join(targetRoot, ".arkrealm-tmp", moduleName);
  console.log(`Downloading ${moduleName} (${entry.repo})...`);

  try {
    await downloadTemplate(entry.repo, {
      dir: tmpDir,
      force: true,
      auth: entry.tier === "paid" ? token : undefined,
    });

    const manifestPath = join(tmpDir, "module.manifest.json");
    if (!existsSync(manifestPath)) {
      throw new Error(
        `"${moduleName}" does not include a module.manifest.json file.`,
      );
    }

    const manifest = JSON.parse(
      readFileSync(manifestPath, "utf-8"),
    ) as ModuleManifest;
    console.log(`Applying manifest for ${manifest.name}...`);

    if (manifest.files) {
      for (const [srcRel, destRel] of Object.entries(manifest.files)) {
        const srcPath = join(tmpDir, srcRel);
        const destPath = join(targetRoot, destRel);
        if (existsSync(srcPath)) {
          if (existsSync(destPath) && !force) {
            console.log(
              `  Skipped ${destRel} (already exists; pass --force to overwrite)`,
            );
            continue;
          }
          mkdirSync(join(destPath, ".."), { recursive: true });
          cpSync(srcPath, destPath, { recursive: true });
          console.log(`  Copied ${srcRel} -> ${destRel}`);
        }
      }
    }

    mergePackageJson(targetRoot, manifest);
    mergeEnvExample(targetRoot, manifest.env);

    if (manifest.postInstall?.length) {
      console.log("\n  Next steps:");
      for (const step of manifest.postInstall) {
        console.log(`    - ${step}`);
      }
    }

    console.log(`Done: ${moduleName}\n`);
  } finally {
    rmSync(join(targetRoot, ".arkrealm-tmp"), { recursive: true, force: true });
  }
}

function getFlagValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  return idx !== -1 ? args[idx + 1] : undefined;
}

function printHelp() {
  console.log(`ArkRealm CLI v${getCliVersion()}\n`);
  console.log("Commands:");
  console.log(
    "  arkrealm init [dir] --lite              Scaffold free full-stack demo (auth-api-demo + auth-ui-demo)",
  );
  console.log(
    "  arkrealm init [dir] --token <pat>       Scaffold paid full-stack starter (auth-api + auth-ui)",
  );
  console.log(
    "  arkrealm add <module> [--token <pat>]   Inject a manifest-based module into an existing project",
  );
  console.log("\nOptions:");
  console.log("  --force           Overwrite existing files and directories");
  console.log("  --lite            Use free public demo repositories");
  console.log("  --token <pat>     GitHub Personal Access Token (or set ARKREALM_GITHUB_TOKEN)");
  console.log("  -v, --version     Show CLI version");
  console.log("  -h, --help        Show this help message");
  console.log("\nAvailable entries:", Object.keys(modules).join(", "));
}

async function main() {
  const args = process.argv.slice(2);
  const command = args[0];
  const force = args.includes("--force");

  if (args.includes("-v") || args.includes("--version")) {
    console.log(getCliVersion());
    return;
  }

  if (!command || args.includes("-h") || args.includes("--help")) {
    printHelp();
    return;
  }

  const token =
    getFlagValue(args, "--token") ?? process.env.ARKREALM_GITHUB_TOKEN;

 if (command === "add") {
    const moduleName = args[1] && !args[1].startsWith("--") ? args[1] : undefined;
    if (!moduleName) {
      console.error("Usage: arkrealm add <module-name> [--token <github_pat>] [--force]");
      process.exit(1);
    }
    await installModule(moduleName, process.cwd(), token, force);
    return;
  }

  if (command === "init") {
    const isLite = args.includes("--lite");
    const dirArg = args[1] && !args[1].startsWith("--") ? args[1] : ".";
    const targetRoot = resolve(process.cwd(), dirArg);
    mkdirSync(targetRoot, { recursive: true });

    if (isLite) {
      console.log(
        `Initializing ArkRealm Lite full-stack demo in ${targetRoot}...\n`,
      );
      await scaffoldStandaloneApp(
        "auth-api-demo",
        targetRoot,
        ".env",
        token,
        force,
      );
      await scaffoldStandaloneApp(
        "auth-ui-demo",
        targetRoot,
        ".env.local",
        token,
        force,
      );
      copyComposeTemplate(targetRoot, "lite", force);

      console.log("ArkRealm Lite stack ready! Start all services with:\n");
      if (dirArg !== ".") {
        console.log(`  cd ${dirArg} && docker compose up --build -d\n`);
      } else {
        console.log("  docker compose up --build -d\n");
      }
      console.log("Endpoints:");
      console.log("  UI:  http://localhost:3001");
      console.log("  API: http://localhost:3000/docs\n");
      return;
    }

    if (!token) {
      throw new Error(
        "Pass --lite for the free demo, or provide --token <github_pat> (or ARKREALM_GITHUB_TOKEN) for the full production starter.",
      );
    }

    console.log(
      `Initializing ArkRealm Production full-stack starter in ${targetRoot}...\n`,
    );
    await scaffoldStandaloneApp("auth-api", targetRoot, ".env", token, force);
    await scaffoldStandaloneApp(
      "auth-ui",
      targetRoot,
      ".env.local",
      token,
      force,
    );
    copyComposeTemplate(targetRoot, "paid", force);

    console.log("ArkRealm Production stack ready! Next steps:\n");
    console.log("  1. Review secrets in auth-api/.env and auth-ui/.env.local");
    if (dirArg !== ".") {
      console.log(`  2. cd ${dirArg} && docker compose up --build -d\n`);
    } else {
      console.log("  2. docker compose up --build -d\n");
    }
    console.log("Endpoints:");
    console.log("  UI:  http://localhost:3001");
    console.log("  API: http://localhost:3000/docs\n");
    return;
  }

  printHelp();
  process.exit(1);
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
