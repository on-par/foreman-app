import type {
  ActionFailure,
  ActionRequest,
  ActionResult,
  AgentEvent,
  CheckRun,
  CloudFailure,
  CloudOutcome,
  CloudQueue,
  CloudRepo,
  CloudRun,
  CloudRunFilter,
  CloudStatus,
  ConfirmationSummary,
  ConnectFailure,
  DeviceCode,
  HarnessStatus,
  InstallHint,
  IssueDetail,
  IssuePage,
  IssueQuery,
  IssueRef,
  IssueRun,
  JobEvent,
  JobRequest,
  JobSummary,
  NormalizedIssue,
  NormalizedPR,
  Outcome,
  ProfileSummary,
  PrRef,
  ProviderFailure,
  RefreshState,
  RunInfo,
  RunRef,
  ToolStatus,
  TriageSnapshot,
  TriageUiState,
  Viewer,
  WorkflowRun,
} from "@foreman-app/core";
import { z } from "zod";
import { logToken } from "./log";

// Core owns every type here. `z.ZodType<T>` fails to compile when a schema
// drifts from it. What the renderer sends is checked strictly, because ids and
// names end up in paths and command arguments.

const text = z.string();
const count = z.number().int().nonnegative();
/** Ids the app makes itself. They become directory names. */
const localId = z.string().regex(/^[\w-]{1,64}$/);
const sha = z.string().regex(/^[0-9a-f]{40,64}$/);
const hostName = z.string().regex(/^(?!\.{1,2}$)[\w.-]{1,100}$/);
const number = z.number().int().positive();
const body = z.string().trim().min(1).max(65_536);

const repo: z.ZodType<IssueRef["repo"]> = z.object({
  owner: hostName,
  name: hostName,
});
const issueRef: z.ZodType<IssueRef> = z.object({ repo, number });
const prRef: z.ZodType<PrRef> = z.object({ repo, number, headSha: sha });
const runRef: z.ZodType<RunRef> = z.object({
  repo,
  runId: z.string().regex(/^\d{1,20}$/),
});

function outcome<T, F>(
  value: z.ZodType<T>,
  failure: z.ZodType<F>,
): z.ZodType<Outcome<T, F>> {
  return z.union([
    z.object({ ok: z.literal(true), value }),
    z.object({ ok: z.literal(false), failure }),
  ]);
}

// Tools and profiles

const install: z.ZodType<InstallHint> = z.object({
  command: text.optional(),
  docsUrl: z.url({ protocol: /^https$/ }),
});
const toolStatus: z.ZodType<ToolStatus> = z.discriminatedUnion("installed", [
  z.object({ installed: z.literal(true), version: text.nullable() }),
  z.object({ installed: z.literal(false), install }),
]);
const harnessBase = { id: text, name: text };
const harnessStatus: z.ZodType<HarnessStatus> = z.discriminatedUnion(
  "installed",
  [
    z.object({
      ...harnessBase,
      installed: z.literal(true),
      version: text.optional(),
      signedIn: z.union([z.boolean(), z.literal("unknown")]),
    }),
    z.object({ ...harnessBase, installed: z.literal(false), install }),
  ],
);
const environment = z.object({
  gh: toolStatus,
  harnesses: z.array(harnessStatus),
});

const profiles: z.ZodType<ProfileSummary[]> = z.array(
  z.object({
    id: localId,
    name: text,
    login: text.nullable(),
    status: z.enum(["connected", "expired", "signedOut", "unknown"]),
    active: z.boolean(),
  }),
);
const deviceCode: z.ZodType<DeviceCode> = z.object({
  profileId: localId,
  userCode: text,
  url: z.url({ protocol: /^https$/ }),
});
const providerFailures = [
  z.object({
    code: z.enum(["notInstalled", "notLoggedIn", "network", "failed"]),
  }),
  z.object({ code: z.literal("ssoRequired"), url: text.nullable() }),
  z.object({ code: z.literal("rateLimited"), retryAt: text }),
] as const;
const providerFailure: z.ZodType<ProviderFailure> = z.union(providerFailures);
const connectFailure: z.ZodType<ConnectFailure> = z.union([
  ...providerFailures,
  z.object({ code: z.literal("cancelled") }),
]);

