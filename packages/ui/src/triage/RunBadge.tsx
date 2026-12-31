import type { RunInfo } from "@foreman-app/core";
import {
  CheckIcon,
  ClockIcon,
  DotFillIcon,
  type Icon,
  StopIcon,
  SkipIcon,
  XIcon,
} from "@primer/octicons-react";
import { Chip, type Tone } from "./Chip";
import { strings } from "./strings";

const looks: Record<RunInfo["state"], { tone: Tone; icon: Icon }> = {
  queued: { tone: "neutral", icon: ClockIcon },
  running: { tone: "accent", icon: DotFillIcon },
  blocked: { tone: "outline", icon: StopIcon },
  failed: { tone: "danger", icon: XIcon },
  succeeded: { tone: "success", icon: CheckIcon },
  cancelled: { tone: "neutral", icon: SkipIcon },
  interrupted: { tone: "neutral", icon: SkipIcon },
};

export function RunBadge({ run, now }: { run: RunInfo; now: Date }) {
  const { tone, icon: StateIcon } = looks[run.state];
  return (
    <Chip
      tone={tone}
      icon={
        <StateIcon
          size={12}
          className={run.state === "running" ? "fm-pulse" : undefined}
        />
      }
    >
      {strings.run(run, now)}
    </Chip>
  );
}
