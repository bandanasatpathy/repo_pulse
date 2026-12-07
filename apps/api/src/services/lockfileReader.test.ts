import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { readLockedVersions } from "./lockfileReader.js";

it.each([
  ["pnpm-lock.yaml", "lockfileVersion: '9.0'\npackages:\n  '@scope/pkg@1.2.3': {}\n  'example@2.0.0(peer@1.0.0)': {}\n", "@scope/pkg", "1.2.3"],
  ["yarn.lock", '# yarn lockfile v1\n\n"@scope/pkg@^1.0.0":\n  version "1.2.3"\n', "@scope/pkg", "1.2.3"],
  ["yarn.lock", '__metadata:\n  version: 8\n"@scope/pkg@npm:^1.0.0":\n  version: 1.2.3\n', "@scope/pkg", "1.2.3"],
  ["package-lock.json", JSON.stringify({ dependencies: { "@scope/pkg": { version: "1.2.3" } } }), "@scope/pkg", "1.2.3"]
])("reads resolved versions from %s", (file, text, name, version) => {
  const path = mkdtempSync(join(tmpdir(), "repopulse-lock-"));
  try { writeFileSync(join(path, file), text); expect(readLockedVersions(path)[name]).toEqual([version]); }
  finally { rmSync(path, { recursive: true, force: true }); }
});
