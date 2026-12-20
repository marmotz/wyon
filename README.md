# WYON

WYON (Write Your Own Novel) is a desktop application for writing short stories and novels and for
organising the ideas that lead to them: quick notes, a story bible with a link map, a plan and
timelines, a rich-text editor with per-language typography, versions, progress tracking, and
exchange with editors through Word.

Projects are plain folders of Markdown and YAML files that you own. WYON has no AI and no server;
an external AI can work on your files with the documentation and skills in
[docs/ai/](docs/ai/README.md).

The interface is available in English and French.

![The editor with the plan of the book](docs/images/writing.png)

| Story bible | Plan |
|---|---|
| ![A character sheet in the story bible](docs/images/bible.png) | ![The plan of a book as a tree](docs/images/plan.png) |

## Installation

Installers are published on the [releases page](https://github.com/marmotz/wyon/releases). If the
page is empty, no version has been released yet: [build WYON from source](CONTRIBUTING.md#setup).

Each release lists the SHA-256 sums of its files in `SHA256SUMS`. There is no automatic update:
download the new version to upgrade.

### Linux

| Package | Install |
|---|---|
| AppImage | Make the file executable (`chmod +x wyon-*.AppImage`), then run it. |
| deb (Debian, Ubuntu) | `sudo apt install ./wyon-*.deb` |
| rpm (Fedora, openSUSE) | `sudo dnf install ./wyon-*.rpm` or `sudo zypper install ./wyon-*.rpm` |

### Windows

Run the `.exe` installer.

The binaries are not signed, so Windows SmartScreen shows "Windows protected your PC". Click
**More info**, then **Run anyway**.

### macOS

Open the DMG for your processor (`x64` for Intel, `arm64` for Apple silicon) and drag WYON to
Applications.

The application is not signed, so Gatekeeper blocks its first start. Try to open it once, then go
to **System Settings > Privacy & Security** and click **Open Anyway**. If macOS says the
application is damaged, remove the quarantine attribute:

```bash
xattr -dr com.apple.quarantine /Applications/WYON.app
```

Only do this for a file downloaded from the releases page of this repository.

## Documentation

- [Documentation](docs/README.md)
- [Architecture](docs/technical/architecture.md)
- [Changelog](CHANGELOG.md)

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md). To report a
vulnerability, see [SECURITY.md](SECURITY.md).

## License

WYON is free software under the [GNU General Public License v3.0 or later](LICENSE). The licenses of
the bundled third-party components ship with the application, in `THIRD-PARTY-LICENSES.txt`.
