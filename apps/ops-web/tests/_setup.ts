import Module from "node:module";
import path from "node:path";

/**
 * Node's CJS loader (used by `tsx` in packages without `"type": "module"`)
 * rejects `@campus-pulse/contracts` because its `exports` map only defines
 * `"import"`. Redirect that specifier to the compiled ESM entrypoint so
 * `tsx --test` works without mutating `packages/contracts` or `package.json`.
 */
const globalShimKey = "__campusPulseContractsCjsShim";
const g = globalThis as Record<string, unknown>;

if (!g[globalShimKey]) {
  g[globalShimKey] = true;
  const contractsEntry = path.resolve(
    __dirname,
    "../../../packages/contracts/dist/index.js"
  );
  const mod = Module as unknown as {
    _resolveFilename: (
      request: string,
      parent: unknown,
      isMain: boolean,
      options: unknown
    ) => string;
  };
  const originalResolve = mod._resolveFilename;
  mod._resolveFilename = function (request, parent, isMain, options) {
    if (request === "@campus-pulse/contracts") {
      return contractsEntry;
    }
    return originalResolve.call(this, request, parent, isMain, options);
  };
}
