/** What the host offers. Passed in by the host, never looked up here. */
export interface Capabilities {
  cloudRuns: "on" | "locked" | "absent";
  agentChat: "on" | "off";
}
