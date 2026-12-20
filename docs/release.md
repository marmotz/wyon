# Release procedure

Releases are built from a `vX.Y.Z` tag on `main`. `develop` is where the work is merged; `main`
only holds what is released.

## Once: create `main`

```bash
git switch develop && git pull
git switch -c main
git push -u origin main
```

Then forbid force pushes and deletion on `main`.

## Publish a version

1. Update both branches and merge `develop` into `main`:

   ```bash
   git switch develop && git pull
   git switch main && git pull
   git merge develop
   ```

2. Turn the changesets into a version and its changelogs. `--dry-run` shows the result without
   writing anything.

   ```bash
   node scripts/changeset.mjs release
   ```

3. Review the diff, then commit, tag and push (replace `X.Y.Z`). The direct push uses the
   administrator bypass.

   ```bash
   git add -A .changeset changelog.toml CHANGELOG.md CHANGELOG.fr.md package.json package-lock.json apps/shell/package.json apps/ui/src/app/changelog/journal.generated.ts
   git commit -m "chore: release vX.Y.Z"
   git tag vX.Y.Z
   git push origin main vX.Y.Z
   ```

4. Merge `main` back into `develop`:

   ```bash
   git switch develop
   git merge main
   git push
   ```

5. Run the workflow on the tag:

   ```bash
   gh workflow run release.yml --ref vX.Y.Z
   ```

The workflow checks that the tag is on `main`, matches the version of `package.json` and has a
changelog section. It then tests and builds on Linux (AppImage, deb, rpm), Windows (NSIS) and
macOS (DMG for x64 and arm64), and publishes the GitHub release with the installers,
`SHA256SUMS` and the English notes. The release is public as soon as it is created.

## Before the first release

Only the unpacked Linux build has been tried by hand. Build the installers and try each of them
before pushing the first tag.

The binaries are not signed: Windows SmartScreen and macOS Gatekeeper warn the user. There is no
AUR package and no automatic update.
