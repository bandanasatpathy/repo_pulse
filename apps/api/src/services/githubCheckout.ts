import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

export function githubUrl(input: string) {
  const match = /^https:\/\/github\.com\/([\w-]+)\/([a-zA-Z0-9_.-]+?)\/?$/i.exec(input);
  if (!match) return undefined;
  const repo = match[2].replace(/\.git$/i, "");
  if (!repo || repo === "." || repo === "..") return undefined;
  return `https://github.com/${match[1]}/${repo}.git`;
}

export async function withGithubCheckout<T>(url: string, scan: (path: string) => Promise<T>): Promise<T> {
  const directory = await mkdtemp(join(tmpdir(), "repopulse-github-"));
  try {
    const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: join(directory, "empty-config"), GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "Never" };
    try {
      await promisify(execFile)("git", ["-c", "protocol.allow=never", "-c", "protocol.https.allow=always", "-c", "http.followRedirects=false", "-c", "core.symlinks=false", "clone", "--depth=1", "--no-tags", "--", url, join(directory, "repo")], { env, timeout: 20000, windowsHide: true });
    } catch { throw new Error("Could not download the public GitHub repository. Check the URL, Git installation, and network connection."); }
    return await scan(join(directory, "repo"));
  } finally { await rm(directory, { recursive: true, force: true }); }
}
