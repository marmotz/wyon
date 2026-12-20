# Contributing to WYON

Bug reports and feature requests go to the
[issues](https://github.com/marmotz/wyon/issues). For anything larger than a small fix, open an
issue before writing the code. Participation follows the [code of conduct](CODE_OF_CONDUCT.md).
Contributions are licensed under [GPL-3.0-or-later](LICENSE).

## Setup

You need Node.js (the version in [`.nvmrc`](.nvmrc)) and npm 11. The first `npm install` downloads
the Electron binary and needs network access.

```bash
npm install
```

```bash
npm start
```

## Layout

| Folder | Content |
|---|---|
| `packages/core` | Pure TypeScript: file format, project operations, consistency check, links, timelines, versions, typography rules. Never touches the disk. |
| `packages/exchange` | Word, ePub, PDF, Markdown and text export; Word import. In memory only. |
| `apps/shell` | Electron: main process, sandboxed preload (`window.wyon`), disk access, native dialogs, end-to-end tests. |
| `apps/ui` | Angular interface. |
| `languages` | Language packs (interface strings and typography profile): `fr`, `en-GB`, `en-US`. |
| `scripts` | Repository scripts (changesets, release). |
| `docs` | Functional and technical documentation; `docs/ai` is generated for external AIs. |

The interface conventions (shared components) are in [CLAUDE.md](CLAUDE.md).

## Commands

Run everything from the repository root.

| Command | What it does |
|---|---|
| `npm install` | Install the dependencies of every workspace. |
| `npm run build` | Build the interface (Angular), then the shell (`apps/shell/dist`: main, preload, interface, language packs). |
| `npm start` | Build, then start the real Electron application. |
| `npm run dev` | Electron app with live reload of the interface (Angular dev server). Changes under `apps/shell` need a restart. |
| `npm test` | Unit tests of every workspace (Vitest). |
| `npm run test:scripts` | Tests of the repository scripts. |
| `npm run typecheck` | Type check of every workspace, end-to-end tests included. |
| `npm run boundaries` | Architecture rules (dependency-cruiser): core is pure, the interface never reaches the shell or Node. |
| `npm run e2e` | Build, then run the Playwright end-to-end tests on the real Electron app. |
| `npm run docs:ai -w @wyon/core` | Regenerate `docs/ai/` from the code (a unit test fails when the committed files are stale). |
| `npm run pack -w @wyon/shell` | Build an unpacked application with electron-builder (`apps/shell/release`). |
| `scripts/build-arch-package.sh` | Build a local Arch Linux package (`dist/arch`) to install with `pacman -U`. |

Development shortcuts:

- Interface alone in a browser, with a mock API: `npm start -w @wyon/ui` (Angular dev server on port 4200).
- Single test file: `npx vitest run path/to/file.spec.ts` from the workspace folder.

### End-to-end tests

The tests start the built application headless on Linux (`--ozone-platform=headless`), so no display
server and no `xvfb` are needed. Each launch has its own user-data folder and a temporary project
folder. Native file dialogs are replaced from the test, in the main process; the application
contains no test code.

- `WYON_E2E_HEADED=1 npm run e2e` shows the window.
- `WYON_E2E_SHOTS=/some/folder npm run e2e` also saves a screenshot of every main screen.

## Changesets

Every change adds one changeset in `.changeset/`, with a text in English and in French written for
the users:

```bash
node scripts/changeset.mjs add
```

Use `node scripts/changeset.mjs add --type none` when the users see no effect. Types and format are
described in [.changeset/README.md](.changeset/README.md). Do not edit the changelogs by hand.

## Pull requests

1. Branch from `develop` and open the pull request against `develop` (`main` only holds releases).
2. Include the tests of your change.
3. Check that `npm run typecheck`, `npm test`, `npm run test:scripts`, `npm run boundaries` and, for
   a change of behaviour, `npm run e2e` pass.
4. Write commit messages as [Conventional Commits](https://www.conventionalcommits.org/), in English.

Releases are described in [docs/release.md](docs/release.md).

## Packaging

`electron-builder` is configured in `apps/shell/package.json` (AppImage, deb and rpm on Linux, NSIS
on Windows, DMG on macOS). See "Limits and not done" in
[docs/technical/architecture.md](docs/technical/architecture.md) for what has not been tried.
