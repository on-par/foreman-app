import type { ComponentType } from "react";
import { ThemePage } from "./theme";

export interface GalleryRoute {
  /** Opened at `#/gallery/<path>`. */
  path: string;
  title: string;
  Page: ComponentType;
}

export const galleryRoutes: GalleryRoute[] = [
  { path: "theme", title: "Theme", Page: ThemePage },
];
