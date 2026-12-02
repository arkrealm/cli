# ArkRealm CLI (`arkrealm`)

Official CLI for scaffolding modular full-stack starter kits and production modules from [**ArkRealm**](https://arkrealm.mukteswar.me).

* **Storefront & Module Catalog:** [arkrealm.mukteswar.me](https://arkrealm.mukteswar.me)
* **CLI & Setup Documentation:** [arkrealm.mukteswar.me/docs](https://arkrealm.mukteswar.me/docs)
* **Live Hosted Auth Demo:** [auth.mukteswar.me](https://auth.mukteswar.me)

## Quick Start

Scaffold the free demo stack into a new directory:

```bash
npx arkrealm init my-app --lite
```

Or add a module directly into an existing project:

```bash
npx arkrealm add auth-api-demo
```

## Commands

| Command | Description |
| :--- | :--- |
| `npx arkrealm init [dir] --lite` | Initialize a project with the free `auth-api-demo` starter module |
| `npx arkrealm add <module>` | Install a free module into the current project |
| `npx arkrealm add <module> --token <github_pat>` | Install a private licensed module using your GitHub Personal Access Token |

## Available Modules

* **`auth-api-demo`** *(Free / MIT)* — Session-based Express 5 + PostgreSQL 18 + Redis 8 authentication API starter module with manifest-driven file placement, `package.json` dependency merging, and `.env.example` setup.
* **`auth-api` / `auth-starter`** *(Licensed)* — Full production authentication stack with Argon2id hashing, TOTP 2FA, Google OAuth 2.0 (PKCE + One Tap), email verification, password reset flows, and Next.js 16 UI. Explore details at [arkrealm.mukteswar.me/products/auth-starter](https://arkrealm.mukteswar.me/products/auth-starter).

## Private Module Authentication

For licensed modules purchased on [**ArkRealm**](https://arkrealm.mukteswar.me), pass a read-only GitHub Personal Access Token (`Contents: Read-only`) via flag or environment variable (see the [step-by-step setup guide](https://arkrealm.mukteswar.me/docs)):

```bash
export ARKREALM_GITHUB_TOKEN=github_pat_...
npx arkrealm add auth-api
```

## License

Released under the [MIT License](./LICENSE) by [**ArkRealm**](https://arkrealm.mukteswar.me).