// Pull requests, checks and issues

const account = z.object({ login: text, isBot: z.boolean() });
const viewer: z.ZodType<Viewer> = z.object({ login: text });
const checksState = z.enum(["passing", "failing", "pending", "none"]);

const runBase = { id: text, where: z.enum(["local", "cloud"]) };
const runStates = <S extends z.ZodRawShape>(extra: S) =>
  z.discriminatedUnion("state", [
    z.object({
      ...runBase,
      ...extra,
      state: z.literal("queued"),
      position: count,
    }),
    z.object({
      ...runBase,
      ...extra,
      state: z.literal("running"),
      startedAt: text,
    }),
    z.object({
      ...runBase,
      ...extra,
      state: z.enum([
        "blocked",
        "succeeded",
        "failed",
        "cancelled",
        "interrupted",
      ]),
    }),
  ]);
const runInfo: z.ZodType<RunInfo> = runStates({});
const issueRun = runStates({
  pullRequestUrl: text.nullable(),
}) as z.ZodType<IssueRun>;

const pullRequest: z.ZodType<NormalizedPR> = z.object({
  id: text,
  repo,
  number,
  title: text,
  url: text,
  author: account,
  isDraft: z.boolean(),
  headBranch: text,
  baseBranch: text,
  headSha: text,
  additions: count,
  deletions: count,
  commentCount: count,
  unresolvedThreads: count,
  reviewDecision: z.enum([
    "approved",
    "changesRequested",
    "reviewRequired",
    "none",
  ]),
  reviewers: z.array(
    account.extend({
      review: z
        .object({
          verdict: z.enum([
            "approved",
            "changesRequested",
            "commented",
            "dismissed",
          ]),
          commitSha: text,
        })
        .nullable(),
    }),
  ),
  reviewRequestedFromViewer: z.boolean(),
  requiredChecks: checksState,
  optionalChecks: checksState,
  mergeState: z.enum([
    "clean",
    "behind",
    "conflict",
    "blocked",
    "unstable",
    "unknown",
  ]),
  behindBy: count.nullable(),
  updatedAt: text,
  latestRun: runInfo.nullable(),
});

const refreshState: z.ZodType<RefreshState> = z.discriminatedUnion("state", [
  z.object({ state: z.enum(["loading", "ready", "disconnected", "error"]) }),
  z.object({ state: z.literal("rateLimited"), retryAt: text }),
]);
const triageSnapshot: z.ZodType<TriageSnapshot> = z.object({
  profileId: localId.nullable(),
  viewer: viewer.nullable(),
  prs: z.array(pullRequest),
  updatedAt: text.nullable(),
  refresh: refreshState,
  autoRefresh: z.boolean(),
});

const groupName = z.enum(["broken", "attention", "quiet"]);
const uiState = z.object({
  tab: z.enum(["all", "mine", "reviewing", "favorites"]),
  stat: z.enum(["all", "ready", "attention", "awaiting", "draft", "stale"]),
  sort: z.enum(["attention", "oldest", "repo", "number"]),
  hideDrafts: z.boolean(),
  search: text,
  favorites: z.array(text),
  mutes: z.record(text, text),
  expandedGroups: z.array(groupName),
  collapsedGroups: z.array(groupName),
}) satisfies z.ZodType<TriageUiState>;

const checkState = z.enum([
  "failing",
  "cancelled",
  "pending",
  "passing",
  "skipped",
]);
const checkRuns: z.ZodType<CheckRun[]> = z.array(
  z.object({
    id: text,
    name: text,
    state: checkState,
    isRequired: z.boolean(),
    workflow: z.object({ runId: text, name: text }).nullable(),
    logUrl: text.nullable(),
  }),
);
const workflowRuns: z.ZodType<WorkflowRun[]> = z.array(
  z.object({
    id: text,
    name: text,
    state: checkState,
    isRerunnable: z.boolean(),
    logUrl: text,
  }),
);

