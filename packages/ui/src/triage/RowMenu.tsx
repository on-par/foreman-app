import type { TriageRow } from "@foreman-app/core";
import {
  BellSlashIcon,
  type Icon,
  KebabHorizontalIcon,
  LinkExternalIcon,
  LinkIcon,
  StarFillIcon,
  StarIcon,
  XIcon,
} from "@primer/octicons-react";
import { ActionList, ActionMenu, IconButton } from "@primer/react";
import { Fragment } from "react";
import { type Intent, keyFor } from "../keyboard/keymap";
import { strings } from "./strings";

export type RowMenuItem = {
  id: string;
  label: string;
  icon: Icon;
  dividerBefore?: boolean;
  /** Announced as disabled, while a click still runs it to say why. */
  isLocked?: boolean;
  /** The shortcut that does the same on a focused row. Its key is shown. */
  shortcut?: Intent;
} & ({ href: string } | { onSelect: () => void });

export interface RowMenuHandlers {
  onCopyLink: (row: TriageRow) => void;
  onToggleFavorite: (row: TriageRow) => void;
  onMute: (row: TriageRow) => void;
  /** Without it there is no Hide this repo. */
  onHideRepo?: (row: TriageRow) => void;
}

/** The items every row has, whatever its group. */
export function baseMenuItems(
  row: TriageRow,
  handlers: RowMenuHandlers,
): RowMenuItem[] {
  const { menu } = strings;
  const { onHideRepo } = handlers;
  return [
    {
      id: "open",
      label: menu.open,
      icon: LinkExternalIcon,
      shortcut: "open",
      href: row.pr.url,
    },
    {
      id: "copyLink",
      label: menu.copyLink,
      icon: LinkIcon,
      onSelect: () => handlers.onCopyLink(row),
    },
    {
      id: "favorite",
      label: row.isFavorite ? menu.unfavorite : menu.favorite,
      icon: row.isFavorite ? StarFillIcon : StarIcon,
      shortcut: "favorite",
      onSelect: () => handlers.onToggleFavorite(row),
    },
    {
      id: "mute",
      label: menu.mute,
      icon: BellSlashIcon,
      onSelect: () => handlers.onMute(row),
    },
    ...(onHideRepo
      ? [
          {
            id: "hideRepo",
            label: menu.hideRepo,
            icon: XIcon,
            dividerBefore: true,
            onSelect: () => onHideRepo(row),
          },
        ]
      : []),
  ];
}

export function RowMenu({
  title,
  items,
}: {
  title: string;
  items: readonly RowMenuItem[];
}) {
  return (
    <ActionMenu>
      <ActionMenu.Anchor>
        <IconButton
          icon={KebabHorizontalIcon}
          aria-label={strings.menu.trigger(title)}
        />
      </ActionMenu.Anchor>
      <ActionMenu.Overlay width="medium" align="end">
        <ActionList>
          {items.map((item) => {
            const key = item.shortcut && keyFor(item.shortcut);
            // Direct children of the item, or Primer does not find their slots.
            const visual = (
              <ActionList.LeadingVisual>
                <item.icon />
              </ActionList.LeadingVisual>
            );
            const hint = key && (
              <ActionList.TrailingVisual>
                <kbd aria-hidden className="fm-small">
                  {key}
                </kbd>
              </ActionList.TrailingVisual>
            );
            return (
              <Fragment key={item.id}>
                {item.dividerBefore && <ActionList.Divider />}
                {"href" in item ? (
                  <ActionList.LinkItem
                    href={item.href}
                    target="_blank"
                    rel="noreferrer"
                    aria-keyshortcuts={key}
                  >
                    {visual}
                    {item.label}
                    {hint}
                  </ActionList.LinkItem>
                ) : (
                  <ActionList.Item
                    onSelect={item.onSelect}
                    aria-disabled={item.isLocked || undefined}
                    aria-keyshortcuts={key}
                  >
                    {visual}
                    {item.label}
                    {hint}
                  </ActionList.Item>
                )}
              </Fragment>
            );
          })}
        </ActionList>
      </ActionMenu.Overlay>
    </ActionMenu>
  );
}
