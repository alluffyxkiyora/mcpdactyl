import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  target: "node20",
  platform: "node",
  // The image ships `dist` alone, with no node_modules beside it, so everything
  // the entry point imports has to be in the bundle.
  noExternal: [/.*/],
  clean: true,
  sourcemap: true,
  // Bundling CommonJS dependencies into an ESM output leaves their
  // `require("node:...")` calls with nothing to call. This gives them a real one.
  banner: {
    js: [
      "#!/usr/bin/env node",
      'import { createRequire as __nodeCreateRequire } from "node:module";',
      "const require = __nodeCreateRequire(import.meta.url);",
    ].join("\n"),
  },
  outDir: "dist",
});
