import { SegmentedControl } from "@primer/react";
import { strings } from "./strings";

const views = ["pullRequests", "issues"] as const;

export type View = (typeof views)[number];

export interface ViewSwitchProps {
  view: View;
  onChange: (view: View) => void;
}

export function ViewSwitch({ view, onChange }: ViewSwitchProps) {
  return (
    <SegmentedControl
      aria-label={strings.viewSwitchLabel}
      onChange={(index) => {
        const next = views[index];
        if (next) onChange(next);
      }}
    >
      {views.map((item) => (
        <SegmentedControl.Button key={item} selected={item === view}>
          {strings.nav[item]}
        </SegmentedControl.Button>
      ))}
    </SegmentedControl>
  );
}
