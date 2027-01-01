import type {
  ActionResult,
  CloudFailure,
  CloudOutcome,
  CloudStatus,
} from "@foreman-app/core";
import type { CloudPanelProps } from "@foreman-app/ui";
import { useEffect, useState } from "react";
import { errorCode, log } from "../../shared/log";

/** `panel.status.cloudRuns` decides whether the app shows cloud runs at all. */
export interface CloudData {
  panel: CloudPanelProps;
}

const { foreman } = window;

/** The main process decides when it really has to ask the service again. */
const CHECK_MS = 5 * 60_000;

const warn = (id: string) => (error: unknown) =>
  log("warn", id, errorCode(error));

const failure: CloudFailure = {
  status: null,
  code: "FAILED",
  message: "That did not work. Try again.",
};
/** A channel that throws has a bug. The panel shows that it failed. */
const answerOf = <T>(
  id: string,
  work: Promise<CloudOutcome<T>>,
): Promise<CloudOutcome<T>> =>
  work.catch((error: unknown) => {
    warn(id)(error);
    return { ok: false, failure };
  });
const resultOf = (work: Promise<ActionResult>): Promise<ActionResult> =>
  work.catch((error: unknown) => {
    warn("cloud.action")(error);
    return { ok: false, failure: { code: "failed" } };
  });

/** Every write goes through the action service, which says what to confirm. */
const act: CloudPanelProps["act"] = async (request) => {
  let answer;
  try {
    answer = await foreman.invoke("actions:request", request);
  } catch (error) {
    warn("cloud.action")(error);
    return {
      status: "done",
      result: { ok: false, failure: { code: "failed" } },
    };
  }
  if (answer.status === "done") return answer;
  const { confirmationId, summary } = answer;
  return {
    status: "confirm",
    summary,
    confirm: () => resultOf(foreman.invoke("actions:confirm", confirmationId)),
    cancel: () => {
      foreman
        .invoke("actions:cancel", confirmationId)
        .catch(warn("actions.cancel"));
    },
  };
};

const calls: Omit<CloudPanelProps, "status"> = {
  product: "Foreman",
  act,
  onConnect: async (key) => {
    const answer = await answerOf(
      "cloud.connect",
      foreman.invoke("cloud:connect", key),
    );
    return answer.ok ? null : answer.failure;
  },
  onDisconnect: () => {
    foreman.invoke("cloud:disconnect").catch(warn("cloud.disconnect"));
  },
  repositories: () =>
    answerOf("cloud.repositories", foreman.invoke("cloud:repositories")),
  queue: (repo) => answerOf("cloud.queue", foreman.invoke("cloud:queue", repo)),
  runs: (filter) =>
    answerOf("cloud.runs", foreman.invoke("cloud:runs", filter)),
};

/** The connection to Foreman Cloud. Absent until the main process has answered. */
export function useCloud(): CloudData {
  const [status, setStatus] = useState<CloudStatus>({
    cloudRuns: "absent",
    connected: false,
  });
  useEffect(() => {
    const stop = foreman.on("cloud:changed", setStatus);
    const check = () => {
      foreman.invoke("cloud:status").then(setStatus, warn("cloud.status"));
    };
    check();
    const timer = setInterval(check, CHECK_MS);
    return () => {
      stop();
      clearInterval(timer);
    };
  }, []);
  return { panel: { ...calls, status } };
}
