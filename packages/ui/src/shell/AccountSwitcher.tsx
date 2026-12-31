import "./shell.css";
import {
  type Icon,
  KeyIcon,
  MarkGithubIcon,
  OrganizationIcon,
  PlusIcon,
  SparkleFillIcon,
} from "@primer/octicons-react";
import { ActionList, VisuallyHidden } from "@primer/react";
import { MenuNote, choiceProps, PillMenu, RowEnd } from "./menu";
import { Pill } from "./Pill";
import { strings } from "./strings";

export type AccountStatus = "connected" | "expired" | "signedOut" | "unknown";

export interface Account {
  id: string;
  label: string;
  sublabel?: string;
  status: AccountStatus;
  active: boolean;
  /** Replaces the default icon of the row. */
  icon?: Icon;
}

interface CommonProps {
  accounts: readonly Account[];
  /**
   * Also called for an account that is not connected. The host then asks the
   * user to sign in, or checks the login again.
   */
  onSelect: (id: string) => void;
  onAdd?: () => void;
}

export type AccountSwitcherProps = CommonProps &
  (
    | {
        kind: "github";
        /** The current organization. */
        org?: string;
        onSwitchOrg?: () => void;
      }
    | {
        kind: "harnessLogin";
        /** The profile that owns these logins. */
        profile?: string;
      }
  );

export type AccountKind = AccountSwitcherProps["kind"];

const icons: Record<AccountKind, { pill: Icon; row: Icon }> = {
  github: { pill: MarkGithubIcon, row: MarkGithubIcon },
  harnessLogin: { pill: SparkleFillIcon, row: KeyIcon },
};

const StatusDot = ({ status }: { status: AccountStatus }) => (
  <span aria-hidden className="fm-dot" data-status={status} />
);

export function AccountSwitcher(props: AccountSwitcherProps) {
  const { kind, accounts, onSelect, onAdd } = props;
  const text = strings.accounts[kind];
  const active = accounts.find((account) => account.active);
  const profile = props.kind === "harnessLogin" ? props.profile : undefined;

  return (
    <PillMenu
      heading={text.heading}
      pill={
        <Pill
          name={text.pill}
          icon={icons[kind].pill}
          dot={active && <StatusDot status={active.status} />}
        >
          {[active?.label ?? strings.none, active && profile]
            .filter(Boolean)
            .join(" · ")}
          {active &&
            (active.status === "connected" ? (
              <VisuallyHidden> {strings.status.connected}</VisuallyHidden>
            ) : (
              ` · ${strings.status[active.status]}`
            ))}
        </Pill>
      }
    >
      <ActionList>
        {accounts.map((account) => (
          <AccountRow
            key={account.id}
            kind={kind}
            account={account}
            onSelect={onSelect}
          />
        ))}
        {(onAdd ?? (props.kind === "github" && props.onSwitchOrg)) && (
          <ActionList.Divider />
        )}
        {onAdd && (
          <ActionList.Item onSelect={onAdd}>
            <ActionList.LeadingVisual>
              <PlusIcon />
            </ActionList.LeadingVisual>
            {text.add}
          </ActionList.Item>
        )}
        {props.kind === "github" && props.onSwitchOrg && (
          <ActionList.Item onSelect={props.onSwitchOrg}>
            <ActionList.LeadingVisual>
              <OrganizationIcon />
            </ActionList.LeadingVisual>
            {strings.switchOrganization}
            {props.org && (
              <ActionList.TrailingVisual>{props.org}</ActionList.TrailingVisual>
            )}
          </ActionList.Item>
        )}
      </ActionList>
      {kind === "harnessLogin" && (
        <MenuNote>{strings.harnessLoginsNote}</MenuNote>
      )}
    </PillMenu>
  );
}

function AccountRow({
  kind,
  account,
  onSelect,
}: {
  kind: AccountKind;
  account: Account;
  onSelect: (id: string) => void;
}) {
  const { status, active, sublabel } = account;
  const RowIcon = account.icon ?? icons[kind].row;
  // Harness login rows spell the status out. GitHub rows only show a problem.
  const showsStatus = kind === "harnessLogin";
  const description = [showsStatus && strings.status[status], sublabel]
    .filter(Boolean)
    .join(", ");

  return (
    <ActionList.Item
      {...choiceProps(active)}
      onSelect={() => {
        onSelect(account.id);
      }}
    >
      <ActionList.LeadingVisual>
        <span className="fm-menu-start">
          <StatusDot status={status} />
          <RowIcon />
        </span>
      </ActionList.LeadingVisual>
      {account.label}
      {description && (
        <ActionList.Description variant="block">
          {description}
        </ActionList.Description>
      )}
      <ActionList.TrailingVisual>
        <RowEnd active={active}>
          {status !== "connected"
            ? strings.accounts[kind].prompts[status]
            : !showsStatus && (
                <VisuallyHidden>{strings.status.connected}</VisuallyHidden>
              )}
        </RowEnd>
      </ActionList.TrailingVisual>
    </ActionList.Item>
  );
}
