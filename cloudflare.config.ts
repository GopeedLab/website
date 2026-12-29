import { bindings, defineConfig, exports, triggers } from "cf/config";

export default defineConfig({
  worker: {
    name: "gopeed-website",
    compatibilityDate: "2025-09-02",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "./src/server.ts",
    assets: {
      htmlHandling: "drop-trailing-slash",
      notFoundHandling: "none",
      runWorkerFirst: false,
    },
    observability: {
      enabled: true,
      headSamplingRate: 1,
      logs: {
        enabled: true,
        invocationLogs: true,
        persist: true,
        headSamplingRate: 1,
      },
      traces: {
        enabled: true,
        persist: true,
        headSamplingRate: 0.2,
      },
    },
    triggers: [triggers.scheduled({ schedule: "0 * * * *" })],
    exports: {
      DOQueueHandler: exports.durableObject({ state: "deleted" }),
    },
    env: {
      DB: bindings.d1({
        name: "gopeed",
        id: "f6b574be-9c11-48e0-a129-deabb5e4368f",
      }),
      AI: bindings.ai({ dev: { remote: false } }),
      ASSETS: bindings.assets(),
      NODE_ENV: bindings.text("production"),
      GITHUB_TOKEN: bindings.secret(),
    },
  },
});
