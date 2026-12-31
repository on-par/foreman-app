import type { StatName, Stats } from "@foreman-app/core";
import { StatCard } from "./StatCard";
import { strings } from "./strings";

const order: readonly StatName[] = [
  "all",
  "ready",
  "attention",
  "awaiting",
  "draft",
  "stale",
];

export interface SummaryCardProps {
  /** Null while the counts are not known. */
  stats: Stats | null;
  selected: StatName;
  onStatClick: (stat: StatName) => void;
  /** How fresh the numbers are. */
  note?: string;
}

export function SummaryCard({
  stats,
  selected,
  onStatClick,
  note,
}: SummaryCardProps) {
  return (
    <section
      className="fm-card fm-summary"
      aria-label={strings.summary.heading}
    >
      <div className="fm-summary-heading">
        <h2 className="fm-caps">{strings.summary.heading}</h2>
        <span className="fm-muted fm-small">{note}</span>
      </div>
      {stats && (
        <p className="fm-muted">
          {strings.summary
            .sentence(stats)
            .map((part, index) =>
              typeof part === "number" ? (
                <strong key={index}>{part}</strong>
              ) : (
                part
              ),
            )}
        </p>
      )}
      <div className="fm-stats">
        {order.map((id) => (
          <StatCard
            key={id}
            id={id}
            value={stats && stats[id]}
            isSelected={id === selected}
            onClick={onStatClick}
          />
        ))}
      </div>
    </section>
  );
}