const issue = z.object({
  repo,
  number,
  id: text,
  title: text,
  url: text,
  author: account,
  labels: z.array(text),
  assignees: z.array(account),
  updatedAt: text,
  latestRun: issueRun.nullable(),
}) satisfies z.ZodType<NormalizedIssue>;
const issueDetail: z.ZodType<IssueDetail> = issue.extend({
  state: z.enum(["open", "closed"]),
  body: text,
});
const issueQuery: z.ZodType<IssueQuery> = z.object({
  repo,
  cursor: z.string().max(500).optional(),
});
const issuePage: z.ZodType<IssuePage> = z.object({
  items: z.array(issue),
  totalCount: count,
  nextCursor: text.nullable(),
});

// Jobs

const jobType = z.enum(["implement", "resolveComments", "codeReview", "fix"]);
const jobRequestBase = {
  profileId: localId,
  harness: localId,
  notes: z.string().max(65_536).optional(),
};
const jobRequest: z.ZodType<JobRequest> = z.discriminatedUnion("type", [
  z.object({
    ...jobRequestBase,
    type: z.literal("implement"),
    target: issueRef,
  }),
  z.object({
    ...jobRequestBase,
    type: jobType.exclude(["implement"]),
    target: prRef,
  }),
]);

const jobBase = {
  id: localId,
  type: jobType,
  where: z.enum(["local", "cloud"]),
  profile: text,
  target: z.object({ repo: text, number, title: text }),
  unread: z.boolean(),
};
const jobs: z.ZodType<JobSummary[]> = z.array(
  z.discriminatedUnion("state", [
    z.object({ ...jobBase, state: z.literal("queued") }),
    z.object({
      ...jobBase,
      state: z.enum(["running", "blocked"]),
      startedAt: text,
    }),
    z.object({
      ...jobBase,
      state: z.enum(["succeeded", "failed", "cancelled", "interrupted"]),
      elapsedMs: z.number().nonnegative(),
      toReview: count,
      problem: text.optional(),
    }),
  ]),
);

const agentEvents = [
  z.object({ t: z.literal("session"), sessionId: text }),
  z.object({ t: z.literal("text"), delta: text }),
  z.object({ t: z.literal("message"), text }),
  z.object({
    t: z.literal("tool"),
    id: text,
    name: text,
    phase: z.enum(["start", "end"]),
    ok: z.boolean().optional(),
  }),
  z.object({ t: z.literal("permission"), id: text, detail: text }),
  z.object({
    t: z.literal("usage"),
    tokens: z.number().optional(),
    costUsd: z.number().optional(),
  }),
  z.object({
    t: z.literal("done"),
    status: z.enum(["ok", "error", "cancelled"]),
    summary: text.optional(),
  }),
  z.object({ t: z.literal("raw"), line: text }),
] as const satisfies readonly z.ZodType<AgentEvent>[];
const jobEvents: z.ZodType<JobEvent[]> = z.array(
  z.object({
    seq: number,
    at: text,
    event: z.discriminatedUnion("t", [
      ...agentEvents,
      z.object({
        t: z.literal("state"),
        state: z.enum([
          "queued",
          "running",
          "blocked",
          "succeeded",
          "failed",
          "cancelled",
          "interrupted",
        ]),
      }),
    ]),
  }),
);

// Actions

