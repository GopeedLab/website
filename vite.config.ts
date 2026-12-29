import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { fumadocsMdx } from "fumadocs-mdx/vite";
import { defineConfig } from "vite";

function loadPrerenderPages(): Array<{ path: string }> {
  const file = new URL("./src/generated/static-pages.json", import.meta.url);
  if (!existsSync(file)) return [{ path: "/" }];
  const paths = JSON.parse(readFileSync(file, "utf-8")) as string[];
  return paths.map((path) => ({ path }));
}

export default defineConfig({
  plugins: [
    fumadocsMdx(),
    tailwindcss(),
    cloudflare({
      viteEnvironment: { name: "ssr" },
      remoteBindings: process.env.CF_REMOTE_BINDINGS === "true",
    }),
    tanstackStart({
      pages: loadPrerenderPages(),
      prerender: {
        enabled: true,
        autoStaticPathsDiscovery: false,
        autoSubfolderIndex: true,
        crawlLinks: false,
        concurrency: 8,
        failOnError: true,
      },
    }),
    viteReact(),
  ],
  resolve: {
    tsconfigPaths: true,
    alias: {
      undici: fileURLToPath(new URL("./src/stubs/undici.ts", import.meta.url)),
    },
    noExternal: ["fumadocs-core", "fumadocs-ui", "fumadocs-openapi"],
  },
});
