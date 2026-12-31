import { UnderlineNav } from "@primer/react";
import { galleryRoutes } from "./routes";

/** Dev-only pages that render components from fixtures. */
export default function Gallery({ hash }: { hash: string }) {
  const path = hash.replace(/^#\/gallery\/?/, "");
  const current =
    galleryRoutes.find((route) => route.path === path) ?? galleryRoutes[0];
  if (!current) return null;

  return (
    <>
      <UnderlineNav aria-label="Gallery">
        {galleryRoutes.map((route) => (
          <UnderlineNav.Item
            key={route.path}
            href={`#/gallery/${route.path}`}
            aria-current={route === current ? "page" : undefined}
          >
            {route.title}
          </UnderlineNav.Item>
        ))}
      </UnderlineNav>
      <current.Page />
    </>
  );
}
