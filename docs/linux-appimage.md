# Running the Linux AppImage

Use the x64 AppImage from the [0.26.4 release](https://github.com/AniChikage/open-markdown-lane/releases/tag/v0.26.4) and verify its SHA-256 checksum. Make it executable, then run it as your ordinary user. The DEB is the recommended Ubuntu installation, with desktop and file associations included.

```sh
chmod +x Open-Markdown-Lane-0.26.4-x86_64.AppImage
./Open-Markdown-Lane-0.26.4-x86_64.AppImage
```

## Updates with AppImageUpdate

Starting with 0.24.5, the AppImage embeds the standard GitHub Releases update channel and each release includes `Open-Markdown-Lane-VERSION-x86_64.AppImage.zsync`. The control file is included in `SHA256SUMS.txt`. Keep the AppImage in a directory you can write to.

Use the upstream [AppImageUpdate tools](https://github.com/AppImageCommunity/AppImageUpdate/releases) to check and install an update. With `appimageupdatetool` on your PATH:

```sh
appimageupdatetool --check-for-update ./Open-Markdown-Lane-0.26.4-x86_64.AppImage
appimageupdatetool --remove-old ./Open-Markdown-Lane-0.26.4-x86_64.AppImage
```

`--remove-old` removes the prior AppImage after the updater verifies the new file. Documents, recovery data and settings remain in their existing data directories. The embedded `latest` channel follows stable GitHub releases; AppImageUpdate discovers the matching x86_64 `.zsync` asset and reuses unchanged data blocks. Standard update discovery starts with 0.24.5; older downloads need a manual first upgrade.

The release pipeline validates the reserved ELF update section through the actual runtime, checks the `.zsync` filename, download URL, size, SHA-1 and block checksums, and runs the real upstream updater against an isolated copy of the previous public AppImage. The pre-release HTTP fixture exercises range requests, delta reuse, no-update detection and failure retention. A separate check after publishing uses the real GitHub stable channel and public assets, then verifies the resulting SHA-256 and embedded discovery without an override. Tests use disposable files and leave original profiles untouched.

See the [AppImage update specification](https://docs.appimage.org/packaging-guide/optional/updates.html) for the external update mechanism.

## FUSE runtime

The current package uses a FUSE 2 AppImage runtime. Ubuntu 22.04 needs `libfuse2`; Ubuntu 24.04 and newer use `libfuse2t64`. Keep the distribution's existing FUSE 3 package. See the [AppImage project's FUSE instructions](https://github.com/AppImage/AppImageKit/wiki/FUSE).

```sh
# Ubuntu 22.04
sudo apt install libfuse2
# Ubuntu 24.04 and newer
sudo apt install libfuse2t64
```

To inspect a real mount, run `./Open-Markdown-Lane-0.26.4-x86_64.AppImage --appimage-mount`. While it remains running, inspect the printed directory with `findmnt --target /printed/mountpoint`. Its filesystem type should start with `fuse`. Press Ctrl+C to unmount. This is different from `--appimage-extract`.

## Ubuntu's user namespace restriction

Chromium uses unprivileged user namespaces for its sandbox on Linux. When user namespaces are available (such as Ubuntu 22.04, distributions without AppArmor userns restrictions, or Ubuntu 24.04 with an application-specific AppArmor profile), the AppImage launcher keeps Chromium's sandbox enabled.

On Ubuntu 24.04+ with default `kernel.apparmor_restrict_unprivileged_userns=1` and no application AppArmor profile, neither unprivileged user namespaces nor a root-owned SUID `chrome-sandbox` inside a FUSE mount can initialize. To allow double-clicking the AppImage from a file manager without requiring manual terminal flags, `AppRun` probes namespace capability (`unshare -U -r -m true`) and automatically launches with `--no-sandbox` only when sandboxing is unavailable (emitting a notice on stderr). Set `OPEN_MARKDOWN_LANE_REQUIRE_SANDBOX=1` if you want startup to refuse this fallback.

For full Chromium sandboxing on Ubuntu 24.04+, install the DEB package or allow user namespaces for the verified AppImage with an application-specific AppArmor profile. The following example grants that permission only to the exact executable path in the profile; the system-wide restriction stays enabled. Only do this for an AppImage you trust, and update the path after moving or renaming it.

Save this as `/etc/apparmor.d/open-markdown-lane-appimage`, replacing the example with your actual absolute AppImage path:

```text
abi <abi/4.0>,
include <tunables/global>
profile open-markdown-lane-appimage "/absolute/path/Open-Markdown-Lane-0.26.4-x86_64.AppImage" flags=(unconfined) {
  userns,
}
```

Load it with `sudo apparmor_parser -r /etc/apparmor.d/open-markdown-lane-appimage`. To remove this permission, run `sudo apparmor_parser -R /etc/apparmor.d/open-markdown-lane-appimage` and remove that profile file. A managed machine may require its administrator's policy instead. The application does not install this rule or change system security settings automatically.

## Acceptance scope

The release checks run as an ordinary user in complete Ubuntu 22.04 and 24.04 x64 runner VMs. They verify `/dev/fuse`, an actual FUSE mount, normal AppImage startup from that mount, renderer `NoNewPrivs` and seccomp state when user namespaces are permitted (Ubuntu 22.04 and Ubuntu 24.04 with the application-specific profile), default launch without an AppArmor profile on Ubuntu 24.04, exact Markdown saves, undo/redo, and unmounting after exit.

This verifies the AppImage runtime and editor under a virtual display. It is not a fresh acceptance of every Linux desktop, display server, IME, or Kubuntu 26.04 configuration. Extracted-payload tests remain separate and are not counted as FUSE coverage.
