import "./shell.css";
import type { ReactNode } from "react";

export interface AppShellProps {
  topBar: ReactNode;
  sideNav: ReactNode;
  children: ReactNode;
  /** A side panel. It takes width from the main area and never covers it. */
  drawer?: ReactNode;
}

export function AppShell({ topBar, sideNav, children, drawer }: AppShellProps) {
  return (
    <div className="fm-shell">
      {topBar}
      <div className="fm-shell-body">
        {sideNav}
        <main className="fm-shell-main">{children}</main>
        {drawer}
      </div>
    </div>
  );
}
