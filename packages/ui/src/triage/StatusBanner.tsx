import { AlertIcon, XCircleFillIcon } from "@primer/octicons-react";
import type { ReactNode } from "react";

export function StatusBanner({
  tone,
  title,
  body,
  action,
}: {
  tone: "attention" | "danger";
  title: string;
  body: string;
  action?: ReactNode;
}) {
  const BannerIcon = tone === "danger" ? XCircleFillIcon : AlertIcon;
  return (
    <section className={`fm-banner fm-banner-${tone}`} aria-label={title}>
      <BannerIcon />
      <p>
        <strong>{title}</strong> {body}
      </p>
      {action}
    </section>
  );
}
