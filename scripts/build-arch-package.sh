#!/usr/bin/env bash
# Build an Arch Linux package (wyon) from the working tree, uncommitted changes included,
# to install it by hand. Nothing is published.
#
# Usage: scripts/build-arch-package.sh [revision]
#   revision: the package revision (`pkgrel`), an integer >= 1. Default: 1.
# Output, in dist/arch (or $DIST_DIR): wyon-<version>-<revision>-x86_64.pkg.tar.zst.
# Prints the package path on stdout, and the `pacman -U` command to install it on stderr.
#
# Requires: node, npm (dependencies installed) and makepkg.
# Overrides, meant for tests: $NPM, $NPX, $MAKEPKG, $UNPACKED_DIR.
set -euo pipefail

pkgrel=${1-1}
if [[ $# -gt 1 || ! $pkgrel =~ ^[1-9][0-9]*$ ]]; then
  echo "usage: $0 [revision] (an integer >= 1)" >&2
  exit 1
fi

root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"

npm=${NPM:-npm}
npx=${NPX:-npx}
makepkg=${MAKEPKG:-makepkg}
dist=${DIST_DIR:-dist/arch}
unpacked=${UNPACKED_DIR:-apps/shell/release/linux-unpacked}

pkgver=$(node -p "require('./apps/shell/package.json').version")

"$npm" run build >&2
(cd apps/shell && "$npx" electron-builder --linux --x64 --dir --publish never >&2)

mkdir -p "$dist"
dist=$(cd "$dist" && pwd)
builddir="$dist/build"
rm -rf "$builddir"
mkdir -p "$builddir"
trap 'rm -rf "$builddir"' EXIT

cp -r "$unpacked" "$builddir/app"
cp packaging/arch/wyon.desktop LICENSE "$builddir/"
cp apps/shell/build/icon.svg "$builddir/wyon.svg"
sed -e "s|@PKGVER@|${pkgver}|g" -e "s|@PKGREL@|${pkgrel}|g" \
  packaging/arch/PKGBUILD.in > "$builddir/PKGBUILD"

echo "building wyon ${pkgver}-${pkgrel}" >&2
# --nodeps: nothing is compiled by makepkg.
(cd "$builddir" && PKGDEST="$dist" "$makepkg" --force --cleanbuild --nodeps >&2)
package=$(cd "$builddir" && PKGDEST="$dist" "$makepkg" --packagelist)

echo "$package"
{
  echo
  echo "install it with:"
  echo "  sudo pacman -U $package"
} >&2
