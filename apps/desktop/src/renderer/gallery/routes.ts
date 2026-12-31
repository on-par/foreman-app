import type { ComponentType } from "react";
import { ActionsPage } from "./actions";
import { ChatPage } from "./chat";
import { ChecksPage } from "./checks";
import { IssuesPage } from "./issues";
import { JobsPage } from "./jobs";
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
  { path: "actions", title: "Actions", Page: ActionsPage },
  { path: "checks", title: "Checks", Page: ChecksPage },
  { path: "issues", title: "Issues", Page: IssuesPage },
  { path: "jobs", title: "Jobs", Page: JobsPage },
  { path: "chat", title: "Chat", Page: ChatPage },
];
