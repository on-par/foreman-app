import { fixtureNow } from "@foreman-app/core";
import { TopBar } from "@foreman-app/ui";
import { SegmentedControl, Stack } from "@primer/react";
import { useRef, useState } from "react";
// The integration step exports both from their barrels and moves these imports.
/* eslint-disable import-x/no-relative-packages */
import * as core from "../../../../../packages/core/src/jobs";
import * as ui from "../../../../../packages/ui/src/jobs";
/* eslint-enable import-x/no-relative-packages */

const failed: core.JobSummary[] = core.fixtureEndedJobs
  .slice(0, 1)
  .map((job) => ({ ...job, state: "failed" }));
const scenarios: Record<string, core.JobSummary[]> = {
  Finished: core.fixtureEndedJobs,
  "Active and failed": [...core.fixtureActiveJobs, ...failed],
  Empty: [],
};

/** The bell and its menu on fixtures. */
export function JobsPage() {
  const bell = useRef<HTMLButtonElement>(null);
  const [name, setName] = useState("Finished");
  const [open, setOpen] = useState(false);
  const [isRead, setIsRead] = useState(false);
  const [lastAction, setLastAction] = useState("none");
  const jobs = scenarios[name] ?? [];
  const menu = core.jobsMenu(
    isRead ? jobs.map((job) => ({ ...job, unread: false })) : jobs,
  );

  return (
    <>
      <TopBar
        brand="Foreman"
        org="tallgrass"
        jobsUnread={menu.unread}
        jobsButtonRef={bell}
        onOpenJobs={() => setOpen(!open)}
        onOpenChat={() => setLastAction("open chat")}
      />
      <ui.JobsMenu
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={bell}
        menu={menu}
        now={fixtureNow}
        onOpenJob={(id) => setLastAction(`open ${id}`)}
        onMarkAllRead={() => setIsRead(true)}
        history={{ count: 151, onShow: () => setLastAction("show history") }}
      />
      <Stack padding="normal">
        <SegmentedControl aria-label="Scenario">
          {Object.keys(scenarios).map((scenario) => (
            <SegmentedControl.Button
              key={scenario}
              selected={scenario === name}
              onClick={() => {
                setName(scenario);
                setIsRead(false);
              }}
            >
              {scenario}
            </SegmentedControl.Button>
          ))}
        </SegmentedControl>
        <p>Last action: {lastAction}</p>
      </Stack>
    </>
  );
}
