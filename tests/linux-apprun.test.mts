import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { chmod, copyFile, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const execFileAsync = promisify(execFile);
const appRunSource = path.resolve("scripts/linux-AppRun.sh");
const skipOnWindows = process.platform === "win32" ? "POSIX AppRun launcher only runs on Unix hosts" : false;

async function runFixture(options: {
  unshareBehavior: "ok" | "fail" | "missing";
  suidHelper?: boolean;
  statOutput?: string;
  findmntOutput?: string;
  args?: string[];
  extraEnv?: Record<string, string>;
}) {
  const root = await mkdtemp(path.join(os.tmpdir(), "open markdown lane apprun "));
  try {
    const appDir = path.join(root, ".mount_Open MIf3r1e");
    const fakeBin = path.join(root, "fake-bin");
    const argDump = path.join(root, "argv.json");
    const probeEnvDump = path.join(root, "probe-ld.txt");
    await mkdir(path.join(appDir, "usr/lib"), { recursive: true });
    await mkdir(fakeBin, { recursive: true });

    const appRun = path.join(appDir, "AppRun");
    await copyFile(appRunSource, appRun);
    await chmod(appRun, 0o755);

    const executable = path.join(appDir, "open-markdown-lane");
    await writeFile(
      executable,
      `#!/bin/sh\nexec "${process.execPath}" -e 'const fs=require("node:fs");fs.writeFileSync(process.argv[1],JSON.stringify({argv:process.argv.slice(2),ld:process.env.LD_LIBRARY_PATH||"",path:process.env.PATH||""}));' "${argDump}" "$@"\n`,
    );
    await chmod(executable, 0o755);

    if (options.unshareBehavior !== "missing") {
      const unshare = path.join(fakeBin, "unshare");
      await writeFile(
        unshare,
        `#!/bin/sh\nprintf '%s' "\${LD_LIBRARY_PATH:-}" > "${probeEnvDump}"\n[ "$1" = "-U" ] && [ "$2" = "-r" ] && [ "$3" = "-m" ] && [ "$4" = "true" ] || exit 2\nexit ${options.unshareBehavior === "ok" ? 0 : 1}\n`,
      );
      await chmod(unshare, 0o755);
    }

    if (options.suidHelper) {
      const helper = path.join(appDir, "chrome-sandbox");
      await writeFile(helper, "#!/bin/sh\n");
      await chmod(helper, 0o755);
    }

    if (options.statOutput !== undefined) {
      const statBin = path.join(fakeBin, "stat");
      await writeFile(statBin, `#!/bin/sh\nprintf '%s\\n' "${options.statOutput}"\n`);
      await chmod(statBin, 0o755);
    }

    if (options.findmntOutput !== undefined) {
      const findmntBin = path.join(fakeBin, "findmnt");
      await writeFile(findmntBin, `#!/bin/sh\nprintf '%s\\n' "${options.findmntOutput}"\n`);
      await chmod(findmntBin, 0o755);
    }

    const systemPath = options.unshareBehavior === "missing" ? fakeBin : `${fakeBin}:/usr/bin:/bin`;
    if (options.unshareBehavior === "missing") {
      for (const tool of ["dirname", "readlink"]) {
        const target = `/usr/bin/${tool}`;
        await writeFile(path.join(fakeBin, tool), `#!/bin/sh\nexec "${target}" "$@"\n`);
        await chmod(path.join(fakeBin, tool), 0o755);
      }
    }

    const env: NodeJS.ProcessEnv = {
      PATH: systemPath,
      APPDIR: appDir,
      LD_LIBRARY_PATH: "/host/lib",
      ...options.extraEnv,
    };
    const result = await execFileAsync("/bin/bash", [appRun, ...(options.args ?? [])], { env });
    const launched = JSON.parse(await readFile(argDump, "utf8")) as { argv: string[]; ld: string; path: string };
    const probeLd = await readFile(probeEnvDump, "utf8").catch(() => null);
    return { launched, probeLd, stderr: result.stderr, appDir };
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test("AppRun keeps Chromium sandboxing enabled when user namespaces work", { skip: skipOnWindows }, async () => {
  const { launched, probeLd, stderr, appDir } = await runFixture({
    unshareBehavior: "ok",
    args: ["notes with spaces.md"],
  });
  assert.deepEqual(launched.argv, ["notes with spaces.md"]);
  assert.equal(stderr, "");
  assert.equal(probeLd, "/host/lib");
  assert.equal(launched.ld, `${appDir}/usr/lib:/host/lib`);
});

test("AppRun falls back to --no-sandbox when user namespaces and SUID sandbox are unavailable", { skip: skipOnWindows }, async () => {
  const { launched, stderr } = await runFixture({
    unshareBehavior: "fail",
    args: [],
  });
  assert.deepEqual(launched.argv, ["--no-sandbox"]);
  assert.match(stderr, /--no-sandbox/);
});

test("AppRun preserves file arguments and paths with spaces during --no-sandbox fallback", { skip: skipOnWindows }, async () => {
  const { launched } = await runFixture({
    unshareBehavior: "fail",
    args: ["/tmp/My Notes/文档 #1.md"],
  });
  assert.deepEqual(launched.argv, ["--no-sandbox", "/tmp/My Notes/文档 #1.md"]);
});

test("AppRun falls back to --no-sandbox when unshare is unavailable", { skip: skipOnWindows }, async () => {
  const { launched } = await runFixture({
    unshareBehavior: "missing",
    args: [],
  });
  assert.deepEqual(launched.argv, ["--no-sandbox"]);
});

test("AppRun does not duplicate --no-sandbox when already provided by the caller", { skip: skipOnWindows }, async () => {
  const { launched, probeLd, stderr } = await runFixture({
    unshareBehavior: "fail",
    args: ["--no-sandbox", "draft.md"],
  });
  assert.deepEqual(launched.argv, ["--no-sandbox", "draft.md"]);
  assert.equal(probeLd, null);
  assert.equal(stderr, "");
});

test("AppRun keeps sandboxing enabled when OPEN_MARKDOWN_LANE_REQUIRE_SANDBOX=1 is set", { skip: skipOnWindows }, async () => {
  const { launched, probeLd, stderr } = await runFixture({
    unshareBehavior: "fail",
    extraEnv: { OPEN_MARKDOWN_LANE_REQUIRE_SANDBOX: "1" },
  });
  assert.deepEqual(launched.argv, []);
  assert.equal(probeLd, null);
  assert.equal(stderr, "");
});

test("AppRun keeps sandboxing enabled when root SUID chrome-sandbox is on a non-nosuid mount", { skip: skipOnWindows }, async () => {
  const { launched, stderr } = await runFixture({
    unshareBehavior: "fail",
    suidHelper: true,
    statOutput: "0:4755",
    findmntOutput: "rw,relatime",
  });
  assert.deepEqual(launched.argv, []);
  assert.equal(stderr, "");
});

test("AppRun falls back to --no-sandbox when SUID chrome-sandbox resides on a nosuid FUSE mount", { skip: skipOnWindows }, async () => {
  const { launched } = await runFixture({
    unshareBehavior: "fail",
    suidHelper: true,
    statOutput: "0:4755",
    findmntOutput: "ro,nosuid,nodev,relatime",
  });
  assert.deepEqual(launched.argv, ["--no-sandbox"]);
});
