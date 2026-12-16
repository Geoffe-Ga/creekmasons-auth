// Next's bundler accepts four kinds of import that Node does not. This resolver
// lets a test load `proxy.ts` and what it imports as they are written.
const root = new URL("../../", import.meta.url).href;

export function resolve(specifier, context, nextResolve) {
  // The ES module build of @clerk/nextjs leaves the file extensions off its own
  // imports. Its CommonJS build is the same code, and Node can load it.
  if (specifier === "@clerk/nextjs/server") {
    return nextResolve(specifier, { ...context, conditions: ["node", "require", "default"] });
  }
  // The `next` package has no export map, so Node needs the file's name.
  if (specifier === "next/server") return nextResolve("next/server.js", context);

  const fromThisApp = context.parentURL?.startsWith(root) && !context.parentURL.includes("/node_modules/");
  if (!fromThisApp) return nextResolve(specifier, context);
  // The `@/` alias from tsconfig.json, and relative imports with no extension.
  if (specifier.startsWith("@/")) return nextResolve(`${root}${specifier.slice(2)}.ts`, context);
  if (/^\.{1,2}\//.test(specifier) && !/\.[cm]?[jt]sx?$/.test(specifier)) {
    return nextResolve(`${specifier}.ts`, context);
  }
  return nextResolve(specifier, context);
}
