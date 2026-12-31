import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";
import type { Plugin } from "vite";

// These packages export TypeScript source, so they are bundled, not required.
const externalizeDeps = {
  exclude: [
    "@foreman-app/core",
    "@foreman-app/harnesses",
    "@foreman-app/providers",
  ],
};

/** Strict in builds. The dev server needs inline scripts, styles and a socket. */
function contentSecurityPolicy(): Plugin {
  let dev = false;
  return {
    name: "foreman-csp",
    configResolved(config) {
      dev = config.command === "serve";
    },
    transformIndexHtml() {
      const inline = dev ? " 'unsafe-inline'" : "";
      const content = [
        "default-src 'none'",
        `script-src 'self'${inline}`,
        `style-src 'self'${inline}`,
        "img-src 'self' data:",
        "font-src 'self'",
        `connect-src ${dev ? "'self' ws:" : "'none'"}`,
        "base-uri 'none'",
        "form-action 'none'",
      ].join("; ");
      return [
        {
          tag: "meta",
          attrs: { "http-equiv": "Content-Security-Policy", content },
          injectTo: "head-prepend",
        },
      ];
    },
  };
}

export default defineConfig({
  main: { build: { externalizeDeps } },
  preload: {
    build: {
      externalizeDeps,
      // Sandboxed preload scripts must be CommonJS.
      rollupOptions: {
        output: { format: "cjs", entryFileNames: "index.cjs" },
      },
    },
  },
  renderer: { plugins: [react(), contentSecurityPolicy()] },
});
