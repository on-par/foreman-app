import { fixtureNow } from "../../triage/fixtures";
import type { IssueDetail, NormalizedIssue } from "../model";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(fixtureNow.getTime() - ms).toISOString();
const person = (login: string) => ({ login, isBot: false });

const repo = { owner: "tallgrass", name: "ledger-web" };
const repoUrl = "https://github.com/tallgrass/ledger-web";
const run = (id: string) =>
  ({ id, where: "local", pullRequestUrl: null }) as const;

function makeIssue(
  overrides: Partial<NormalizedIssue> &
    Pick<NormalizedIssue, "number" | "title">,
): NormalizedIssue {
  return {
    id: `tallgrass/ledger-web#${overrides.number}`,
    repo,
    url: `${repoUrl}/issues/${overrides.number}`,
    author: person("ana-dev"),
    labels: [],
    assignees: [],
    updatedAt: ago(DAY),
    latestRun: null,
    ...overrides,
  };
}

/** The issues behind the Issues screen, with every agent status. */
export const fixtureIssues: readonly NormalizedIssue[] = [
  makeIssue({
    number: 241,
    title: "Remember the last used date range in reports",
    labels: ["enhancement"],
    assignees: [person("mrivera-dev")],
    updatedAt: ago(25 * MINUTE),
    latestRun: {
      ...run("run-241"),
      state: "succeeded",
      pullRequestUrl: `${repoUrl}/pull/244`,
    },
  }),
  makeIssue({
    number: 239,
    title: "CSV import drops rows with a trailing comma",
    author: person("tolu-dev"),
    labels: ["bug", "imports"],
    updatedAt: ago(2 * HOUR),
    latestRun: {
      ...run("run-239"),
      state: "running",
      startedAt: ago(4 * MINUTE),
    },
  }),
  makeIssue({
    number: 236,
    title: "Show the account currency next to each total",
    author: person("jkim-dev"),
    labels: ["enhancement"],
    updatedAt: ago(3 * HOUR),
    latestRun: { ...run("run-236"), state: "queued", position: 1 },
  }),
  makeIssue({
    number: 233,
    title: "Saved views load twice after signing in",
    author: person("tolu-dev"),
    labels: ["bug"],
    assignees: [person("jkim-dev"), person("ana-dev")],
    updatedAt: ago(5 * HOUR),
    latestRun: { ...run("run-233"), state: "failed" },
  }),
  makeIssue({
    number: 228,
    title: "Let people pick the first month of the fiscal year",
    labels: ["enhancement", "settings"],
  }),
  makeIssue({
    number: 225,
    title: "Unused color tokens in the chart theme",
    author: { login: "code-quality-bot", isBot: true },
    updatedAt: ago(2 * DAY),
  }),
  makeIssue({
    number: 219,
    title: "Explain what archiving an account does",
    author: person("mrivera-dev"),
    labels: ["docs"],
    updatedAt: ago(4 * DAY),
    latestRun: { ...run("run-219"), state: "blocked" },
  }),
  makeIssue({
    number: 207,
    title: "Group small categories in the spending chart",
    author: person("jkim-dev"),
    labels: ["enhancement"],
    updatedAt: ago(9 * DAY),
    latestRun: { ...run("run-207"), state: "interrupted" },
  }),
];

const body = `### Story
As a bookkeeper, I want reports to start in **our** fiscal year, so I stop changing the dates by hand.

### Approach
\`reports/range.ts\` already works out the quarter. Add a setting it can read:

- Settings, Reports has a month picker.
- The default stays January.
- Saved views keep the range they were saved with.

### Acceptance criteria
\`\`\`
Scenario: The fiscal year starts in April
  Given the first month is set to April
  When I open a yearly report
  Then it runs from April to March
\`\`\`

- [x] Agree on where the setting lives
- [ ] Update the [reports guide](https://github.com/tallgrass/field-docs)
`;

export function fixtureIssueDetail(issue: NormalizedIssue): IssueDetail {
  return { ...issue, state: "open", body };
}
