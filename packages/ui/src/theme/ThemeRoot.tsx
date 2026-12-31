import "@primer/primitives/dist/css/primitives.css";
import "@primer/primitives/dist/css/functional/themes/light.css";
import "@primer/primitives/dist/css/functional/themes/dark.css";
import "./foreman.css";
import { BaseStyles } from "@primer/react";
import { ThemeProvider } from "@primer/react/next";
import type { ReactNode } from "react";

/** Wraps the whole app. Light or dark follows the system setting. */
export function ThemeRoot({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider colorMode="auto">
      <BaseStyles
        style={{
          minHeight: "100vh",
          backgroundColor: "var(--bgColor-default)",
          fontSize: "var(--text-body-size-medium)",
        }}
      >
        {children}
      </BaseStyles>
    </ThemeProvider>
  );
}
