import type { ComponentType } from "react";
import { ShellPage } from "./shell";
import { ThemePage } from "./theme";
import { TriagePage } from "./triage";

export interface GalleryRoute {
  /** Opened at `#/gallery/<path>`. */
  path: string;
  title: string;
  Page: ComponentType;
}

export const galleryRoutes: GalleryRoute[] = [
  { path: "theme", title: "Theme", Page: ThemePage },
  { path: "shell", title: "Shell", Page: ShellPage },
  { path: "triage", title: "Triage", Page: TriagePage },
];
