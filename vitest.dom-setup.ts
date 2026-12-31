import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// jsdom has no layout, so an observer that never fires is accurate.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// Testing Library registers this itself only when test globals are on.
afterEach(cleanup);
