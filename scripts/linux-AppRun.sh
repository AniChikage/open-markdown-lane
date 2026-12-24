#!/usr/bin/env bash
set -eu

markdown_lane_appdir="${APPDIR:-$(dirname -- "$(readlink -f -- "$0")")}"

# Probe sandbox capability before adding bundled libraries to LD_LIBRARY_PATH so
# host utilities (unshare, stat, findmnt) run with the host's own dynamic libs.
sandbox_available() {
  # Preferred: unprivileged user namespaces with capabilities inside the new
  # namespace (-U -r -m exercises CLONE_NEWUSER + uid/gid map + CLONE_NEWNS).
  # Ubuntu 23.10+/24.04+ AppArmor unprivileged_userns transitions can allow bare
  # `unshare -Ur true` while denying CAP_SYS_ADMIN inside the namespace, which
  # still causes Chromium's namespace sandbox to abort on startup.
  if command -v unshare >/dev/null 2>&1 && unshare -U -r -m true >/dev/null 2>&1; then
    return 0
  fi

  # Fallback: SUID chrome-sandbox helper (only usable when owned by root with
  # mode 4755 on a mount without nosuid, such as an extracted AppImage).
  local helper="${markdown_lane_appdir}/chrome-sandbox"
  if [ -f "${helper}" ] && [ ! -L "${helper}" ] && [ "$(stat -c '%u:%a' "${helper}" 2>/dev/null || true)" = "0:4755" ]; then
    local mount_opts=""
    if command -v findmnt >/dev/null 2>&1; then
      mount_opts="$(findmnt -no OPTIONS -T "${helper}" 2>/dev/null || true)"
    fi
    case ",${mount_opts}," in
      *,nosuid,*) return 1 ;;
      *) return 0 ;;
    esac
  fi

  return 1
}

have_no_sandbox=0
for arg do
  case "${arg}" in
    --) break ;;
    --no-sandbox) have_no_sandbox=1; break ;;
  esac
done

extra_args=()
if [ "${have_no_sandbox}" -eq 0 ] && [ "${OPEN_MARKDOWN_LANE_REQUIRE_SANDBOX:-0}" != "1" ]; then
  if ! sandbox_available; then
    echo "Open Markdown Lane: Chromium sandbox is unavailable in this environment (for example, Ubuntu user-namespace restrictions on AppImage). Launching with --no-sandbox. For full sandboxing, install the DEB package or configure an AppArmor userns profile." >&2
    extra_args=(--no-sandbox)
  fi
fi

export PATH="${markdown_lane_appdir}:${markdown_lane_appdir}/usr/sbin${PATH:+:${PATH}}"
export XDG_DATA_DIRS="${markdown_lane_appdir}/usr/share${XDG_DATA_DIRS:+:${XDG_DATA_DIRS}}:/usr/local/share:/usr/share"
export LD_LIBRARY_PATH="${markdown_lane_appdir}/usr/lib${LD_LIBRARY_PATH:+:${LD_LIBRARY_PATH}}"

if [ "$#" -gt 0 ]; then
  if [ "${#extra_args[@]}" -gt 0 ]; then
    exec "${markdown_lane_appdir}/open-markdown-lane" "${extra_args[@]}" "$@"
  fi
  exec "${markdown_lane_appdir}/open-markdown-lane" "$@"
elif [ "${#extra_args[@]}" -gt 0 ]; then
  exec "${markdown_lane_appdir}/open-markdown-lane" "${extra_args[@]}"
else
  exec "${markdown_lane_appdir}/open-markdown-lane"
fi
