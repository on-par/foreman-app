import "./shell.css";
import { type Icon, PlusIcon, TerminalIcon } from "@primer/octicons-react";
import { ActionList, Label } from "@primer/react";
import { useState } from "react";
import { type InstallGuide, InstallPanel } from "./InstallPanel";
import { MenuNote, choiceProps, PillMenu, RowEnd } from "./menu";
import { Pill } from "./Pill";
import { strings } from "./strings";

export type Harness = {
  id: string;
  name: string;
  /** Replaces the default terminal icon. */
  icon?: Icon;
} & (
  | { state: "ready" | "signinUnknown" }
  | { state: "notInstalled"; install: InstallGuide }
);

export type HarnessState = Harness["state"];

export interface HarnessPickerProps {
  /** Shown in this order. */
  harnesses: readonly Harness[];
  selectedId?: string;
  onSelect: (id: string) => void;
  /** Writes an install command or link to the clipboard. */
  onCopy: (text: string) => void;
  onAddHarness?: () => void;
}

export function HarnessPicker({
  selectedId = "codex",
  ...props
}: HarnessPickerProps) {
  const selected = props.harnesses.find(({ id }) => id === selectedId);
  return (
    <PillMenu
      heading={strings.harness}
      subheading={strings.harnessSubheading}
      pill={
        <Pill name={strings.harness} icon={selected?.icon ?? TerminalIcon}>
          {selected?.name ?? strings.none}
        </Pill>
      }
    >
      <HarnessMenu selectedId={selectedId} {...props} />
    </PillMenu>
  );
}

/** Mounted only while the menu is open, so the install panel starts closed. */
function HarnessMenu({
  harnesses,
  selectedId,
  onSelect,
  onCopy,
  onAddHarness,
}: HarnessPickerProps) {
  const [installId, setInstallId] = useState<string>();
  const installing = harnesses.find(({ id }) => id === installId);

  return (
    <>
      <ActionList>
        {harnesses.map((harness) => (
          <HarnessRow
            key={harness.id}
            harness={harness}
            active={harness.id === selectedId}
            onSelect={onSelect}
            onInstall={setInstallId}
          />
        ))}
        {onAddHarness && (
          <ActionList.Item onSelect={onAddHarness}>
            <ActionList.LeadingVisual>
              <PlusIcon />
            </ActionList.LeadingVisual>
            {strings.addHarness}
            <ActionList.Description variant="block">
              {strings.addHarnessDetail}
            </ActionList.Description>
          </ActionList.Item>
        )}
      </ActionList>
      {installing?.state === "notInstalled" && (
        <InstallPanel
          key={installing.id}
          harness={installing.name}
          guide={installing.install}
          onCopy={onCopy}
        />
      )}
      <MenuNote>{strings.harnessNote}</MenuNote>
    </>
  );
}

function HarnessRow({
  harness,
  active,
  onSelect,
  onInstall,
}: {
  harness: Harness;
  active: boolean;
  onSelect: (id: string) => void;
  onInstall: (id: string) => void;
}) {
  const { id, name, state, icon: RowIcon = TerminalIcon } = harness;
  const installed = state !== "notInstalled";

  return (
    <ActionList.Item
      {...(installed && choiceProps(active))}
      onSelect={(event) => {
        if (installed) {
          onSelect(id);
        } else {
          event.preventDefault(); // Keeps the menu open.
          onInstall(id);
        }
      }}
    >
      <ActionList.LeadingVisual>
        <RowIcon />
      </ActionList.LeadingVisual>
      {name}
      {state === "signinUnknown" && (
        <>
          {" "}
          <Label variant="secondary">{strings.status.unknown}</Label>
        </>
      )}
      <ActionList.Description variant="block">
        {strings.harnessState[state]}
      </ActionList.Description>
      <ActionList.TrailingVisual>
        <RowEnd active={installed && active}>
          {!installed && (
            <span className="fm-menu-install">{strings.install}</span>
          )}
        </RowEnd>
      </ActionList.TrailingVisual>
    </ActionList.Item>
  );
}
