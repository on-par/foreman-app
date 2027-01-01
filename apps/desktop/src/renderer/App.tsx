import { lazy, Suspense, useSyncExternalStore } from "react";
import { addLogSink, errorCode } from "../shared/log";
import { RealApp } from "./app/RealApp";

// The main process keeps the log file.
addLogSink((level, id, code) => {
  window.foreman.invoke("log:write", level, id, code).catch((error) => {
    // Not through `log`, which would come straight back here.
    console.warn(`warn log.write ${errorCode(error)}`);
  });
});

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
  return <RealApp />;
}