const actionFailure: z.ZodType<ActionFailure> = z.discriminatedUnion("code", [
  z.object({ code: z.enum(["headMoved", "notPermitted", "failed"]) }),
  z.object({ code: z.literal("refused"), reason: text }),
]);
const actionResult: z.ZodType<ActionResult> = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), failure: actionFailure }),
]);
const cloudRunId = z.string().regex(/^[\w-]{1,128}$/);
const actionRequest: z.ZodType<ActionRequest> = z.discriminatedUnion("action", [
  z.object({
    profileId: localId,
    action: z.enum(["updateBranch", "markReady", "approve", "merge"]),
    pr: prRef,
  }),
  z.object({
    profileId: localId,
    action: z.literal("requestReview"),
    pr: prRef,
    /** A login, or `org/team`. */
    reviewers: z
      .array(z.string().regex(/^\w[\w-]{0,99}(\/\w[\w.-]{0,99})?$/))
      .min(1)
      .max(15),
  }),
  z.object({
    profileId: localId,
    action: z.literal("comment"),
    target: issueRef,
    body,
  }),
  z.object({
    profileId: localId,
    action: z.literal("close"),
    target: issueRef,
    targetKind: z.enum(["pullRequest", "issue"]),
  }),
  z.object({
    profileId: localId,
    action: z.literal("rerunChecks"),
    run: runRef,
  }),
  z.object({ action: z.literal("startJob"), job: jobRequest }),
  z.object({
    action: z.enum([
      "startCloudRun",
      "addToCloudQueue",
      "removeFromCloudQueue",
    ]),
    issue: issueRef,
  }),
  z.object({ action: z.literal("stopCloudRun"), runId: cloudRunId }),
]);
const writeActionId: z.ZodType<ConfirmationSummary["action"]> = z.enum([
  "updateBranch",
  "markReady",
  "approve",
  "merge",
  "requestReview",
  "comment",
  "close",
  "rerunChecks",
  "startJob",
  "startCloudRun",
  "stopCloudRun",
  "addToCloudQueue",
  "removeFromCloudQueue",
]);
const summary: z.ZodType<ConfirmationSummary> = z.object({
  action: writeActionId,
  target: issueRef.nullable(),
  title: text.nullable(),
  headSha: text.nullable(),
  body: text.nullable(),
});
const confirmationId = z.uuid();

// Cloud

const cloudFailure: z.ZodType<CloudFailure> = z.object({
  status: z.number().int().nullable(),
  code: text,
  message: text,
});
const cloud = <T>(value: z.ZodType<T>): z.ZodType<CloudOutcome<T>> =>
  outcome(value, cloudFailure);
const cloudStatus: z.ZodType<CloudStatus> = z.object({
  cloudRuns: z.enum(["on", "locked", "absent"]),
  connected: z.boolean(),
});
const cloudRepos: z.ZodType<CloudRepo[]> = z.array(repo);
const cloudQueue: z.ZodType<CloudQueue> = z.object({
  repo,
  items: z.array(z.object({ issueNumber: number, title: text })),
});
const cloudRunState = z.enum([
  "queued",
  "running",
  "blocked",
  "succeeded",
  "failed",
  "cancelled",
  "interrupted",
]);
const cloudRuns: z.ZodType<CloudRun[]> = z.array(
  z.object({
    id: cloudRunId,
    repo,
    issueNumber: number.nullable(),
    title: text,
    state: cloudRunState,
    startedAt: text.nullable(),
    pullRequestUrl: text.nullable(),
  }),
);
const cloudRunFilter: z.ZodType<CloudRunFilter> = z.object({
  repo: repo.optional(),
  state: cloudRunState.optional(),
});

/**
 * Every IPC channel with its argument tuple and result. An expected failure is a
 * value in the result. A handler that throws has a bug, and the renderer only
 * learns its code. Every write goes through `actions:request` (ADR 0005, 0016).
 */
