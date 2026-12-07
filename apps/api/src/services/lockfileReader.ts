import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import { createRequire } from "node:module";
const yarn = createRequire(import.meta.url)("@yarnpkg/lockfile") as typeof import("@yarnpkg/lockfile");
import { valid } from "semver";

export function readLockedVersions(path: string) {
  const versions: Record<string, string[]> = {};
  const add = (name: string, version: unknown) => {
    if (!/^(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+$/i.test(name) || typeof version !== "string" || !valid(version)) return;
    versions[name] ??= [];
    if (!versions[name].includes(version)) versions[name].push(version);
  };
  const read = (name: string) => readFileSync(join(path, name), "utf8");
  if (existsSync(join(path, "package-lock.json")) || existsSync(join(path, "npm-shrinkwrap.json"))) {
    const lock = JSON.parse(read(existsSync(join(path, "npm-shrinkwrap.json")) ? "npm-shrinkwrap.json" : "package-lock.json"));
    if (lock.packages) for (const [key, entry] of Object.entries(lock.packages)) {
      if (key.includes("node_modules/")) add(key.split("node_modules/").pop()!, (entry as { version: string }).version);
    }
    else {
      const visit = (entries: Record<string, any>) => { for (const [name, entry] of Object.entries(entries)) { add(name, entry.version); visit(entry.dependencies ?? {}); } };
      visit(lock.dependencies ?? {});
    }
  } else if (existsSync(join(path, "pnpm-lock.yaml"))) {
    const lock = parseYaml(read("pnpm-lock.yaml"));
    if (!lock?.packages) throw new Error("No pnpm packages");
    for (const key of Object.keys(lock.packages)) {
      const normalized = key.replace(/^\//, "").split("(")[0];
      const match = normalized.match(/^(.+?)(?:@|\/)(\d+\.\d+\.\d+[^/]*)$/);
      if (match) add(match[1], match[2]);
    }
  } else if (existsSync(join(path, "yarn.lock"))) {
    const text = read("yarn.lock");
    const lock = text.includes("__metadata:") ? parseYaml(text) : yarn.parse(text).object;
    for (const [key, entry] of Object.entries(lock)) {
      if (key === "__metadata") continue;
      for (const descriptor of key.split(/,\s*/)) {
        const name = descriptor.slice(0, descriptor.indexOf("@", descriptor.startsWith("@") ? 1 : 0));
        add(name, (entry as { version: string }).version);
      }
    }
  } else throw new Error("Unsupported lockfile");
  return versions;
}
