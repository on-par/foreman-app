export {
  createFakeHarness,
  createFakeProcess,
  type FakeProcess,
  fakeHarnessRuns,
} from "./fake";
export {
  type HarnessCheck,
  harnessContract,
  type RecordedRun,
} from "./contract";
export type {
  AgentEvent,
  HarnessAdapter,
  HarnessCapabilities,
  HarnessCommand,
  HarnessDetection,
  HarnessId,
  HarnessLogin,
  HarnessStatus,
  InstallHint,
  PermissionMode,
  RunRequest,
  ToolStatus,
} from "./harness-adapter";
export type {
  ProcessOptions,
  ProcessPort,
  ProcessResult,
  ProcessSpec,
  StopSignal,
} from "./process-port";
export { hasSecretShape, isSecretName, maskSecrets } from "./secret-shapes";
