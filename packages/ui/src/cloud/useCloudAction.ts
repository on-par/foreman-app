import type {
  ActionRequest,
  ActionResult,
  ConfirmationSummary,
} from "@foreman-app/core";
import { useState } from "react";
import { strings } from "./strings";

export type CloudActionRequest = Extract<
  ActionRequest,
  {
    action:
      | "startCloudRun"
      | "stopCloudRun"
      | "addToCloudQueue"
      | "removeFromCloudQueue";
  }
>;

/** The host ran the action, or asks the user about it first. */
export type CloudAnswer =
  | { status: "done"; result: ActionResult }
  | {
      status: "confirm";
      /** What will happen, as the host sees it. */
      summary: ConfirmationSummary;
      confirm: () => Promise<ActionResult>;
      cancel: () => void;
    };

/** Takes one action at a time from the click to its result. */
export function useCloudAction(
  act: (request: CloudActionRequest) => Promise<CloudAnswer>,
  onDone: () => void,
) {
  const [isPending, setIsPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [question, setQuestion] = useState<Extract<
    CloudAnswer,
    { status: "confirm" }
  > | null>(null);

  const finish = (result: ActionResult) => {
    setQuestion(null);
    if (result.ok) onDone();
    else
      setProblem(
        result.failure.code === "refused"
          ? result.failure.reason
          : strings.failed,
      );
  };
  const follow = async (work: () => Promise<void>) => {
    setIsPending(true);
    setProblem(null);
    try {
      await work();
    } finally {
      setIsPending(false);
    }
  };

  return {
    isPending,
    problem,
    question,
    start: (request: CloudActionRequest) =>
      void follow(async () => {
        const answer = await act(request);
        if (answer.status === "done") finish(answer.result);
        else setQuestion(answer);
      }),
    confirm: () =>
      void (question && follow(async () => finish(await question.confirm()))),
    cancel: () => {
      question?.cancel();
      setQuestion(null);
    },
  };
}
