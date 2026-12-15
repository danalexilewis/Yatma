const { readFile, readdir, realpath, stat } = require("node:fs/promises");
const { homedir } = require("node:os");
const { isAbsolute, join } = require("node:path");

async function dropboxFolders(files) {
  const roots = await Promise.all(files.map(async (file) => {
    try {
      const accounts = JSON.parse(await readFile(file, "utf8"));
      return [accounts.personal?.path, accounts.business?.path];
    } catch {
      return [];
    }
  }));
  return roots.flat();
}

/** Suggest existing sync roots from known locations and desktop client configuration. */
async function findCloudFolders() {
  const home = homedir();
  const env = process.env;
  const mac = process.platform === "darwin";
  const windows = process.platform === "win32";
  const cloudStorage = join(home, "Library", "CloudStorage");
  const entries = mac ? await readdir(cloudStorage).catch(() => []) : [];
  const cloudRoots = (prefix) => entries
    .filter((entry) => entry === prefix || entry.startsWith(prefix + "-"))
    .map((entry) => join(cloudStorage, entry));
  const googleRoots = [
    ...cloudRoots("GoogleDrive").map((root) => join(root, "My Drive")),
    mac ? "/Volumes/GoogleDrive/My Drive" : undefined,
    windows ? "G:\\My Drive" : undefined,
    join(home, "Google Drive"),
  ];
  const dropboxConfig = [
    join(home, ".dropbox", "info.json"),
    ...[env.APPDATA, env.LOCALAPPDATA].filter(Boolean).map((root) => join(root, "Dropbox", "info.json")),
  ];
  const candidates = {
    google: googleRoots,
    icloud: [
      mac ? join(home, "Library", "Mobile Documents", "com~apple~CloudDocs") : undefined,
      windows ? join(home, "iCloudDrive") : undefined,
    ],
    dropbox: [
      ...await dropboxFolders(dropboxConfig),
      ...cloudRoots("Dropbox"),
      join(home, "Dropbox"),
    ],
    onedrive: [
      ...cloudRoots("OneDrive"),
      ...(windows ? [env.OneDrive, env.OneDriveConsumer, env.OneDriveCommercial] : []),
      join(home, "OneDrive"),
    ],
  };

  const results = await Promise.all(Object.entries(candidates).map(async ([provider, paths]) => {
    const directories = await Promise.all(paths.map(async (path) => {
      if (typeof path !== "string" || !isAbsolute(path)) return null;
      try {
        if ((await stat(path)).isDirectory()) return { path, real: await realpath(path) };
      } catch {
        // A provider can be installed without an accessible sync directory.
      }
      return null;
    }));
    const seen = new Set();
    return directories.flatMap((directory) => {
      if (!directory || seen.has(directory.real)) return [];
      seen.add(directory.real);
      return [{ provider, path: directory.path }];
    });
  }));
  return results.flat();
}

/** Only the same-origin browser on the local Metro machine can read suggested paths. */
function withDevelopmentCloudFolders(middleware) {
  return async function developmentCloudFolders(req, res, next) {
    if (req.url !== "/_yatma/dev/cloud-folders") return middleware(req, res, next);

    const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress);
    const host = req.headers.host ?? "";
    if (
      process.env.NODE_ENV === "production" ||
      !req.socket.encrypted ||
      !local ||
      !/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host) ||
      (req.headers.origin && req.headers.origin !== `https://${host}`) ||
      req.headers["sec-fetch-site"] !== "same-origin" ||
      req.headers["x-yatma-cloud-folders"] !== "1" ||
      req.method !== "GET"
    ) {
      res.writeHead(404).end();
      return;
    }

    const suggestions = await findCloudFolders().catch(() => []);
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(suggestions));
  };
}

module.exports = { withDevelopmentCloudFolders };