export const ipcContract = {
  "app:getVersion": { args: z.tuple([]), result: z.string().min(1) },
  "log:write": {
    args: z.tuple([
      z.enum(["debug", "warn", "error"]),
      z.string().regex(logToken),
      z.string().regex(logToken),
    ]),
    result: z.void(),
  },
  "env:detect": { args: z.tuple([]), result: environment },

  "profiles:list": { args: z.tuple([]), result: profiles },
  /** `adopt` uses the login `gh` already has. `connect` starts signed out. */
  "profiles:create": {
    args: z.tuple([
      z.object({
        /** Left out, it is the account's login. */
        name: z.string().trim().min(1).max(80).optional(),
        github: z.enum(["adopt", "connect"]),
      }),
    ]),
    result: outcome(z.object({ profileId: localId }), providerFailure),
  },
  "profiles:setActive": { args: z.tuple([localId]), result: profiles },
  "profiles:remove": { args: z.tuple([localId]), result: profiles },
  /** Answers once the user has signed in, cancelled or run out of time. */
  "profiles:connectGitHub": {
    args: z.tuple([localId]),
    result: outcome(profiles, connectFailure),
  },
  "profiles:cancelConnect": { args: z.tuple([localId]), result: z.void() },

  "uiState:get": { args: z.tuple([localId]), result: uiState },
  "uiState:set": {
    args: z.tuple([localId, uiState.partial()]),
    result: uiState,
  },

  "triage:get": { args: z.tuple([]), result: triageSnapshot },
  "triage:refresh": { args: z.tuple([]), result: triageSnapshot },
  "triage:setAutoRefresh": {
    args: z.tuple([z.boolean()]),
    result: triageSnapshot,
  },
  "checks:list": {
    args: z.tuple([prRef]),
    result: outcome(checkRuns, providerFailure),
  },
  "checks:runs": {
    args: z.tuple([prRef]),
    result: outcome(workflowRuns, providerFailure),
  },
  "issues:list": {
    args: z.tuple([issueQuery]),
    result: outcome(issuePage, providerFailure),
  },
  "issues:get": {
    args: z.tuple([issueRef]),
    result: outcome(issueDetail, providerFailure),
  },
  /** Where the account can have issues, the most recently pushed first. */
  "issues:repositories": {
    args: z.tuple([]),
    result: outcome(z.array(repo), providerFailure),
  },

  "actions:request": {
    args: z.tuple([actionRequest]),
    result: z.discriminatedUnion("status", [
      z.object({ status: z.literal("done"), result: actionResult }),
      z.object({ status: z.literal("confirm"), confirmationId, summary }),
    ]),
  },
  "actions:confirm": {
    args: z.tuple([confirmationId]),
    result: actionResult,
  },
  "actions:cancel": { args: z.tuple([confirmationId]), result: z.void() },

  "jobs:list": { args: z.tuple([]), result: jobs },
  "jobs:events": { args: z.tuple([localId, count]), result: jobEvents },
  "jobs:cancel": { args: z.tuple([localId]), result: z.void() },
  "jobs:markRead": { args: z.tuple([]), result: jobs },

  "cloud:status": { args: z.tuple([]), result: cloudStatus },
  /** The only channel that carries a key, and only inwards. */
  "cloud:connect": {
    args: z.tuple([z.string().regex(/^[\x21-\x7e]{1,4096}$/)]),
    result: cloud(cloudStatus),
  },
  "cloud:disconnect": { args: z.tuple([]), result: cloudStatus },
  "cloud:repositories": { args: z.tuple([]), result: cloud(cloudRepos) },
  "cloud:queue": { args: z.tuple([repo]), result: cloud(cloudQueue) },
  "cloud:runs": { args: z.tuple([cloudRunFilter]), result: cloud(cloudRuns) },
};

/** What the main process tells the renderer. Whole snapshots, never deltas. */
export const ipcEvents = {
  "profiles:changed": profiles,
  "profiles:deviceCode": deviceCode,
  "triage:changed": triageSnapshot,
  "jobs:changed": jobs,
  "cloud:changed": cloudStatus,
};

export type Channel = keyof typeof ipcContract;
export type Args<C extends Channel> = z.infer<(typeof ipcContract)[C]["args"]>;
export type Result<C extends Channel> = z.infer<
  (typeof ipcContract)[C]["result"]
>;

export type EventName = keyof typeof ipcEvents;
export type EventPayload<E extends EventName> = z.infer<(typeof ipcEvents)[E]>;

/** What the preload script exposes as `window.foreman`. */
export interface ForemanApi {
  invoke<C extends Channel>(channel: C, ...args: Args<C>): Promise<Result<C>>;
  /** Calls `callback` for every event until the returned function is called. */
  on<E extends EventName>(
    event: E,
    callback: (payload: EventPayload<E>) => void,
  ): () => void;
}
