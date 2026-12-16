# WYON

WYON (Write Your Own Novel) is a desktop application for writing short stories and novels and for organising the ideas that lead to them: quick capture, inbox, story bible with a link map, plan and timelines, a rich-text editor with per-language typography, versions, progress tracking, and exchange with editors through Word.

Projects are plain folders of Markdown and YAML files that the author owns. WYON has no AI and no server; an external AI can work on the files with the documentation and skills in [docs/ai/](docs/ai/README.md).

Documentation (in French): [docs/README.md](docs/README.md). Architecture: [docs/technical/architecture.md](docs/technical/architecture.md).

## Layout

| Folder | Content |
|---|---|
| `packages/core` | Pure TypeScript: file format, project operations, consistency check, links, timelines, versions, typography rules. Never touches the disk. |
| `packages/exchange` | Word, ePub, PDF, Markdown and text export; Word import. In memory only. |
| `apps/shell` | Electron: main process, sandboxed preload (`window.wyon`), disk access, native dialogs, end-to-end tests. |
| `apps/ui` | Angular interface. |
| `languages` | Language packs (interface strings and typography profile): `fr`, `en-GB`, `en-US`. |
| `docs` | Functional and technical documentation; `docs/ai` is generated for external AIs. |

## Requirements

Node.js and npm 11. Developed with Node 26 and npm 11.19; no other version was tried. The first `npm install` downloads the Electron binary and needs network access.

## Commands

Run everything from the repository root.

| Command | What it does |
|---|---|
| `npm install` | Install the dependencies of every workspace. |
| `npm run build` | Build the interface (Angular), then the shell (`apps/shell/dist`: main, preload, interface, language packs). |
| `npm start` | Build, then start the real Electron application. |
| `npm run dev` | Electron app with live reload of the interface (Angular dev server). Changes under `apps/shell` need a restart. |
| `npm test` | Unit tests of every workspace (Vitest). |
| `npm run typecheck` | Type check of every workspace, end-to-end tests included. |
| `npm run boundaries` | Architecture rules (dependency-cruiser): core is pure, the interface never reaches the shell or Node. |
| `npm run e2e` | Build, then run the Playwright end-to-end tests on the real Electron app. |
| `npm run docs:ai -w @wyon/core` | Regenerate `docs/ai/` from the code (a unit test fails when the committed files are stale). |
| `npm run pack -w @wyon/shell` | Build an unpacked application with electron-builder (`apps/shell/release`). |

Development shortcuts:

- Interface alone in a browser, with a mock API: `npm start -w @wyon/ui` (Angular dev server on port 4200).
- Single test file: `npx vitest run path/to/file.spec.ts` from the workspace folder.

### End-to-end tests

The tests start the built application headless (`--ozone-platform=headless`), so no display server and no `xvfb` are needed. Each launch has its own user-data folder and a temporary project folder. Native file dialogs are replaced from the test, in the main process; the application contains no test code.

- `WYON_E2E_HEADED=1 npm run e2e` shows the window.
- `WYON_E2E_SHOTS=/some/folder npm run e2e` also saves a screenshot of every main screen.
- On a machine without the Electron binary, the first run downloads it.

## Packaging

`electron-builder` is configured in `apps/shell/package.json` (AppImage, deb and rpm on Linux, NSIS on Windows, DMG on macOS). Only the Linux unpacked build was tried; see "Limites" in [docs/technical/architecture.md](docs/technical/architecture.md).
