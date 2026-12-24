Open Markdown Lane 0.26.4 refreshes the application icon and workspace chrome ([#21](https://github.com/AniChikage/open-markdown-lane/issues/21)) and fixes Linux AppImage double-click startup on restricted user-namespace distributions ([#22](https://github.com/AniChikage/open-markdown-lane/issues/22)).

This is an independent, unofficial project, unaffiliated with Typora. If you can afford it, please [buy Typora](https://store.typora.io/) and support its official developers.

## Changes

- Redesigned the app icon (`design/icon.svg`) with a vibrant sky-to-indigo squircle, bold rounded white **M**, and warm golden lane arrow for clear legibility across 16px–1024px and both light and dark frosted sidebars.
- Replaced full-text `Open Markdown Lane` labels in tight workspace chrome: the no-folder sidebar header shows compact `Workspace` / `工作区`, the ribbon icon opens the About dialog on click, and the empty toolbar/document views display the compact brand mark.
- Updated the Linux AppImage launcher (`AppRun`) to probe user-namespace sandbox support (`unshare -U -r -m true`) and non-`nosuid` SUID `chrome-sandbox` before modifying `LD_LIBRARY_PATH`. Chromium sandboxing stays enabled whenever permitted (including Ubuntu 22.04 and Ubuntu 24.04 with an AppArmor profile), and automatically falls back to `--no-sandbox` on restricted hosts (such as default Ubuntu 24.04) so double-clicking launches cleanly. Set `OPEN_MARKDOWN_LANE_REQUIRE_SANDBOX=1` to refuse fallback.

## Downloads

- macOS 14+, Apple Silicon: DMG or ZIP.
- Windows 10/11 x64: Setup.exe or ZIP.
- Linux x64: DEB or x86_64 AppImage, plus its `.zsync` control file.

The six installers and the control file are covered by `SHA256SUMS.txt`. macOS is locally signed, not notarized; Windows is unsigned. Existing documents, settings and storage formats are preserved.

## Validation

Strict typechecks, production/demo builds, icon generation across macOS/Windows/Linux formats, and all 273 unit tests passed (including 8 new `AppRun` launcher tests covering working user namespaces, restricted fallback, paths with spaces, SUID/`nosuid` handling, and `OPEN_MARKDOWN_LANE_REQUIRE_SANDBOX=1`).

Three-platform desktop release checks passed across macOS 15 native builds/WebKit, Windows 2025 installation + Everything preview, Linux DEB + AppImage payloads, and Ubuntu 22.04/24.04 real FUSE mounts — verifying both full Chromium sandboxing with an AppArmor profile and default double-click launch without an AppArmor profile on Ubuntu 24.04. See [the verification record](docs/verification.md) for full scope and limits.
