import { Heading, Link } from "@primer/react";
import {
  lazy,
  Suspense,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";

// Builds drop this branch, so the gallery never ships.
const Gallery = import.meta.env.DEV
  ? lazy(() => import("./gallery/Gallery"))
  : undefined;

// Built too, for the e2e tests. Only unpackaged runs ever open it.
const FixtureApp = lazy(() => import("./screens/FixtureApp"));

function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
  };
}

export function App() {
  const hash = useSyncExternalStore(subscribeToHash, () => location.hash);

  if (Gallery && hash.startsWith("#/gallery")) {
    return (
      <Suspense>
        <Gallery hash={hash} />
      </Suspense>
    );
  }
  if (hash.startsWith("#/fixtures")) {
    return (
      <Suspense>
        <FixtureApp hash={hash} />
      </Suspense>
    );
  }
  return <Home />;
}

function Home() {
  const [version, setVersion] = useState<string>();

  useEffect(() => {
    void window.foreman.getVersion().then(setVersion);
  }, []);

  return (
    <main>
      <Heading as="h1">Foreman</Heading>
      {version && <p>Version {version}</p>}
      {Gallery && (
        <p>
          <Link href="#/fixtures">App on fixtures</Link>
          {" · "}
          <Link href="#/gallery">Component gallery</Link>
        </p>
      )}
    </main>
  );
}
