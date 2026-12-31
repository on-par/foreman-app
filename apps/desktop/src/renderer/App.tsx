import { useEffect, useState } from "react";

export function App() {
  const [version, setVersion] = useState<string>();

  useEffect(() => {
    void window.foreman.getVersion().then(setVersion);
  }, []);

  return (
    <main>
      <h1>Foreman</h1>
      {version && <p>Version {version}</p>}
    </main>
  );
}
