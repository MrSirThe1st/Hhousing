import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");

const PACKAGE_ROOTS = {
  "@hhousing/data-access": path.join(ROOT, "packages/data-access/src"),
  "@hhousing/domain": path.join(ROOT, "packages/domain/src"),
  "@hhousing/api-contracts": path.join(ROOT, "packages/api-contracts/src")
};

function existingFile(candidate) {
  const options = [
    candidate,
    `${candidate}.ts`,
    `${candidate}.mts`,
    `${candidate}.js`,
    `${candidate}.mjs`,
    path.join(candidate, "index.ts"),
    path.join(candidate, "index.js")
  ];
  for (const option of options) {
    if (fs.existsSync(option) && fs.statSync(option).isFile()) {
      return option;
    }
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@hhousing/")) {
    const [pkg, ...rest] = specifier.split("/");
    const packageRoot = PACKAGE_ROOTS[pkg];
    if (packageRoot) {
      const target = rest.length === 0 ? packageRoot : path.join(packageRoot, rest.join("/"));
      const resolved = existingFile(target) ?? existingFile(path.join(packageRoot, "index"));
      if (resolved) {
        return { url: pathToFileURL(resolved).href, shortCircuit: true };
      }
    }
  }

  if (specifier.startsWith(".") || specifier.startsWith("/")) {
    const parent = context.parentURL ? path.dirname(fileURLToPath(context.parentURL)) : ROOT;
    const resolved = existingFile(path.resolve(parent, specifier));
    if (resolved) {
      return { url: pathToFileURL(resolved).href, shortCircuit: true };
    }
  }

  return nextResolve(specifier, context);
}
