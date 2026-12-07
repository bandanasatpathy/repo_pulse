import { realpathSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";

export function validateProjectAccess(path: string, root = process.env.PROJECTS_ROOT) {
  const target = realpathSync(resolve(path));
  if (!statSync(target).isDirectory()) throw new Error("Project must be a directory");
  if (root) {
    const difference = relative(realpathSync(root), target);
    if (difference === ".." || difference.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`) || isAbsolute(difference)) throw new Error("Project is outside PROJECTS_ROOT");
  }
  return target;
}
