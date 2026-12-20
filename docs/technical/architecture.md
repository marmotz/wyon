# Code organisation, tests and distribution

Topic 9 of the [technical plan](README.md). Extends T5 (business logic separated from the interface and the shell). The prototypes were merged into the repository (npm workspaces): see "Implementation status" at the end of the document.

**Decisions: T34 to T38.**

## Organisation (T34, T35)

```
wyon/
  packages/
    core/        pure TypeScript: format, links, timelines, versions, typography rules
    exchange/    Word, ePub, PDF, Markdown, text: in memory only
  apps/
    shell/       Electron: main process, preload, disk access
    ui/          Angular: interface
  languages/     language packs (interface strings and typography profile)
  docs/          including docs/ai, generated for external AIs
```

- **`core` never touches the disk or the system.** It receives an interface (`ProjectStore`) that `shell` implements with `fs` and that a test implements in memory. Example from the prototype: `checkProject(store)` reads the sheets, applies tolerant reading (T12) and the link check (T16); the disk adapter is in `apps/shell/src/fs-store.ts` and refuses to leave the project folder.
- **The main process owns disk, export and import.** The Angular interface calls a narrow typed API (`WyonApi`, defined in `core`) exposed through `contextBridge`. `ipcRenderer` is never exposed.
- Window settings: `contextIsolation` and `sandbox` enabled, `nodeIntegration` disabled (values of Electron's reference application), opening windows and navigation refused.

### Automatic safeguards

| Mechanism | What it prevents | Verified by |
|---|---|---|
| `core` compiled with `lib: ES2023` and without Node types (`types: []`) | Importing `node:fs`, using `document` or `process` | 4 tests that compile faulty files |
| `dependency-cruiser` rules (`npm run boundaries`) | `core` to Node, Electron, Angular or an application; `ui` to `shell` or Node; `shell` to `ui` | 5 tests on faulty and clean trees; check of the real tree: no violation (33 modules) |

## Tests (T36)

| Layer | Tool | Prototype |
|---|---|---|
| Logic (`core`, disk adapter) | Vitest | 52 tests in `core` (9 of them boundary tests), 4 in `shell` |
| Angular components | Vitest via `ng test` | 3 tests (report display, cancellation, outside the shell) |
| End to end | Playwright 1.66.0 (`_electron.launch`) | See "Implementation status" |

End-to-end tests replace the native dialog box with a call in the main process (`dialog.showOpenDialog`), without test code in the application. Isolation is verified from inside the page: no `require`, `process` or `ipcRenderer`, and `window.wyon` exposes only `openProject`. **Validity check:** when the navigation guards are removed, the isolation test fails (navigation to an external page observed).

## Distribution (T37)

**electron-builder 26.18.0 (MIT)**, one configuration file for three systems: AppImage, deb and rpm on Linux, NSIS on Windows, DMG on macOS. The automatic updates of `electron-updater` 6.8.11 cover these same targets, but they are **out of the first version**: they assume a publication server and a network call, to be decided separately. Electron Forge was discarded: no official AppImage maker on npm.

Tried on Linux (CachyOS, x64):

| Target | Result |
|---|---|
| Unpacked application (`--dir`) | Built (276 MB), launched by Playwright: `isPackaged` true, window open, button active |
| AppImage | Built (126 MB), launched for 8 s without crashing (with `--appimage-extract-and-run`) |
| deb | Built (101 MB) by `fpm` downloaded by the tool, without `dpkg-deb` installed |
| rpm | **Failure**: `rpmbuild` missing on the build machine |
| NSIS (Windows), DMG (macOS) | **Not tried** |

## Findings to remember (T38)

- **A single TypeScript version: 6.0.** Angular 22 imposes `>=6.0 <6.1` (peer of `compiler-cli`); `dependency-cruiser` does not handle TypeScript 7.0. The `editor` (6.0), `word`, `versions` and `typography` (7.0.2) prototypes will have to be aligned at the merge.
- **npm 11 blocks install scripts by default.** Approvals are declared in `allowScripts` (`esbuild` approved, `@parcel/watcher`, `lmdb`, `msgpackr-extract` and `electron-winstaller` refused; this list is to be reread when the real repository is created).
- **The Electron binary is downloaded on first launch** ("Downloading Electron binary"). The continuous integration machine will need the network, or a cache, at this step.
- **electron-builder requires an exact Electron version** (`45.7.0`, not `^45.7.0`).
- **Metadata is needed**: `homepage` and maintainer for the deb; `executableName`, otherwise the executable takes the package name (`@wyonshell`); `artifactName`, otherwise the deb path contains `@wyon/`.
- The interface is loaded through `file://` in Electron with an empty `<base href="">` (the `--base-href ./` of the prototype broke reloading, see above): Angular module scripts work, no custom protocol needed.
- A synchronous `throw` in the disk adapter broke the expected promises (`read` had to be `async`): fixed, the folder-escape test covers it.

## Implementation status

- **Unit tests**: Vitest in `core`, `exchange` and `shell`; Angular components via `ng test`. A test of the `shell` package compiles the preload and verifies that it only asks for `electron`: the preload runs in a sandbox that loads no Node module, and a transitive dependency (the YAML library reads `process`) had made it fail silently, without `window.wyon`. The preload therefore imports its operation names through `@wyon/core/operations`, a lightweight entry of `core`.
- **End to end** (`apps/shell/e2e`, `npm run e2e`): built Electron application, run headless (`--ozone-platform=headless`, window resized by the test because the platform opens a 1-pixel one), one data folder per launch, a temporary project folder. Native dialogs are replaced from the test, in the main process (`dialog.showOpenDialog`, `dialog.showSaveDialog`), without test code in the application. Journeys: project creation, capture and classification, sheet and link written on both sides, writing with a check of the Markdown file and typographic characters, plan reordered with the keyboard and written to `plan.yaml`, Markdown export to a file (and cancellation), saved language change, isolation, reload. Each test fails if an error remains in the page console.
- **Defects found by these tests on the real application** (all fixed): preload not loaded (above); `inject()` called after an `await` in the application initializer (NG0203); `<base href="./">` which, with hash routing, made the URL point to the folder and not to `index.html`: a reload (Ctrl+R) gave `ERR_FILE_NOT_FOUND` (the base is now empty); link map cards distorted by the Foblex Flow theme.
- **Screenshots**: `WYON_E2E_SHOTS=folder npm run e2e` saves the main screens of a filled project.

## Limits and not done

- **Windows and macOS**: packages neither built nor tested; building a DMG requires macOS. Continuous integration on three systems is necessary (not configured).
- **Code signing** and notarisation: not studied; certificates are needed (cost and procedures not verified). electron-builder does not sign Linux packages (documentation).
- **Automatic updates**: not done (see above).
- **Window reload**: the main process keeps the project open, but the interface starts again from the projects screen (reopen from the recent ones).
- **Hot reload** during development (live Angular in Electron): not tried.
- **Continuous integration**, publication, version and changelog: not handled.
- **Size**: 100 to 126 MB per package, before adding Tiptap and other dependencies.
